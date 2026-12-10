"""The Tribe feed: community posts (day outs, gems, stories, buddies, rides, safety notes), photo
and trip posts, likes, comments, shared trip stories and copying a trip.

A post is visible to you unless a block stands between you and its author, you reported it, it is
waiting for review (only its author sees it then), or it is for the author's tribe and you aren't in it.
Posting, asking to join a day and reporting need an account. A report hides the post from the person
who made it at once; reports from three different accounts send it for review, hidden from everyone.

A shared trip story is seen by anyone with its link, and listed in the story bubbles of the owner's
tribe ("tribe") or of everyone browsing its city ("city") when its organiser chooses.
"""
import json
from datetime import date
from fastapi import APIRouter, Request
from . import media
from .accounts import COVER_CITIES, person, profile, require_account
from .catalog import CITIES, PLACES
from .engine import MODES
from .moderate import check
from .social import blocked_ids, block, notify, tribe_ids
from .store import db
from .trips import fetch, insert_trip, replay_days
from .util import fail, clean, marks, now_us, number, optional_text, secrets_hash, throttle, uid

router = APIRouter()
KINDS = ["Buddy", "Join a day", "Carpool", "Hidden gem", "Travel story", "Safety report"]
VISIBILITY = ("city", "tribe")
STORY_AUDIENCES = ("link", "tribe", "city")
REVIEW_AFTER = 3  # reports from this many accounts hide a post from everyone until it is reviewed


def viewer(c, me):
    """What decides which posts `me` sees: (their tribe, people blocked either way, posts they reported)."""
    reported = {row["post"] for row in c.execute("select post from reports where user_id=?", (me,))}
    return tribe_ids(c, me), blocked_ids(c, me), reported


def visible(row, me, seen):
    tribe, blocked, reported = seen
    owner = row["owner"]
    if owner == me:
        return True
    if owner in blocked or row["id"] in reported or json.loads(row["body"]).get("review", "visible") != "visible":
        return False
    return (row["visibility"] or "city") != "tribe" or owner in tribe


def visible_post(c, me, pid, lock=False):
    row = c.execute("select * from posts where id=?" + (c.lock if lock else ""), (pid,)).fetchone()
    if not row or not visible(row, me, viewer(c, me)):
        fail("This post isn't available.", 404)
    return row


def present(c, me, rows):
    """Posts as the API shows them: the stored post plus id, mine, status, applicants, photos,
    likes, liked, comments (a count), author, visibility and at (milliseconds since the epoch)."""
    if not rows:
        return []
    ids = [row["id"] for row in rows]
    q = marks(len(ids))
    likes = {r["post"]: r["n"] for r in c.execute(f"select post, count(*) as n from likes where post in ({q}) group by post", ids)}
    liked = {r["post"] for r in c.execute(f"select post from likes where user_id=? and post in ({q})", [me, *ids])}
    comments = {r["post"]: r["n"] for r in c.execute(
        f"select post, count(*) as n from comments where post in ({q}) and (review=? or owner=?) group by post",
        [*ids, "visible", me])}
    authors = profiles_of(c, [row["owner"] for row in rows])
    out = []
    for row in rows:
        item = json.loads(row["body"])
        requests = item.pop("requests", {})
        item.pop("cleared", None)
        mine = row["owner"] == me
        author = authors.get(row["owner"])
        item.update(id=row["id"], mine=mine, status=requests.get(secrets_hash(me), {}).get("status"),
                    applicants=list(requests.values()) if mine else [],
                    photos=[{k: ph[k] for k in ("url", "thumb", "w", "h")} for ph in item.get("photos") or []],
                    likes=likes.get(row["id"], 0), liked=row["id"] in liked, comments=comments.get(row["id"], 0),
                    author=person(author) if author else dict(username=None, name=item.get("host"), avatar=None),
                    visibility=row["visibility"] or "city", at=row["created"] // 1000)
        out.append(item)
    return out


def posts_by(c, me, owner):
    """Someone's posts that `me` can see, newest first."""
    seen = viewer(c, me)
    rows = c.execute("select * from posts where owner=? order by created desc, id desc limit 200", (owner,)).fetchall()
    return present(c, me, [row for row in rows if visible(row, me, seen)])


def delete_post(c, pid):
    """Remove a post with its likes, comments, reports, photos and the activity about them."""
    files = c.execute("select url, thumb from media where post=?", (pid,)).fetchall()
    comment_ids = [row["id"] for row in c.execute("select id from comments where post=?", (pid,))]
    if comment_ids:
        c.execute(f"delete from activity where kind=? and ref in ({marks(len(comment_ids))})", ["comment", *comment_ids])
    c.execute("delete from activity where ref=? and kind in (?,?,?)", (pid, "like", "join_request", "join_accept"))
    for table in ("comments", "likes", "media", "reports"):
        c.execute(f"delete from {table} where post=?", (pid,))
    c.execute("delete from posts where id=?", (pid,))
    media.remove_files([u for row in files for u in (row["url"], row["thumb"])])


# Community posts (the original Tribe endpoints) ----------------------------------------------

@router.get("/api/community/{city}")
def community(city: str, r: Request):
    me = r.state.user
    with db() as c:
        seen = viewer(c, me)
        rows = c.execute("select * from posts where city=? order by created desc, id desc limit 300", (city,)).fetchall()
        return present(c, me, [row for row in rows if visible(row, me, seen)])


@router.post("/api/community")
@router.post("/api/posts")
def new_post(p: dict, r: Request):
    """Every kind of post. Photo posts carry the ids of photos uploaded to /api/media."""
    city, kind = p.get("city"), p.get("kind")
    if city not in CITIES or kind not in KINDS + ["photo"]:
        fail("Choose a destination and post type.")
    visibility = p.get("visibility", "city")
    if visibility not in VISIBILITY:
        fail("Choose who sees this: people in the city, or your tribe.")
    refs = p.get("photos") or []
    user = r.state.user
    with db() as c:
        me = require_account(c, user, "post on the Tribe")
        if kind == "photo":
            if not refs:
                fail("Add at least one photo.")
            title = optional_text(p.get("title"), 100, "title")
            text = optional_text(p.get("text"), 1000, "caption")
            day, capacity = date.today().isoformat(), 1
        else:
            title, text = clean(p.get("title"), 100), clean(p.get("text"), 1000)
            day, capacity = clean(p.get("date"), 20), number(p.get("capacity", 1), 1, 20)
            try:
                date.fromisoformat(day)
            except ValueError:
                fail("Choose a valid date.")
        review = check(title, text)
        if kind == "Safety report":
            review = "pending"
        item = dict(city=city, kind=kind, title=title, text=text, date=day, capacity=capacity, host=me["name"],
                    review=review, requests={})
        if p.get("interest"):
            item["interest"] = clean(p["interest"], 40)
        if p.get("pace"):
            item["pace"] = clean(p["pace"], 30)
        if p.get("place"):
            place = PLACES.get(p["place"]) if isinstance(p["place"], str) else None
            if not place or place["city"] != city:
                fail("Choose a place in this destination.")
            item["place"] = place["id"]
        throttle(c, user, "post")
        pid = uid()
        if refs:
            item["photos"] = media.attach(c, user, refs, pid)
        c.execute("insert into posts(id, owner, body, city, visibility, created) values(?,?,?,?,?,?)",
                  (pid, user, json.dumps(item), city, visibility, now_us()))
        return dict(ok=True, id=pid, review=review)


@router.post("/api/community/{key}")
@router.post("/api/posts/{key}")
def interact(key: str, p: dict, r: Request):
    user = r.state.user
    with db() as c:
        row = c.execute("select * from posts where id=?" + c.lock, (key,)).fetchone()
        if not row:
            fail("Post unavailable.", 404)
        item = json.loads(row["body"])
        owner = row["owner"]
        op = p.get("op")
        if op == "delete" and owner == user:
            delete_post(c, key)
            return {"ok": True}
        if not visible(row, user, viewer(c, user)):
            fail("Post unavailable.", 404)
        if op == "block" and user != owner:
            block(c, user, owner)
        elif op == "report":
            require_account(c, user, "report posts")
            if owner == user:
                return {"ok": True}  # reporting your own post does nothing; delete it instead
            throttle(c, user, "report")
            c.execute("insert into reports(post, user_id, created) values(?,?,?) on conflict do nothing",
                      (key, user, now_us()))
            reports = c.execute("select count(*) as n from reports where post=? and created>?",
                                (key, item.get("cleared", 0))).fetchone()["n"]
            if reports < REVIEW_AFTER or item["review"] != "visible":
                return {"ok": True}
            item["review"] = "pending"
        elif op == "request" and owner != user and item["review"] == "visible":
            require_account(c, user, "ask to join")
            k = secrets_hash(user)
            if k in item["requests"]:
                fail("Request already recorded.")
            item["requests"][k] = dict(key=k, name=profile(c, user)["name"], status="Requested")
            notify(c, owner, "join_request", user, key)
        elif op in ["Accept", "Decline"] and owner == user:
            entry = item["requests"].get(p.get("key"))
            if not entry:
                fail("Request unavailable.")
            if op == "Accept" and sum(x["status"] == "Accepted" for x in item["requests"].values()) >= item["capacity"]:
                fail("No spaces left.")
            entry["status"] = "Accepted" if op == "Accept" else "Declined"
            if op == "Accept":
                for a in c.execute("select actor from activity where user_id=? and kind=? and ref=?",
                                   (user, "join_request", key)).fetchall():
                    if secrets_hash(a["actor"]) == entry["key"]:
                        notify(c, a["actor"], "join_accept", user, key)
        else:
            fail("Action unavailable.", 403)
        c.execute("update posts set body=? where id=?", (json.dumps(item), key))
        return {"ok": True}


# The feed ------------------------------------------------------------------------------------

PAGE = 20


@router.get("/api/feed")
def feed(r: Request, city: str = "", scope: str = "city", cursor: str = ""):
    """Pages of 20 visible posts, newest first: one city's, or your tribe's (and yours) from anywhere."""
    me = r.state.user
    with db() as c:
        seen = viewer(c, me)
        tribe = seen[0]
        if scope == "tribe":
            require_account(c, me, "see your tribe's posts")
            owners = sorted(tribe | {me})
            where, args = f"owner in ({marks(len(owners))})", owners
        elif scope == "city":
            if city not in CITIES:
                fail("Choose a destination.")
            where, args = "city=?", [city]
        else:
            fail("Choose the city or your tribe.")
        after = None
        if cursor:
            stamp, _, last = cursor.partition(".")
            if not stamp.isdigit() or not last:
                fail("That page link is out of date. Refresh the feed.")
            after = (int(stamp), last)
        picked, done = [], False
        while len(picked) < PAGE and not done:
            sql, params = f"select * from posts where {where}", list(args)
            if after:
                sql += " and (created<? or (created=? and id<?))"
                params += [after[0], after[0], after[1]]
            batch = c.execute(sql + " order by created desc, id desc limit ?", params + [60]).fetchall()
            done = len(batch) < 60
            for row in batch:
                after = (row["created"], row["id"])
                if visible(row, me, seen):
                    picked.append(row)
                    if len(picked) == PAGE:
                        break
        more = len(picked) == PAGE
        return dict(posts=present(c, me, picked), cursor=f"{after[0]}.{after[1]}" if more else None)


def comment_view(row, author, me, post_owner):
    return dict(id=row["id"], text=row["body"], at=row["created"] // 1000, author=person(author),
                mine=row["owner"] == me, can_delete=me in (row["owner"], post_owner), review=row["review"])


def comment_count(c, me, pid):
    return c.execute("select count(*) as n from comments where post=? and (review=? or owner=?)",
                     (pid, "visible", me)).fetchone()["n"]


def profiles_of(c, ids):
    ids = list(set(ids))
    if not ids:
        return {}
    return {row["id"]: row for row in c.execute(f"select * from profiles where id in ({marks(len(ids))})", ids)}


@router.get("/api/posts/{pid}")
def post_detail(pid: str, r: Request):
    """The post and its comments, oldest first."""
    me = r.state.user
    with db() as c:
        row = visible_post(c, me, pid)
        blocked = blocked_ids(c, me)
        rows = [x for x in c.execute("select * from comments where post=? order by created, id", (pid,)).fetchall()
                if x["owner"] not in blocked and (x["review"] == "visible" or x["owner"] == me)]
        authors = profiles_of(c, [x["owner"] for x in rows])
        return dict(post=present(c, me, [row])[0],
                    comments=[comment_view(x, authors[x["owner"]], me, row["owner"]) for x in rows if x["owner"] in authors])


@router.post("/api/posts/{pid}/like")
def like(pid: str, p: dict, r: Request):
    on = p.get("on")
    if not isinstance(on, bool):
        fail("Send on: true to like, or false to unlike.")
    with db() as c:
        me = require_account(c, r.state.user, "like posts")["id"]
        row = visible_post(c, me, pid)
        notice = "delete from activity where user_id=? and kind=? and actor=? and ref=?"
        if on:
            if c.execute("insert into likes(post, user_id, created) values(?,?,?) on conflict do nothing",
                         (pid, me, now_us())).rowcount:
                throttle(c, me, "like")
                c.execute(notice, (row["owner"], "like", me, pid))
                notify(c, row["owner"], "like", me, pid)
        else:
            c.execute("delete from likes where post=? and user_id=?", (pid, me))
            c.execute(notice, (row["owner"], "like", me, pid))
        likes = c.execute("select count(*) as n from likes where post=?", (pid,)).fetchone()["n"]
        return dict(likes=likes, liked=on)


@router.post("/api/posts/{pid}/comments")
def add_comment(pid: str, p: dict, r: Request):
    with db() as c:
        author = require_account(c, r.state.user, "comment")
        me = author["id"]
        row = visible_post(c, me, pid)
        text = clean(p.get("text"), 500)
        review = check(text)
        throttle(c, me, "comment")
        cid = uid()
        c.execute("insert into comments(id, post, owner, body, review, created) values(?,?,?,?,?,?)",
                  (cid, pid, me, text, review, now_us()))
        if review == "visible":
            notify(c, row["owner"], "comment", me, cid)
        com = c.execute("select * from comments where id=?", (cid,)).fetchone()
        return dict(comment=comment_view(com, author, me, row["owner"]), comments=comment_count(c, me, pid))


@router.post("/api/comments/{cid}")
def comment_op(cid: str, p: dict, r: Request):
    if p.get("op") != "delete":
        fail("Unknown action.")
    me = r.state.user
    with db() as c:
        com = c.execute("select * from comments where id=?", (cid,)).fetchone()
        post = com and c.execute("select * from posts where id=?", (com["post"],)).fetchone()
        if not post or (com["owner"] != me and not visible(post, me, viewer(c, me))):
            fail("This comment isn't available.", 404)
        if me not in (com["owner"], post["owner"]):
            fail("You can delete your own comments, and any comment on your posts.", 403)
        c.execute("delete from comments where id=?", (cid,))
        c.execute("delete from activity where kind=? and ref=?", ("comment", cid))
        return dict(ok=True, comments=comment_count(c, me, post["id"]))


# Trips in the feed ---------------------------------------------------------------------------

@router.post("/api/trips/{tid}/share")
def share_trip(tid: str, p: dict, r: Request):
    """A trip post: the plan's shape (city, days, stops, pace, interests), never its people or money.
    With photos: true, up to six journal photos come too. Only the organiser can post their trip."""
    with db() as c:
        author = require_account(c, r.state.user, "share trips")
        me = author["id"]
        row, t = fetch(c, tid, me)
        if row["owner"] != me:
            fail("Only the trip's organiser can share it to the Tribe.", 403)
        text = optional_text(p.get("text"), 1000, "text")
        visibility = p.get("visibility", "city")
        if visibility not in VISIBILITY:
            fail("Choose who sees this: people in the city, or your tribe.")
        review = check(text)
        throttle(c, me, "post")
        pid = uid()
        plan = [[s["id"] for s in day] for day in t["days"]]
        snapshot = dict(city=t["city"], title=t["title"], days=t["duration"], stops=[k for day in plan for k in day],
                        plan=plan, pace=t["pace"], interests=t["interests"], mode=t["mode"], group=t["group"])
        photos = []
        if p.get("photos") is True:
            for shot in t["photos"][:6]:
                item = media.ingest(me, media.from_data_url(shot["src"]))
                media.record(c, me, item, pid)
                photos.append({k: item[k] for k in ("url", "thumb", "w", "h")})
        # The card's cover: the first shared photo, or the city's photo from web/public/photos.
        city_photo = f"/photos/{t['city'].lower()}-800.webp" if t["city"] in COVER_CITIES else None
        snapshot["cover"] = photos[0]["thumb"] if photos else city_photo
        body = dict(city=t["city"], kind="trip", title=t["title"], text=text, date=date.today().isoformat(), capacity=1,
                    host=author["name"], review=review, requests={}, trip=snapshot, photos=photos)
        c.execute("insert into posts(id, owner, body, city, visibility, created) values(?,?,?,?,?,?)",
                  (pid, me, json.dumps(body), t["city"], visibility, now_us()))
        row = c.execute("select * from posts where id=?", (pid,)).fetchone()
        return dict(id=pid, post=present(c, me, [row])[0])


@router.post("/api/posts/{pid}/copy")
def copy_trip(pid: str, p: dict, r: Request):
    """Start your own trip from a shared one: same city, length, pace, interests, and its stops where they fit."""
    me = r.state.user
    start = p.get("date")
    try:
        start = date.fromisoformat(start) if start is not None else date.today()
    except (TypeError, ValueError):
        fail("Choose a start date.")
    with db() as c:
        row = visible_post(c, me, pid)
        snap = json.loads(row["body"]).get("trip")
        if not snap:
            fail("Only shared trips can be copied.")
        name = (profile(c, me)["name"] or "Traveller")[:40]
        t = dict(id=uid(), city=snap["city"], title=snap["title"][:90], date=str(start), duration=snap["days"],
                 budget=10000, members=[name], pace=snap.get("pace", "Balanced"),
                 mode=snap.get("mode") if snap.get("mode") in MODES else "Auto", group=snap.get("group", "Friends"),
                 start=540, end=1080, origin_id=None, interests=snap.get("interests", []), version=1, expenses=[],
                 votes={}, notes=[], photos=[], bookings=[], undo=None, claims={name: secrets_hash(me)}, upi={},
                 copied_from=pid)
        t["days"] = replay_days(t, snap.get("plan", []))
        insert_trip(c, me, t)
        return {"id": t["id"]}


# Stories -------------------------------------------------------------------------------------

@router.get("/api/stories")
def stories(r: Request, scope: str = "", city: str = ""):
    """Shared trip stories for the bubbles: yours first (whoever they are for), then those your tribe
    shared with their tribe or their city, then those shared with this city. Link-only stories are
    never listed for anyone else."""
    if scope not in ("", "city", "tribe"):
        fail("Choose the city or your tribe.")
    if city and city not in CITIES:
        fail("Choose a destination.")
    me = r.state.user
    with db() as c:
        tribe, blocked = tribe_ids(c, me), blocked_ids(c, me)
        picked = {}

        def take(rows, kind):
            for row in rows:
                if row["id"] not in picked and row["owner"] not in blocked:
                    picked[row["id"]] = (row, kind)
        newest = " order by created desc, id desc"
        take(c.execute("select * from stories where owner=?" + newest, (me,)).fetchall(), "mine")
        if scope in ("", "tribe") and tribe:
            take(c.execute(f"select * from stories where owner in ({marks(len(tribe))}) and visibility in (?,?)"
                           + newest + " limit 30", [*sorted(tribe), "tribe", "city"]).fetchall(), "tribe")
        if scope in ("", "city") and city:
            take(c.execute("select * from stories where city=? and visibility=?" + newest + " limit 60",
                           (city, "city")).fetchall(), "city")
        people = profiles_of(c, [row["owner"] for row, _ in picked.values()])
        out = []
        for row, kind in picked.values():
            body = json.loads(row["body"])
            owner = people.get(row["owner"])
            out.append(dict(key=row["id"], city=body["city"], title=body["title"], author=person(owner) if owner else None,
                            mine=kind == "mine", tribe=row["owner"] in tribe, at=row["created"] // 1000,
                            visits=len(body.get("visits", [])), photos=len(body.get("photos", [])),
                            visibility=row["visibility"] or "link"))
        return out
