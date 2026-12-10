"""Trip storage helpers shared by the trip, invite and feed endpoints."""
import json
from .catalog import PLACES
from .engine import balances, MODES, origin, leg, generate, schedule
from .util import fail, uid, secrets_hash, now_us


def fetch(c, tid, user, lock=False):
    row = c.execute("select * from trips where id=? and exists(select 1 from access where trip=id and user_id=?)"
                    + (c.lock if lock else ""), (tid, user)).fetchone()
    if not row:
        fail("Trip unavailable for this browser.", 404)
    return row, normalize(json.loads(row["body"]), row["owner"])


def normalize(t, owner):
    """Give trips stored by earlier versions the fields added since."""
    for k, v in (("expenses", []), ("votes", {}), ("notes", []), ("photos", []), ("bookings", []), ("undo", None),
                 ("preferences", {}), ("upi", {}), ("interests", []), ("origin_id", None), ("pace", "Balanced"),
                 ("mode", "Auto"), ("start", 540), ("end", 1080), ("group", "Friends")):
        t.setdefault(k, v)
    # Before seats could be claimed, the organiser was the first traveller.
    t.setdefault("claims", {t["members"][0]: secrets_hash(owner)} if t["members"] else {})
    for day in t["days"]:
        for s in day:
            s.setdefault("status", "Planned")
            s.setdefault("pinned", False)
            s["leg"].setdefault("mode", t["mode"])
    for b in t["bookings"]:
        b.setdefault("place", None)
    return t


def spent_paise(t):
    return sum(e["paise"] for e in t["expenses"] if e.get("category") != "Settlement")


def seat(t, user):
    mine = secrets_hash(user)
    return next((m for m, h in t["claims"].items() if h == mine), None)


def open_seats(t):
    return [m for m in t["members"] if m not in t["claims"]]


def invites_for(c, tid):
    from .accounts import person
    out = []
    for row in c.execute("select i.id, i.status, p.username, p.name, p.avatar from invites i "
                         "join profiles p on p.id=i.invitee where i.trip=? order by i.created", (tid,)):
        out.append(dict(person(row), id=row["id"], status=row["status"]))
    return out


def view(c, row, t, user):
    b, s = balances(t)
    all_stops = [stop for day in t["days"] for stop in day]
    visited = sum(stop["status"] == "Visited" for stop in all_stops)
    spent = spent_paise(t) / 100
    score = round(60 * visited / max(1, len(all_stops)) + 40 * min(1, t["budget"] / max(1, spent))) if visited else None
    transport = []
    for day in t["days"]:
        points = [origin(t)] + [(PLACES[s["id"]]["lat"], PLACES[s["id"]]["lon"]) for s in day] + [origin(t)]
        comparisons = {}
        for mode in MODES:
            legs = [leg(a, b, mode) for a, b in zip(points, points[1:])]
            comparisons[mode] = {k: sum(x[k] for x in legs) for k in ("minutes", "cost")}
        transport.append(comparisons)
    story = c.execute("select id from stories where trip=?", (t["id"],)).fetchone()
    # Claims hold hashed browser ids, so only say which seats are taken and which is yours.
    return dict(t, owner=row["owner"] == user, invite=row["invite"] if row["owner"] == user else None,
                claims={m: True for m in t["claims"]}, me=seat(t, user), upi=dict(t["upi"]), spent=round(spent, 2),
                balances=b, settlements=s, score=score, transport=transport, story=story[0] if story else None,
                invites=invites_for(c, t["id"]))


def insert_trip(c, user, t):
    """Store a new trip owned by `user`, planning its days first if they are not given."""
    if "days" not in t:
        t["days"] = generate(t)
    c.execute("insert into trips(id, owner, invite, body, created) values(?,?,?,?,?)",
              (t["id"], user, uid(), json.dumps(t), now_us()))
    c.execute("insert into access(trip, user_id) values(?,?)", (t["id"], user))
    return t["id"]


def replay_days(t, plan):
    """Days for a copied trip: the original stops where they still fit, a fresh plan otherwise."""
    fresh = generate(t)
    days = []
    for i in range(t["duration"]):
        ids = [k for k in (plan[i] if i < len(plan) else []) if k in PLACES and PLACES[k]["city"] == t["city"]]
        ids = list(dict.fromkeys(ids))
        day = schedule(t, ids) if ids else None
        days.append(day if day else fresh[i])
    return days
