"""People: search, public profiles, the tribe (mutual connections), trip invites, blocks and activity.

Privacy: `discoverable` decides who finds you in search and sees your full profile (everyone, your
tribe, or nobody but your tribe); at "nobody", people outside your tribe can't ask you to join theirs
either (you can still ask them). `add_to_trips` decides who can invite you to a trip. A block, either
way round, hides two people from each other everywhere, and only the person who blocked can undo it.
A tribe action shows someone's card (name, photo, home) only if search would have shown it to you.
"""
import json
from fastapi import APIRouter, Request
from .accounts import person, privacy_of, profile, require_account, saved_prefs
from .store import db
from .trips import fetch, normalize, open_seats
from .util import fail, marks, now_us, throttle, uid

router = APIRouter()


# Relationships -------------------------------------------------------------------------------

def links(c, user):
    """{other user: "tribe" | "requested" (you asked) | "incoming" (they asked)}."""
    out = {}
    for row in c.execute("select a, b, status from tribe where a=? or b=?", (user, user)):
        other = row["b"] if row["a"] == user else row["a"]
        out[other] = "tribe" if row["status"] == "tribe" else ("requested" if row["a"] == user else "incoming")
    return out


def relation(c, me, other):
    if me == other:
        return "self"
    row = c.execute("select a, status from tribe where (a=? and b=?) or (a=? and b=?)", (me, other, other, me)).fetchone()
    if not row:
        return "none"
    return "tribe" if row["status"] == "tribe" else ("requested" if row["a"] == me else "incoming")


def tribe_ids(c, user):
    return {other for other, kind in links(c, user).items() if kind == "tribe"}


def blocked_ids(c, user):
    """Everyone `user` blocked or was blocked by."""
    return {row["other"] for row in c.execute(
        "select target as other from blocks where user_id=? union select user_id as other from blocks where target=?",
        (user, user))}


def is_blocked(c, a, b):
    return c.execute("select 1 from blocks where (user_id=? and target=?) or (user_id=? and target=?)",
                     (a, b, b, a)).fetchone() is not None


def rows_by_id(c, ids):
    ids = list(ids)
    if not ids:
        return {}
    return {row["id"]: row for row in c.execute(f"select * from profiles where id in ({marks(len(ids))})", ids)}


def homes_of(c, ids):
    ids = list(ids)
    if not ids:
        return {}
    return {row["user_id"]: json.loads(row["body"]).get("home")
            for row in c.execute(f"select user_id, body from prefs where user_id in ({marks(len(ids))})", ids)}


def handle(value):
    return value.strip().lstrip("@").lower() if isinstance(value, str) else ""


def find(c, me, username):
    """The account called @username, unless there is none or a block stands between you."""
    name = handle(username)
    row = c.execute("select * from profiles where username=?", (name,)).fetchone() if name else None
    if not row or (row["id"] != me and is_blocked(c, me, row["id"])):
        fail(f"No one goes by @{name} here." if name else "Enter a username.", 404)
    return row


def cards(c, me, rows, rel=None):
    """[{username, name, avatar, home, relation}] for a list of profiles."""
    rel = links(c, me) if rel is None else rel
    homes = homes_of(c, [row["id"] for row in rows])
    return [dict(person(row), home=homes.get(row["id"]),
                 relation="self" if row["id"] == me else rel.get(row["id"], "none")) for row in rows]


def findable(me, row, rel, blocked):
    """Whether `me` would find this profile in search: yours, or not blocked and discoverable by you."""
    if row["id"] == me:
        return True
    level = privacy_of(row)["discoverable"]
    return row["id"] not in blocked and (level == "everyone" or (level == "tribe" and rel.get(row["id"]) == "tribe"))


def card_if_findable(c, me, row):
    """The person's card when search would show them to you; otherwise only the username you used
    and where you stand, so a tribe action never reveals someone's name, photo or home."""
    rel = links(c, me)
    if findable(me, row, rel, blocked_ids(c, me)):
        return cards(c, me, [row], rel)[0]
    return dict(username=row["username"], relation=rel.get(row["id"], "none"))


def can_add(viewer, them, rel):
    """Whether `viewer` may invite `them` to a trip."""
    if not viewer["firebase_uid"] or viewer["id"] == them["id"]:
        return False
    level = privacy_of(them)["add_to_trips"]
    return level == "everyone" or (level == "tribe" and rel == "tribe")


def notify(c, user, kind, actor, ref=None):
    if user and user != actor:
        c.execute("insert into activity(id, user_id, kind, actor, ref, seen, created) values(?,?,?,?,?,?,?)",
                  (uid(), user, kind, actor, ref, 0, now_us()))


def unnotify(c, user, kind, actor, ref=None):
    if ref is None:
        c.execute("delete from activity where user_id=? and kind=? and actor=?", (user, kind, actor))
    else:
        c.execute("delete from activity where user_id=? and kind=? and actor=? and ref=?", (user, kind, actor, ref))


# Search and profiles -------------------------------------------------------------------------

def like_pattern(text):
    return text.replace("!", "!!").replace("%", "!%").replace("_", "!_")


@router.get("/api/people")
def people(r: Request, q: str = ""):
    term = handle(q)[:40]
    with db() as c:
        me = require_account(c, r.state.user, "find people")["id"]
        if len(term) < 2:
            fail("Type at least 2 characters.")
        pattern = like_pattern(term)
        rows = c.execute("select * from profiles where username is not null and (username like ? escape '!' "
                         "or lower(name) like ? escape '!' or lower(name) like ? escape '!') limit 200",
                         (pattern + "%", pattern + "%", "% " + pattern + "%")).fetchall()
        rel, blocked = links(c, me), blocked_ids(c, me)
        rows = sorted((row for row in rows if findable(me, row, rel, blocked)), key=lambda row: (
            row["username"] != term, not row["username"].startswith(term), rel.get(row["id"]) != "tribe",
            row["username"]))
        return cards(c, me, rows[:20], rel)


@router.get("/api/users/{username}")
def user_profile(username: str, r: Request):
    from .feed import posts_by
    me = r.state.user
    with db() as c:
        row = find(c, me, username)
        them = row["id"]
        viewer = profile(c, me)
        rel = relation(c, me, them)
        full = them == me or rel == "tribe" or privacy_of(row)["discoverable"] == "everyone"
        out = dict(person(row), relation=rel, can_add=can_add(viewer, row, rel), private=not full, cover=None, bio="",
                   home=None, style=None, languages=[], counts=None, posts=[])
        if full:
            prefs = saved_prefs(c, them)
            posts = posts_by(c, me, them)
            out.update(cover=row["cover"], bio=row["bio"] or "", home=prefs.get("home"), style=prefs.get("style"),
                       languages=json.loads(row["languages"] or "[]"), posts=posts[:12], counts=dict(
                           trips=c.execute("select count(*) as n from access where user_id=?", (them,)).fetchone()["n"],
                           tribe=len(tribe_ids(c, them)), posts=len(posts)))
        return out


# The tribe -----------------------------------------------------------------------------------

@router.get("/api/tribe")
def tribe(r: Request):
    with db() as c:
        me = require_account(c, r.state.user, "build your tribe")["id"]
        rel, blocked = links(c, me), blocked_ids(c, me)
        known = rows_by_id(c, [i for i in rel if i not in blocked])

        def group(kind):
            rows = sorted((row for i, row in known.items() if rel[i] == kind), key=lambda row: (row["name"] or "").lower())
            return cards(c, me, rows, rel)
        # Suggestions: accounts you share a trip with, most trips together first.
        mates = {row["id"]: row["n"] for row in c.execute(
            "select b.user_id as id, count(*) as n from access a join access b on b.trip=a.trip "
            "where a.user_id=? and b.user_id<>? group by b.user_id", (me, me))}
        rows = [row for i, row in rows_by_id(c, [i for i in mates if i not in rel and i not in blocked]).items()
                if row["username"] and privacy_of(row)["discoverable"] != "nobody"]
        rows.sort(key=lambda row: (-mates[row["id"]], row["username"]))
        suggested = [dict(card, trips=mates[row["id"]]) for card, row in zip(cards(c, me, rows[:20], rel), rows)]
        return dict(members=group("tribe"), incoming=group("incoming"), outgoing=group("requested"), suggested=suggested)


TRIBE_OPS = ("request", "accept", "decline", "cancel", "remove", "block", "unblock")


@router.post("/api/tribe")
def tribe_op(p: dict, r: Request):
    op = p.get("op")
    if op not in TRIBE_OPS:
        fail("Choose request, accept, decline, cancel, remove, block or unblock.")
    with db() as c:
        me = require_account(c, r.state.user, "build your tribe")["id"]
        if op == "unblock":
            # Only your own block can be undone, and the answer for anyone you haven't blocked is the
            # same as for a username nobody has: unblock never confirms who exists or who blocked you.
            name = handle(p.get("username"))
            row = c.execute("select id from profiles where username=?", (name,)).fetchone() if name else None
            if not row or not c.execute("delete from blocks where user_id=? and target=?", (me, row["id"])).rowcount:
                fail(f"No one goes by @{name} here." if name else "Enter a username.", 404)
            return {"ok": True, "blocked": False}
        row = find(c, me, p.get("username"))
        them, name = row["id"], row["username"]
        if them == me:
            fail("That's you.")
        rel = relation(c, me, them)
        if op == "request" and rel == "incoming":
            op = "accept"  # they asked first: asking back accepts
        if op == "request":
            if rel == "none":
                if privacy_of(row)["discoverable"] == "nobody":
                    fail(f"@{name} isn't taking tribe requests.", 403)  # they can still ask you
                throttle(c, me, "tribe")
                c.execute("insert into tribe(a, b, status, created) values(?,?,?,?)", (me, them, "requested", now_us()))
                unnotify(c, them, "tribe_request", me)
                notify(c, them, "tribe_request", me)
        elif op == "accept":
            if rel != "incoming":
                fail(f"@{name} hasn't asked to join your tribe.")
            c.execute("update tribe set status=? where a=? and b=?", ("tribe", them, me))
            c.execute("update activity set seen=1 where user_id=? and kind=? and actor=?", (me, "tribe_request", them))
            notify(c, them, "tribe_accept", me)
        elif op == "decline":
            if rel != "incoming":
                fail(f"@{name} hasn't asked to join your tribe.")
            c.execute("delete from tribe where a=? and b=?", (them, me))
            unnotify(c, me, "tribe_request", them)
        elif op == "cancel":
            if rel != "requested":
                fail(f"You haven't asked @{name} to join your tribe.")
            c.execute("delete from tribe where a=? and b=?", (me, them))
            unnotify(c, them, "tribe_request", me)
        elif op == "remove":
            if rel != "tribe":
                fail(f"@{name} isn't in your tribe.")
            c.execute("delete from tribe where (a=? and b=?) or (a=? and b=?)", (me, them, them, me))
        elif op == "block":
            block(c, me, them)
            return {"ok": True, "blocked": True}
        return card_if_findable(c, me, row)


def block(c, me, them):
    """Block someone: no tribe link, requests, pending invites or notices remain between you."""
    c.execute("insert into blocks(user_id, target) values(?,?) on conflict do nothing", (me, them))
    c.execute("delete from tribe where (a=? and b=?) or (a=? and b=?)", (me, them, them, me))
    c.execute("delete from activity where (user_id=? and actor=?) or (user_id=? and actor=?)", (me, them, them, me))
    for row in c.execute("select id from invites where status=? and ((inviter=? and invitee=?) or (inviter=? and invitee=?))",
                         ("pending", me, them, them, me)).fetchall():
        c.execute("delete from invites where id=?", (row["id"],))


# Trip invites --------------------------------------------------------------------------------

@router.post("/api/trips/{tid}/add")
def trip_add(tid: str, p: dict, r: Request):
    with db() as c:
        viewer = require_account(c, r.state.user, "add people to your trips")
        me = viewer["id"]
        fetch(c, tid, me)
        row = find(c, me, p.get("username"))
        them, name = row["id"], row["username"]
        if them == me:
            fail("You're already on this trip.")
        if c.execute("select 1 from access where trip=? and user_id=?", (tid, them)).fetchone():
            fail(f"@{name} is already on this trip.", 409)
        level = privacy_of(row)["add_to_trips"]
        if level == "nobody":
            fail(f"@{name} isn't taking trip invites.", 403)
        if level == "tribe" and relation(c, me, them) != "tribe":
            fail(f"@{name} takes trip invites from their tribe only.", 403)
        pending = c.execute("select id from invites where trip=? and invitee=? and status=?",
                            (tid, them, "pending")).fetchone()
        if pending:
            return dict(invite=dict(person(row), id=pending["id"], status="pending"))
        throttle(c, me, "invite")
        for old in c.execute("select id from invites where trip=? and invitee=?", (tid, them)).fetchall():
            c.execute("delete from activity where kind=? and ref=?", ("trip_invite", old["id"]))
            c.execute("delete from invites where id=?", (old["id"],))
        iid = uid()
        c.execute("insert into invites(id, trip, inviter, invitee, status, created) values(?,?,?,?,?,?)",
                  (iid, tid, me, them, "pending", now_us()))
        notify(c, them, "trip_invite", me, iid)
        return dict(invite=dict(person(row), id=iid, status="pending"))


@router.post("/api/invites/{iid}")
def answer_invite(iid: str, p: dict, r: Request):
    op = p.get("op")
    if op not in ("accept", "decline", "cancel"):
        fail("Choose accept, decline or cancel.")
    me = r.state.user
    with db() as c:
        inv = c.execute("select * from invites where id=?" + c.lock, (iid,)).fetchone()
        gone = "This invite is no longer open."
        if not inv:
            fail(gone, 404)
        if op == "cancel":
            if not c.execute("select 1 from access where trip=? and user_id=?", (inv["trip"], me)).fetchone():
                fail(gone, 404)
            if inv["status"] != "pending":
                fail("This invite has already been answered.", 409)
            c.execute("delete from invites where id=?", (iid,))
            c.execute("delete from activity where kind=? and ref=?", ("trip_invite", iid))
            return {"ok": True}
        if inv["invitee"] != me:
            fail(gone, 404)
        if inv["status"] != "pending":
            fail("You've already answered this invite.", 409)
        c.execute("update invites set status=? where id=?", ("accepted" if op == "accept" else "declined", iid))
        c.execute("update activity set seen=1 where user_id=? and kind=? and ref=?", (me, "trip_invite", iid))
        if op == "decline":
            return {"ok": True, "status": "declined"}
        c.execute("insert into access(trip, user_id) values(?,?) on conflict do nothing", (inv["trip"], me))
        notify(c, inv["inviter"], "trip_accept", me, inv["trip"])
        trip = c.execute("select owner, body from trips where id=?", (inv["trip"],)).fetchone()
        return dict(ok=True, status="accepted", id=inv["trip"],
                    seats=open_seats(normalize(json.loads(trip["body"]), trip["owner"])))


# Activity ------------------------------------------------------------------------------------

KINDS = ("tribe_request", "tribe_accept", "trip_invite", "trip_accept", "like", "comment", "join_request",
         "join_accept")


def post_ref(row):
    item = json.loads(row["body"])
    photos = item.get("photos") or []
    return dict(post=row["id"], kind=item.get("kind"), title=item.get("title") or "", city=item.get("city"),
                date=item.get("date"), thumb=photos[0]["thumb"] if photos else None)


def trip_ref(c, tid, show_id=True):
    row = c.execute("select body from trips where id=?", (tid,)).fetchone()
    if not row:
        return None
    t = json.loads(row["body"])
    return dict(id=tid if show_id else None, title=t["title"], city=t["city"], date=t["date"], duration=t["duration"])


def target_of(c, me, row, rel):
    """What an activity item is about, as it stands now; False when it is gone."""
    kind, ref = row["kind"], row["ref"]
    if kind in ("tribe_request", "tribe_accept"):
        return dict(relation=rel.get(row["actor"], "none"))
    if kind == "trip_invite":
        inv = c.execute("select * from invites where id=?", (ref,)).fetchone()
        trip = inv and trip_ref(c, inv["trip"], show_id=inv["status"] == "accepted")
        return dict(invite=inv["id"], status=inv["status"], trip=trip) if trip else False
    if kind == "trip_accept":
        mine = c.execute("select 1 from access where trip=? and user_id=?", (ref, me)).fetchone()
        trip = mine and trip_ref(c, ref)
        return dict(trip=trip) if trip else False
    if kind == "comment":
        com = c.execute("select * from comments where id=?", (ref,)).fetchone()
        post = com and c.execute("select * from posts where id=?", (com["post"],)).fetchone()
        return dict(post_ref(post), comment=com["id"], text=com["body"][:140]) if post else False
    post = c.execute("select * from posts where id=?", (ref,)).fetchone()
    return post_ref(post) if post else False


@router.get("/api/activity")
def activity(r: Request):
    me = r.state.user
    with db() as c:
        rows = c.execute("select * from activity where user_id=? order by created desc, id desc limit 100", (me,)).fetchall()
        blocked, rel = blocked_ids(c, me), links(c, me)
        actors = rows_by_id(c, {row["actor"] for row in rows})
        out = []
        for row in rows:
            actor = actors.get(row["actor"])
            if not actor or row["actor"] in blocked:
                continue
            target = target_of(c, me, row, rel)
            if target is False:
                continue
            out.append(dict(id=row["id"], kind=row["kind"], actor=person(actor), target=target,
                            at=row["created"] // 1000, read=bool(row["seen"])))
        return out


@router.post("/api/activity/read")
def activity_read(r: Request):
    with db() as c:
        c.execute("update activity set seen=1 where user_id=? and seen=0", (r.state.user,))
    return {"ok": True, "unread": 0}
