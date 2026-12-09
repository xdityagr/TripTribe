"""Local-first TripTribe API. SQLite serialises edits across trip collaborators."""
import os
import re
import json
import sqlite3
import secrets
import base64
import io
import mimetypes
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from urllib.request import urlopen
from PIL import Image, ImageOps
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from .catalog import CITIES, PLACES, HOME_CITIES, HOLIDAYS, LONG_WEEKENDS, CITY_INFO
from .engine import generate, proposal, balances, MODES, schedule, origin, leg, hop, best_insertion, replan
from .assistant import classify

ROOT = Path(__file__).resolve().parents[1]
DATA = Path(os.getenv("TRIPTRIBE_DATA", ROOT/"data"))
DATA.mkdir(parents=True,exist_ok=True)
app = FastAPI(title="TripTribe",version="0.1")
def fail(message,code=400):
    raise HTTPException(code,message)
def clean(value,limit=160):
    if not isinstance(value,str) or not value.strip() or len(value)>limit:
        fail("Enter valid text within the field limit.")
    return value.strip()
def number(value,lo,hi):
    if type(value) is not int or not lo<=value<=hi:
        fail(f"Choose a number between {lo} and {hi}.")
    return value
def uid():
    return secrets.token_urlsafe(18)
@contextmanager
def db():
    con=sqlite3.connect(DATA/"trips.sqlite3",timeout=6)
    con.row_factory=sqlite3.Row
    try:
        con.execute("BEGIN IMMEDIATE")
        yield con
        con.commit()
    finally:
        con.close()
with db() as con:
    con.executescript("""
    CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, name TEXT, dna TEXT);
    CREATE TABLE IF NOT EXISTS trips(id TEXT PRIMARY KEY, owner TEXT, invite TEXT UNIQUE, body TEXT);
    CREATE TABLE IF NOT EXISTS access(trip TEXT, user TEXT, PRIMARY KEY(trip,user));
    CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, owner TEXT, body TEXT);
    CREATE TABLE IF NOT EXISTS stories(id TEXT PRIMARY KEY, trip TEXT UNIQUE, body TEXT);
    CREATE TABLE IF NOT EXISTS blocks(user TEXT, target TEXT, PRIMARY KEY(user,target));
    CREATE TABLE IF NOT EXISTS prefs(user TEXT PRIMARY KEY, body TEXT);
    """)
PACES=["Relaxed","Balanced","Packed"]
INTERESTS=["Food","History","Heritage","Craft","Shopping","Nature"]
@app.middleware("http")
async def session(request:Request,call_next):
    token=request.cookies.get("tt_session")
    fresh=False
    if request.url.path.startswith("/api"):
        with db() as c:
            if not token or not c.execute("select 1 from profiles where id=?",(token,)).fetchone():
                token=uid()
                c.execute("insert into profiles values(?,?,?)",(token,"Traveller","{}"))
                fresh=True
        request.state.user=token
    resp=await call_next(request)
    if fresh:
        resp.set_cookie("tt_session",token,httponly=True,samesite="strict",max_age=31536000)
    if request.url.path.startswith("/api"):
        resp.headers["Cache-Control"]="no-store"
    elif "cache-control" not in resp.headers:
        # Revalidate the app's files on every load (cheap 304s), so a rebuilt bundle shows at once.
        resp.headers["Cache-Control"]="no-cache"
    return resp

def fetch(c,tid,user):
    row=c.execute("select * from trips where id=? and exists(select 1 from access where trip=id and user=?)",(tid,user)).fetchone()
    if not row: fail("Trip unavailable for this browser.",404)
    return row,normalize(json.loads(row["body"]),row["owner"])
def normalize(t,owner):
    """Give trips stored by earlier versions the fields added since."""
    for k,v in (("expenses",[]),("votes",{}),("notes",[]),("photos",[]),("bookings",[]),("undo",None),("preferences",{}),
            ("upi",{}),("interests",[]),("origin_id",None),("pace","Balanced"),("mode","Auto"),("start",540),("end",1080),("group","Friends")):
        t.setdefault(k,v)
    # Before seats could be claimed, the organiser was the first traveller.
    t.setdefault("claims",{t["members"][0]:secrets_hash(owner)} if t["members"] else {})
    for day in t["days"]:
        for s in day:
            s.setdefault("status","Planned")
            s.setdefault("pinned",False)
            s["leg"].setdefault("mode",t["mode"])
    for b in t["bookings"]: b.setdefault("place",None)
    return t
def spent_paise(t):
    return sum(e["paise"] for e in t["expenses"] if e.get("category")!="Settlement")
def seat(t,user):
    mine=secrets_hash(user)
    return next((m for m,h in t["claims"].items() if h==mine),None)
def view(c,row,t,user):
    b,s=balances(t)
    all_stops=[stop for day in t["days"] for stop in day]
    visited=sum(stop["status"]=="Visited" for stop in all_stops)
    spent=spent_paise(t)/100
    score=round(60*visited/max(1,len(all_stops))+40*min(1,t["budget"]/max(1,spent))) if visited else None
    transport=[]
    for day in t["days"]:
        points=[origin(t)]+[(PLACES[s["id"]]["lat"],PLACES[s["id"]]["lon"]) for s in day]+[origin(t)]
        comparisons={}
        for mode in MODES:
            legs=[leg(a,b,mode) for a,b in zip(points,points[1:])]
            comparisons[mode]={k:sum(x[k] for x in legs) for k in ("minutes","cost")}
        transport.append(comparisons)
    # Claims hold hashed browser ids, so only say which seats are taken and which is yours.
    return dict(t,owner=row["owner"]==user,invite=row["invite"] if row["owner"]==user else None,
        claims={m:True for m in t["claims"]},me=seat(t,user),upi=dict(t["upi"]),spent=round(spent,2),
        balances=b,settlements=s,score=score,transport=transport,story=(lambda r:r[0] if r else None)(c.execute("select id from stories where trip=?",(t["id"],)).fetchone()))

@app.get("/api/home")
def home(r:Request):
    with db() as c:
        user=r.state.user
        profile=c.execute("select * from profiles where id=?",(user,)).fetchone()
        trips=[]
        for row in c.execute("select t.*,s.id as story from trips t join access a on a.trip=t.id left join stories s on s.trip=t.id where a.user=? order by t.rowid desc",(user,)):
            t=normalize(json.loads(row["body"]),row["owner"])
            summary={k:t[k] for k in ("id","title","city","date","duration","members","budget")}
            summary.update(spent=round(spent_paise(t)/100,2),stops=sum(len(day) for day in t["days"]),
                planned_days=sum(1 for day in t["days"] if day),photos=len(t["photos"]),notes=len(t["notes"]),
                story=row["story"],owner=row["owner"]==user,me=seat(t,user))
            trips.append(summary)
        mine=saved_prefs(c,user)
        return dict(cities=CITIES,places=PLACES,trips=trips,name=profile["name"],dna=json.loads(profile["dna"]),modes=list(MODES),
            home=mine.get("home"),style=mine.get("style"),home_cities=HOME_CITIES,holidays=HOLIDAYS,
            long_weekends=LONG_WEEKENDS,city_info=CITY_INFO)
# Home city and travel style live apart from profiles.dna, which the learn action overwrites.
def saved_prefs(c,user):
    row=c.execute("select body from prefs where user=?",(user,)).fetchone()
    return json.loads(row[0]) if row else {}
def travel_style(style):
    if not isinstance(style,dict): fail("Choose a travel style.")
    pace=style.get("pace")
    tags=style.get("interests")
    if pace not in PACES: fail("Choose a pace: Relaxed, Balanced or Packed.")
    if not isinstance(tags,list) or any(x not in INTERESTS for x in tags): fail("Unknown interest.")
    return dict(name=clean(style.get("name"),40),pace=pace,interests=list(dict.fromkeys(tags)))
@app.post("/api/profile")
def profile(payload:dict,r:Request):
    if not any(k in payload for k in ("name","home","style")): fail("Enter a name, home city or travel style.")
    name=clean(payload["name"],40) if "name" in payload else None
    home=payload.get("home")
    if home is not None and (not isinstance(home,str) or home not in HOME_CITIES): fail("Choose a home city from the list.")
    style=payload.get("style")
    if style is not None: style=travel_style(style)
    with db() as c:
        if name is not None: c.execute("update profiles set name=? where id=?",(name,r.state.user))
        if "home" in payload or "style" in payload:
            mine=saved_prefs(c,r.state.user)
            if "home" in payload: mine["home"]=home
            if "style" in payload: mine["style"]=style
            c.execute("insert into prefs values(?,?) on conflict(user) do update set body=excluded.body",(r.state.user,json.dumps(mine)))
    return {"ok":True}
@app.post("/api/trips")
def new_trip(p:dict,r:Request):
    city=p.get("city")
    if city not in CITIES: fail("Choose a supported destination.")
    try: start_date=date.fromisoformat(p.get("date",""))
    except (ValueError,TypeError): fail("Choose a start date.")
    names=p.get("members",[])
    if not isinstance(names,list) or not 1<=len(names)<=15: fail("Add one to fifteen travellers.")
    names=[clean(n,40) for n in names]
    if len(set(names))!=len(names): fail("Give each traveller a distinct name.")
    pace=p.get("pace","Balanced")
    mode=p.get("mode","Auto")
    if mode not in MODES or pace not in PACES: fail("Unknown pace or transport.")
    tags=p.get("interests",[])
    if not isinstance(tags,list) or any(x not in INTERESTS for x in tags): fail("Unknown interest.")
    start=number(p.get("start",540),360,1080)
    end=number(p.get("end",1080),start+60,1380)
    base=p.get("origin_id")
    if base and (base not in PLACES or PLACES[base]["city"]!=city): fail("Choose a local starting point.")
    t=dict(id=uid(),city=city,title=clean(p.get("title") or f"{city} journal",90),date=str(start_date),
        duration=number(p.get("duration",2),1,7),budget=number(p.get("budget",10000),1,10000000),
        members=names,pace=pace,mode=mode,group=clean(p.get("group","Friends"),30),start=start,end=end,
        origin_id=base,interests=tags,version=1,expenses=[],votes={},notes=[],photos=[],bookings=[],undo=None,
        claims={names[0]:secrets_hash(r.state.user)},upi={})
    t["days"]=generate(t)
    with db() as c:
        c.execute("insert into trips values(?,?,?,?)",(t["id"],r.state.user,uid(),json.dumps(t)))
        c.execute("insert into access values(?,?)",(t["id"],r.state.user))
    return {"id":t["id"]}
@app.get("/api/trips/{tid}")
def get_trip(tid:str,r:Request):
    with db() as c:
        row,t=fetch(c,tid,r.state.user)
        return view(c,row,t,r.state.user)
@app.post("/api/join/{token}")
def join(token:str,r:Request):
    with db() as c:
        row=c.execute("select id from trips where invite=?",(token,)).fetchone()
        if not row: fail("This invite has expired.",404)
        c.execute("insert or ignore into access values(?,?)",(row["id"],r.state.user))
        return {"id":row["id"]}

def new_photo(raw):
    try:
        if not isinstance(raw,str) or len(raw)>4000000: raise ValueError()
        with Image.open(io.BytesIO(base64.b64decode(raw.split(",",1)[1],validate=True))) as im:
            if im.width*im.height>16000000: raise ValueError()
            im=ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((1080,1080))
            out=io.BytesIO()
            im.save(out,"JPEG",quality=78)
            return "data:image/jpeg;base64,"+base64.b64encode(out.getvalue()).decode()
    except Exception: fail("Choose a JPEG, PNG or WebP photo smaller than 3 MB.")
@app.post("/api/trips/{tid}/action")
def action(tid:str,p:dict,r:Request):
    with db() as c:
        row,t=fetch(c,tid,r.state.user)
        if p.get("version")!=t["version"]: fail("The trip changed. Refresh and retry.",409)
        op=p.get("op")
        d=number(p.get("day",0),0,len(t["days"])-1)
        day=t["days"][d]
        key=p.get("place")
        stop=next((s for s in day if s["id"]==key),None)
        if op in ("visit","skip","pin","vote"):
            if not stop: fail("Stop unavailable.")
            if op=="vote":
                voters=t["votes"].setdefault(key,[])
                vote_id=secrets_hash(r.state.user)
                if vote_id in voters: voters.remove(vote_id)
                else: voters.append(vote_id)
            elif op=="pin": stop["pinned"]=not stop["pinned"]
            else: stop["status"]="Visited" if op=="visit" else "Skipped"
            t["undo"]=None
        elif op in ("preview","apply"):
            reason=p.get("reason","Delay")
            if reason not in ["Delay","Rain","Lower cost","Lighter day"]: fail("Unknown scenario.")
            try: proposed=proposal(t,d,reason,number(p.get("delay",0),0,240))
            except ValueError as e: fail(str(e))
            if op=="preview": return {"before":day,"after":proposed}
            t["undo"]=[d,day]
            t["days"][d]=proposed
        elif op=="undo":
            if not t["undo"]: fail("There is no change to undo.")
            i,prev=t["undo"][:2]
            t["days"][i]=prev
            if len(t["undo"])>2:
                # A base change also restores the trip's base, hours and every day it rescheduled.
                extra=t["undo"][2]
                t.update(extra["trip"])
                for j,old in extra["days"]: t["days"][j]=old
            t["undo"]=None
        elif op=="add":
            if key not in PLACES or PLACES[key]["city"]!=t["city"]: fail("Choose a local place.")
            if any(s["id"]==key for s in day): fail("Already in this day.")
            if p.get("at") is None:
                insertion=best_insertion(t,day,key)
                if insertion is None: fail("This stop does not fit before closing or your day’s end.")
                result=insertion[1]
            else:
                ids=[s["id"] for s in day]
                ids.insert(number(p["at"],0,len(day)),key)
                try: result=replan(t,day,ids,misfit="This stop does not fit there before closing or your day’s end.")
                except ValueError as e: fail(str(e))
            t["undo"]=[d,day]
            t["days"][d]=result
        elif op=="move":
            if not stop: fail("Stop unavailable.")
            ids=[s["id"] for s in day if s["id"]!=key]
            ids.insert(number(p.get("to"),0,len(day)-1),key)
            try: result=replan(t,day,ids)
            except ValueError as e: fail(str(e))
            t["undo"]=[d,day]
            t["days"][d]=result
        elif op=="base":
            if "origin_id" not in p: fail("Choose where you’re staying.")
            base=p["origin_id"] or None
            if base is not None and (not isinstance(base,str) or base not in PLACES or PLACES[base]["city"]!=t["city"]): fail("Choose a local starting point.")
            start=number(p.get("start",t["start"]),360,1080)
            end=number(p.get("end",t["end"]),start+60,1380)
            before={k:t[k] for k in ("origin_id","start","end")}
            t.update(origin_id=base,start=start,end=end)
            changed=[]
            for i,stops in enumerate(t["days"]):
                if any(s["status"]!="Planned" for s in stops): continue
                try: result=replan(t,stops,[s["id"] for s in stops],
                    misfit=f"Day {i+1} no longer fits from there. Remove a stop or allow more time first.",
                    moved_pin=f"Day {i+1} has a pinned time this would change. Unpin it first.")
                except ValueError as e: fail(str(e))
                changed.append([i,stops])
                t["days"][i]=result
            t["undo"]=[d,day,dict(trip=before,days=changed)]
        elif op in ("earlier","remove","balance"):
            if any(s["status"]!="Planned" for s in day): fail("Use Today to adapt a day already in progress.")
            keys=[s["id"] for s in day]
            if op=="balance":
                prefs=t.get("preferences",{})
                def support(k):
                    return sum(PLACES[k]["tag"] in interests for interests in prefs.values())+len(t["votes"].get(k,[]))
                keys=sorted(keys,key=support,reverse=True)
            else:
                if key not in keys: fail("Choose a scheduled stop.")
                i=keys.index(key)
                if op=="remove":
                    if day[i]["pinned"]: fail("Unpin this stop before removing it.")
                    keys.pop(i)
                elif i: keys[i-1],keys[i]=keys[i],keys[i-1]
            result=schedule(t,keys)
            if result is None: fail("That order does not fit the opening hours or return window.")
            locked={s["id"]:s["arrival"] for s in day if s["pinned"]}
            for s in result:
                if s["id"] in locked:
                    if s["arrival"]!=locked[s["id"]]: fail("That edit would change a pinned time.")
                    s["pinned"]=True
            t["undo"]=[d,day]
            t["days"][d]=result
        elif op=="preference":
            member=p.get("member")
            if member not in t["members"]: fail("Choose a trip member.")
            interest=p.get("interest")
            if interest not in {v["tag"] for v in PLACES.values()}: fail("Choose a known interest.")
            t.setdefault("preferences",{})[member]=[interest]
        elif op=="expense":
            amount=number(p.get("paise"),1,1000000000)
            people=p.get("participants")
            payer=p.get("payer")
            if not isinstance(people,list) or not people or any(m not in t["members"] for m in people) or len(set(people))!=len(people) or payer not in t["members"]: fail("Check the payer and participants.")
            q,rem=divmod(amount,len(people))
            t["expenses"].append(dict(id=uid(),name=clean(p.get("name")),paise=amount,payer=payer,
                shares={m:q+(i<rem) for i,m in enumerate(people)},day=d,category=clean(p.get("category","Other"),30)))
        elif op=="settle":
            # Recorded as a payment from one traveller to another, so balances net out.
            payer,payee=p.get("from"),p.get("to")
            if payer not in t["members"] or payee not in t["members"] or payer==payee: fail("Choose who paid and who was paid.")
            amount=number(p.get("paise"),1,1000000000)
            t["expenses"].append(dict(id=uid(),name="Settlement",paise=amount,payer=payer,shares={payee:amount},day=d,category="Settlement"))
        elif op in ("claim","upi","rename"):
            member=p.get("member")
            if member not in t["members"]: fail("Choose a trip member.")
            mine=secrets_hash(r.state.user)
            holder=t["claims"].get(member)
            if op=="claim":
                if holder and holder!=mine: fail("Someone else has already claimed this seat.")
                t["claims"]={m:h for m,h in t["claims"].items() if h!=mine}
                t["claims"][member]=mine
            elif row["owner"]!=r.state.user and holder!=mine: fail("Only the organiser or this traveller can change this seat.",403)
            elif op=="upi":
                value=p.get("upi")
                if not isinstance(value,str): fail("Enter a UPI ID such as name@bank.")
                value=value.strip()
                if not value: t["upi"].pop(member,None)
                elif re.fullmatch(r"[\w.\-]{2,256}@[A-Za-z][A-Za-z0-9.]{1,63}",value,re.ASCII): t["upi"][member]=value
                else: fail("Enter a UPI ID such as name@bank.")
            else:
                name=clean(p.get("name"),40)
                if name!=member and name in t["members"]: fail("Give each traveller a distinct name.")
                rename(t,member,name)
        elif op=="note": t["notes"].append(dict(text=clean(p.get("text"),1500),day=d))
        elif op=="photo":
            if len(t["photos"])>=20: fail("The local journal holds 20 photos.")
            t["photos"].append(dict(src=new_photo(p.get("src")),day=d))
        elif op=="booking":
            if key is not None and (not isinstance(key,str) or key not in PLACES or PLACES[key]["city"]!=t["city"]): fail("Choose a place in this destination.")
            t["bookings"].append(dict(text=clean(p.get("text")),day=d,place=key))
        elif op=="learn":
            prefs=dict(pace=t["pace"],interests=t["interests"],feedback=clean(p.get("feedback","Comfortable"),80))
            if prefs["feedback"]=="Too rushed": prefs["pace"]="Relaxed"
            if prefs["feedback"]=="I wanted more stops": prefs["pace"]="Packed"
            c.execute("update profiles set dna=? where id=?",(json.dumps(prefs),r.state.user))
        elif op in ("share","revoke","invite"):
            if row["owner"]!=r.state.user: fail("Only the organiser can manage links.",403)
            if op=="invite": c.execute("update trips set invite=? where id=?",(uid(),tid))
            else:
                c.execute("delete from stories where trip=?",(tid,))
                if op=="share":
                    snapshot=dict(city=t["city"],title=t["title"],visits=[PLACES[s["id"]]["name"] for day in t["days"] for s in day if s["status"]=="Visited"],photos=t["photos"] if p.get("photos") is True else [])
                    c.execute("insert into stories values(?,?,?)",(uid(),tid,json.dumps(snapshot)))
        else: fail("Unknown action.")
        t["version"]+=1
        c.execute("update trips set body=? where id=?",(json.dumps(t),tid))
        row=c.execute("select * from trips where id=?",(tid,)).fetchone()
        return view(c,row,t,r.state.user)

def secrets_hash(value):
    import hashlib
    return hashlib.sha256(value.encode()).hexdigest()[:24]
def rename(t,old,new):
    """Rename a traveller everywhere the trip refers to them by name."""
    swap=lambda m:new if m==old else m
    t["members"]=[swap(m) for m in t["members"]]
    for e in t["expenses"]:
        e["payer"]=swap(e["payer"])
        e["shares"]={swap(m):v for m,v in e["shares"].items()}
    for k in ("preferences","claims","upi"):
        t[k]={swap(m):v for m,v in t[k].items()}

@app.post("/api/assistant")
def assistant(p:dict):
    return classify(clean(p.get("text"),500))

@app.get("/api/trips/{tid}/radar")
def radar(tid:str,r:Request,day:int=0):
    with db() as c:
        _,t=fetch(c,tid,r.state.user)
    current=t["days"][number(day,0,t["duration"]-1)]
    fits={}
    for p in PLACES.values():
        if p["city"]!=t["city"]: continue
        insertion=best_insertion(t,current,p["id"])
        if insertion is not None: fits[p["id"]]=max(0,insertion[0])
    return fits

@app.get("/api/trips/{tid}/options")
def options(tid:str,r:Request,day:int=0,window:int=120,at:int=540):
    with db() as c:
        _,t=fetch(c,tid,r.state.user)
    d=t["days"][number(day,0,t["duration"]-1)]
    now=number(at,0,1439)
    deadline=min(t["end"],now+number(window,1,720))
    previous=[s for s in d if s["status"]=="Visited"]
    pos=origin(t)
    if previous:
        p=PLACES[previous[-1]["id"]]
        pos=(p["lat"],p["lon"])
        now=max(now,previous[-1]["end"])
    anchor=origin(t)
    fixed=next((s for s in d if s["pinned"] and s["status"]=="Planned" and s["arrival"]>=now),None)
    if fixed and fixed["arrival"]<=deadline:
        p=PLACES[fixed["id"]]
        anchor=(p["lat"],p["lon"])
        deadline=fixed["arrival"]
    choices=[]
    for p in PLACES.values():
        if p["city"]!=t["city"] or any(s["id"]==p["id"] for s in previous) or fixed and fixed["id"]==p["id"]: continue
        coordinate=(p["lat"],p["lon"])
        outward=hop(pos,coordinate,t["mode"])
        back=hop(coordinate,anchor,t["mode"])
        visit_start=max(now+outward["minutes"],p["opens"])
        end=visit_start+p["minutes"]
        if end>p["closes"] or end+back["minutes"]>deadline: continue
        choices.append(dict(place=p["id"],total=end+back["minutes"]-now,cost=p["fee"]*len(t["members"])+outward["cost"]+back["cost"],match=p["tag"] in t["interests"]))
    return sorted(choices,key=lambda x:(not x["match"],x["total"]))[:3]

@app.get("/api/stories/{key}")
def story(key:str):
    with db() as c:
        row=c.execute("select body from stories where id=?",(key,)).fetchone()
        if not row: fail("This story is no longer shared.",404)
        return json.loads(row[0])

# WMO weather interpretation codes, as Open-Meteo reports them, in a few words.
CONDITIONS={0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Cloudy",45:"Fog",48:"Fog",
    51:"Drizzle",53:"Drizzle",55:"Drizzle",56:"Freezing drizzle",57:"Freezing drizzle",
    61:"Light rain",63:"Rain",65:"Heavy rain",66:"Freezing rain",67:"Freezing rain",
    71:"Snow",73:"Snow",75:"Heavy snow",77:"Snow",80:"Showers",81:"Showers",82:"Heavy showers",
    85:"Snow showers",86:"Snow showers",95:"Thunderstorm",96:"Thunderstorm",99:"Thunderstorm"}
def fetch_json(url):
    """The one network call behind /api/weather; tests replace it."""
    with urlopen(url,timeout=3) as response:
        return json.load(response)
def current_weather(now):
    try:
        code=int(now["weather_code"])
        return dict(temp=round(now["temperature_2m"]),code=code,condition=CONDITIONS.get(code,"Changeable"),is_day=bool(now["is_day"]))
    except (KeyError,TypeError,ValueError):
        return None
@app.get("/api/weather/{city}")
def weather(city:str):
    if city not in HOME_CITIES: fail("Unknown destination.")
    lat,lon=HOME_CITIES[city]["lat"],HOME_CITIES[city]["lon"]
    try:
        data=fetch_json(f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&daily=temperature_2m_max,precipitation_probability_max&current=temperature_2m,weather_code,is_day&timezone=Asia%2FKolkata&forecast_days=7")
        return {"daily":data["daily"],"current":current_weather(data.get("current")),"source":"Open-Meteo"}
    except (OSError,ValueError,KeyError,TypeError,AttributeError):
        return {"daily":None,"current":None,"source":"Forecast unavailable. Rain simulation remains available."}

@app.get("/api/community/{city}")
def community(city:str,r:Request):
    with db() as c:
        result=[]
        for row in c.execute("select * from posts order by rowid desc"):
            item=json.loads(row["body"])
            owner=row["owner"]
            user=r.state.user
            if item["city"]!=city or c.execute("select 1 from blocks where (user=? and target=?) or (user=? and target=?)",(user,owner,owner,user)).fetchone(): continue
            if item["review"]!="visible" and owner!=user: continue
            requests=item.pop("requests")
            item.update(id=row["id"],mine=owner==user,status=requests.get(secrets_hash(user),{}).get("status"),applicants=list(requests.values()) if owner==user else [])
            result.append(item)
        return result
@app.post("/api/community")
def post(p:dict,r:Request):
    city=p.get("city")
    kind=p.get("kind")
    if city not in CITIES or kind not in ["Buddy","Join a day","Carpool","Hidden gem","Travel story","Safety report"]: fail("Choose a destination and post type.")
    user=r.state.user
    with db() as c:
        name=c.execute("select name from profiles where id=?",(user,)).fetchone()[0]
        item=dict(city=city,kind=kind,title=clean(p.get("title"),100),text=clean(p.get("text"),1000),
            date=clean(p.get("date"),20),capacity=number(p.get("capacity",1),1,20),host=name,
            review="pending" if kind=="Safety report" else "visible",requests={})
        try: date.fromisoformat(item["date"])
        except ValueError: fail("Choose a valid date.")
        if p.get("interest"): item["interest"]=clean(p["interest"],40)
        if p.get("pace"): item["pace"]=clean(p["pace"],30)
        if p.get("place"):
            place=PLACES.get(p["place"])
            if not place or place["city"]!=city: fail("Choose a place in this destination.")
            item["place"]=place["id"]
        c.execute("insert into posts values(?,?,?)",(uid(),user,json.dumps(item)))
    return {"ok":True}
@app.post("/api/community/{key}")
def interact(key:str,p:dict,r:Request):
    with db() as c:
        row=c.execute("select * from posts where id=?",(key,)).fetchone()
        if not row: fail("Post unavailable.",404)
        item=json.loads(row["body"])
        user=r.state.user
        owner=row["owner"]
        op=p.get("op")
        if op=="block" and user!=owner: c.execute("insert or ignore into blocks values(?,?)",(user,owner))
        elif op=="report": item["review"]="pending"
        elif op=="request" and owner!=user and item["review"]=="visible":
            if c.execute("select 1 from blocks where (user=? and target=?) or (user=? and target=?)",(user,owner,owner,user)).fetchone(): fail("Post unavailable.",404)
            k=secrets_hash(user)
            if k in item["requests"]: fail("Request already recorded.")
            item["requests"][k]=dict(key=k,name=c.execute("select name from profiles where id=?",(user,)).fetchone()[0],status="Requested")
        elif op in ["Accept","Decline"] and owner==user:
            entry=item["requests"].get(p.get("key"))
            if not entry: fail("Request unavailable.")
            if op=="Accept" and sum(x["status"]=="Accepted" for x in item["requests"].values())>=item["capacity"]: fail("No spaces left.")
            entry["status"]="Accepted" if op=="Accept" else "Declined"
        elif op=="delete" and owner==user:
            c.execute("delete from posts where id=?",(key,))
            return {"ok":True}
        else: fail("Action unavailable.",403)
        c.execute("update posts set body=? where id=?",(json.dumps(item),key))
        return {"ok":True}

# Windows registries often lack these, and browsers expect the right types.
mimetypes.add_type("font/woff2",".woff2")
mimetypes.add_type("application/manifest+json",".webmanifest")
app.mount("/",StaticFiles(directory=ROOT/"web/public",html=True),name="web")
