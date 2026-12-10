"""The Tribe feed: community posts (day outs, gems, stories, buddies, rides, safety notes), photo
and trip posts, likes, comments, shared trip stories and copying a trip.

A post is visible to you unless a block stands between you and its author, it is waiting for
review (only its author sees it then), or it is for the author's tribe and you aren't in it.
"""
import json
from datetime import date
from fastapi import APIRouter, Request
from . import media
from .accounts import person, profile, require_account
from .catalog import CITIES, PLACES
from .moderate import check
from .social import blocked_ids, notify, tribe_ids
from .store import db
from .util import fail, clean, marks, now_us, number, optional_text, secrets_hash, throttle, uid

router = APIRouter()
KINDS = ["Buddy", "Join a day", "Carpool", "Hidden gem", "Travel story", "Safety report"]
VISIBILITY = ("city", "tribe")


def visible(row, me, tribe, blocked):
    owner = row["owner"]
    if owner == me:
        return True
    if owner in blocked or json.loads(row["body"]).get("review", "visible") != "visible":
        return False
    return (row["visibility"] or "city") != "tribe" or owner in tribe


def visible_post(c, me, pid, lock=False):
    row = c.execute("select * from posts where id=?" + (c.lock if lock else ""), (pid,)).fetchone()
    if not row or not visible(row, me, tribe_ids(c, me), blocked_ids(c, me)):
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
    authors = {r["id"]: r for r in c.execute(
        f"select * from profiles where id in ({marks(len(set(r['owner'] for r in rows)))})",
        list({r["owner"] for r in rows}))}
    out = []
    for row in rows:
        item = json.loads(row["body"])
        requests = item.pop("requests", {})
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
    tribe, blocked = tribe_ids(c, me), blocked_ids(c, me)
    rows = c.execute("select * from posts where owner=? order by created desc, id desc limit 200", (owner,)).fetchall()
    return present(c, me, [row for row in rows if visible(row, me, tribe, blocked)])


def delete_post(c, pid):
    """Remove a post with its likes, comments, photos and the activity about them."""
    files = c.execute("select url, thumb from media where post=?", (pid,)).fetchall()
    comment_ids = [row["id"] for row in c.execute("select id from comments where post=?", (pid,))]
    if comment_ids:
        c.execute(f"delete from activity where kind=? and ref in ({marks(len(comment_ids))})", ["comment", *comment_ids])
    c.execute("delete from activity where ref=? and kind in (?,?,?)", (pid, "like", "join_request", "join_accept"))
    for table in ("comments", "likes", "media"):
        c.execute(f"delete from {table} where post=?", (pid,))
    c.execute("delete from posts where id=?", (pid,))
    media.remove_files([u for row in files for u in (row["url"], row["thumb"])])


# Community posts (the original Tribe endpoints) ----------------------------------------------

@router.get("/api/community/{city}")
def community(city: str, r: Request):
    me = r.state.user
    with db() as c:
        tribe, blocked = tribe_ids(c, me), blocked_ids(c, me)
        rows = c.execute("select * from posts where city=? order by created desc, id desc limit 300", (city,)).fetchall()
        return present(c, me, [row for row in rows if visible(row, me, tribe, blocked)])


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
        me = profile(c, user)
        if kind == "photo" or refs or visibility == "tribe":
            require_account(c, user, "share photos and tribe posts")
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
        if not visible(row, user, tribe_ids(c, user), blocked_ids(c, user)):
            fail("Post unavailable.", 404)
        if op == "block" and user != owner:
            from .social import block
            block(c, user, owner)
        elif op == "report":
            item["review"] = "pending"
        elif op == "request" and owner != user and item["review"] == "visible":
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
