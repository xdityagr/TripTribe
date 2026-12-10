"""Deterministic, time-window-aware planner using explicit local travel estimates."""
from math import cos, hypot, radians, ceil
from copy import deepcopy
from .catalog import CITIES, PLACES

MODES = {"Walk": (4, 0), "Auto": (16, 16), "Taxi": (21, 24), "Private car": (23, 9), "Bus / metro": (14, 5)}
WALK_KM = 1  # legs shorter than this are walked, whatever the trip's mode

def distance(a, b):
    return hypot((a[0]-b[0])*111, (a[1]-b[1])*111*cos(radians(b[0]))) * 1.35

def leg(a, b, mode):
    km = distance(a, b)
    speed, rate = MODES[mode]
    return dict(km=round(km, 1), minutes=ceil(km/speed*60)+(5 if km > .1 else 0), cost=ceil(km*rate), mode=mode)

def hop(a, b, mode):
    """The leg a group actually takes: on foot when it is short, otherwise by the trip's mode."""
    return leg(a, b, "Walk" if distance(a, b) < WALK_KM else mode)

def origin(trip):
    base = trip.get("origin_id")
    if base:
        place = PLACES[base]
        return place["lat"], place["lon"]
    return tuple(CITIES[trip["city"]][2:])

def schedule(trip, ids, start=None, base=None):
    t = trip["start"] if start is None else start
    pos = base or origin(trip)
    stops = []
    for key in ids:
        p = PLACES[key]
        endpos = (p["lat"],p["lon"])
        route = hop(pos,endpos,trip["mode"])
        arrival = max(p["opens"], t+route["minutes"])
        finish = arrival+p["minutes"]
        if finish > p["closes"]:
            return None
        stops.append(dict(id=key, arrival=arrival, end=finish, leg=route, status="Planned", pinned=False))
        t, pos = finish+10, endpos
    back = hop(pos,origin(trip),trip["mode"])
    if stops and stops[-1]["end"]+back["minutes"] > trip["end"]:
        return None
    return stops

def generate(t):
    pool = [p for p in PLACES.values() if p["city"] == t["city"]]
    days = []
    for day in range(t["duration"]):
        ids = []
        limit = {"Relaxed":2,"Balanced":3,"Packed":4}[t["pace"]]
        for _ in range(limit):
            candidates = []
            for p in pool:
                trial = schedule(t,ids+[p["id"]])
                if trial is None:
                    continue
                route = trial[-1]["leg"]
                score = (22 if p["tag"] in t["interests"] else 0) - route["minutes"]*.65
                score -= (p["fee"]*len(t["members"])+route["cost"])*100/max(1,t["budget"])
                score += 4 if p["tag"] not in {PLACES[k]["tag"] for k in ids} else 0
                candidates.append((score,p))
            if not candidates:
                break
            p = max(candidates,key=lambda c:c[0])[1]
            ids.append(p["id"])
            pool.remove(p)
        days.append(schedule(t,ids) or [])
    return days

def proposal(t, day, reason, delay):
    old = t["days"][day]
    fixed = [s for s in old if s["status"] != "Planned"]
    remaining = [s for s in old if s["status"] == "Planned"]
    previous = [s for s in fixed if s["status"]=="Visited"]
    base = origin(t)
    start = t["start"] + delay
    if previous:
        last = previous[-1]
        place = PLACES[last["id"]]
        base = (place["lat"],place["lon"])
        start = last["end"] + 10 + delay
    if not remaining:
        raise ValueError("There are no remaining stops to adapt.")
    ids = [s["id"] for s in remaining]
    pinned = {s["id"]:s for s in remaining if s["pinned"]}
    used = {s["id"] for d in t["days"] for s in d}
    # Evaluate short alternatives, keeping a pinned stop at its original time.
    alternatives = [ids]
    for i,k in enumerate(ids):
        if k in pinned:
            continue
        alternatives.append(ids[:i]+ids[i+1:])
        for p in PLACES.values():
            if p["city"]==t["city"] and p["id"] not in used:
                alternatives.append(ids[:i]+[p["id"]]+ids[i+1:])
    best = None
    for option in alternatives:
        if not option:
            continue
        result = []
        pos, now = base,start
        for k in option:
            part = schedule(t,[k],now,pos)
            if not part:
                break
            s = part[0]
            if k in pinned:
                if s["arrival"] > pinned[k]["arrival"]:
                    break
                s.update(arrival=pinned[k]["arrival"],end=pinned[k]["end"],pinned=True)
            result.append(s)
            p=PLACES[k]
            pos,now=(p["lat"],p["lon"]),s["end"]+10
        if len(result)!=len(option):
            continue
        if result[-1]["end"]+hop(pos,origin(t),t["mode"])["minutes"]>t["end"]:
            continue
        penalty = sum(k not in option for k in ids) * 12
        score = -penalty - sum(s["leg"]["minutes"] for s in result)*.1
        if reason=="Rain":
            score -= sum(not PLACES[k]["indoor"] for k in option)*24
        elif reason=="Lower cost":
            score -= sum(PLACES[k]["fee"] for k in option)*.2
        elif reason=="Lighter day":
            score -= sum(PLACES[k]["minutes"] for k in option)*.4
        if best is None or score > best[0]:
            best = (score,result)
    if best is None:
        raise ValueError("No change fits the remaining window and pins. Unpin a stop or choose a smaller delay.")
    return deepcopy(fixed)+best[1]

def balances(t):
    totals={m:0 for m in t["members"]}
    for e in t["expenses"]:
        totals[e["payer"]]+=e["paise"]
        for m,share in e["shares"].items():
            totals[m]-=share
    creditors=[[m,n] for m,n in totals.items() if n>0]
    payments=[]
    for payer,debt in totals.items():
        due=-debt
        for c in creditors:
            amount=min(due,c[1])
            if amount>0:
                payments.append(dict(payer=payer,to=c[0],paise=amount))
                c[1]-=amount
                due-=amount
    return totals,payments

def replan(trip, day, ids, misfit="That order does not fit the opening hours or return window.",
        moved_pin="That edit would change a pinned time."):
    """Reschedule a day in the order given by ids.

    Stops already visited or skipped keep their place and times, and the rest are
    scheduled after them. Pinned stops must keep their times, the same rule `earlier`
    applies. Raises ValueError with a reason when the order does not work."""
    done = max((i+1 for i,s in enumerate(day) if s["status"] != "Planned"), default=0)
    prefix = day[:done]
    if ids[:done] != [s["id"] for s in prefix]:
        raise ValueError("Stops already visited or skipped stay where they are.")
    now, pos = trip["start"], None
    if prefix:
        last = PLACES[prefix[-1]["id"]]
        now, pos = prefix[-1]["end"]+10, (last["lat"],last["lon"])
    after = schedule(trip, ids[done:], now, pos)
    if after is None:
        raise ValueError(misfit)
    locked = {s["id"]:s["arrival"] for s in day[done:] if s["pinned"]}
    for s in after:
        if s["id"] in locked:
            if s["arrival"] != locked[s["id"]]:
                raise ValueError(moved_pin)
            s["pinned"] = True
    return deepcopy(prefix)+after

def best_insertion(trip, day, key):
    """Try every insertion after the last completed, skipped or pinned stop."""
    if any(s["id"] == key for s in day):
        return None
    fixed_end = max((i+1 for i,s in enumerate(day) if s["pinned"] or s["status"] != "Planned"), default=0)
    prefix = day[:fixed_end]
    suffix = [s["id"] for s in day[fixed_end:]]
    now, pos = trip["start"], origin(trip)
    if prefix:
        last = prefix[-1]
        p = PLACES[last["id"]]
        now, pos = last["end"]+10, (p["lat"],p["lon"])
    def transit(stops):
        if not stops:
            return 0
        last = PLACES[stops[-1]["id"]]
        back = hop((last["lat"],last["lon"]),origin(trip),trip["mode"])
        return sum(s["leg"]["minutes"] for s in stops) + back["minutes"]
    original = transit(day)
    candidates = []
    for i in range(len(suffix)+1):
        after = schedule(trip,suffix[:i]+[key]+suffix[i:],now,pos)
        if after is not None:
            candidate = prefix+after
            candidates.append((transit(candidate)-original,candidate))
    return min(candidates,key=lambda item:item[0]) if candidates else None
