"""Sessions, sign-in (Firebase, its emulator, dev), the guest-to-account merge, usernames and profile fields.

A user is a profiles row. A guest is a user with no linked sign-in (firebase_uid is null).
The tt_session cookie holds a random token; the sessions table maps its SHA-256 to a user.
"""
import argparse
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from functools import lru_cache
from pathlib import Path
from typing import Optional
from urllib.request import urlopen
import jwt
from cryptography.x509 import load_pem_x509_certificate
from fastapi import APIRouter, Body, Request
from .moderate import check, screen
from .store import db, is_conflict
from .util import fail, clean, marks, optional_text, uid, secrets_hash, now_us, on_vercel, production, throttle

router = APIRouter()
COOKIE = "tt_session"
DEFAULT_NAME = "Traveller"
LEVELS = ("everyone", "tribe", "nobody")
DEFAULT_PRIVACY = dict(discoverable="everyone", add_to_trips="everyone")
# Cities with a cover photo in web/public/photos (a test keeps this in step with the files).
COVER_CITIES = ("Jaipur", "Udaipur", "Kochi", "Panaji", "Mysuru", "Delhi", "Bengaluru", "Mumbai", "Chennai",
                "Kolkata", "Ahmedabad", "Lucknow", "Hyderabad", "Pune", "Chandigarh")
PROVIDERS = {"google.com": "google", "password": "email", "emailLink": "email", "phone": "phone"}
BAD_TOKEN = "Sign-in didn't go through. Please try again."


# Sessions ------------------------------------------------------------------------------------

def token_key(token):
    return hashlib.sha256(token.encode()).hexdigest()


def new_guest(c):
    user = uid()
    c.execute("insert into profiles(id, name, dna, created) values(?,?,?,?)", (user, DEFAULT_NAME, "{}", now_us()))
    return user


def start_session(c, user):
    token = secrets.token_urlsafe(32)
    now = now_us()
    c.execute("insert into sessions(token, user_id, created, seen) values(?,?,?,?)", (token_key(token), user, now, now))
    return token


DAY = 86400 * 1_000_000
SESSION_DAYS = 180  # an account's session ends after this long unused
GUEST_DAYS = 7  # a guest who saved nothing is forgotten after this long unseen
BUSY_NETWORK = "Lots of people on your network are opening TripTribe right now. Please try again in a few minutes."


def session_row(c, key):
    return c.execute("select s.user_id, s.created, s.seen, p.firebase_uid from sessions s "
                     "left join profiles p on p.id=s.user_id where s.token=?", (key,)).fetchone()


def resolve(token, ip=None):
    """The user behind a cookie: (user id, their token, a token to send as the cookie, or None).

    Using a session keeps it alive: once a day its last use moves on and the cookie is sent again.
    An account's session ends after SESSION_DAYS unused. A guest's never does, since the cookie is
    the only key to their trips. A browser without a session becomes a new guest, at most
    LIMITS["guest"] an hour from one network (`ip`), counted by a keyed hash of the address."""
    now = now_us()
    with db() as c:
        if token and len(token) <= 200:
            key = token_key(token)
            row = session_row(c, key)
            if not row:
                # A cookie from before sessions existed holds the profile id itself. Adopt it, once.
                if c.execute("update profiles set legacy=0 where id=? and legacy=1", (token,)).rowcount:
                    c.execute("insert into sessions(token, user_id, created, seen) values(?,?,?,?)", (key, token, now, now))
                    return token, token, None
                row = session_row(c, key)
            if row:
                last = row["seen"] or row["created"] or 0
                if row["firebase_uid"] and last < now - SESSION_DAYS * DAY:
                    c.execute("delete from sessions where token=?", (key,))
                elif last < now - DAY:
                    c.execute("update sessions set seen=? where token=?", (now, key))
                    return row["user_id"], token, token
                else:
                    return row["user_id"], token, None
        if ip is not None:
            throttle(c, "ip:" + ip_hash(c, ip), "guest", BUSY_NETWORK)
        user = new_guest(c)
        fresh = start_session(c, user)
        return user, fresh, fresh


def ip_hash(c, ip):
    """A keyed hash of a network address, enough to count new guests from it. The address itself is
    never stored; the key is random, made once per database."""
    row = c.execute("select value from meta where key=?", ("ip_salt",)).fetchone()
    if not row:
        c.execute("insert into meta(key, value) values(?,?) on conflict(key) do nothing", ("ip_salt", secrets.token_hex(16)))
        row = c.execute("select value from meta where key=?", ("ip_salt",)).fetchone()
    return hmac.new(row["value"].encode(), str(ip).encode(), hashlib.sha256).hexdigest()[:32]


def set_cookie(response, request, token):
    secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(COOKIE, token, max_age=31536000, path="/", httponly=True, samesite="strict", secure=secure)


def rotate(c, r, user):
    """End the current session and start one for `user`; the middleware sends the new cookie."""
    if getattr(r.state, "token", None):
        c.execute("delete from sessions where token=?", (token_key(r.state.token),))
    r.state.set_token = start_session(c, user)


# Idle guests ---------------------------------------------------------------------------------
# Every browser without a session becomes a guest, so guests who never saved anything would pile
# up. Once an hour, prune() forgets those unseen for GUEST_DAYS, along with ended account sessions
# and spent rate-limit rows. Anything a guest made or joined keeps them: trips, seats, saved prefs,
# a name, learned pace, blocks, invites, activity. Guests from before sessions (legacy) stay too.

EMPTY_GUESTS = """
select p.id from profiles p
where p.firebase_uid is null and coalesce(p.legacy, 0) = 0 and coalesce(p.created, 0) < ?
  and coalesce(p.name, ?) = ? and coalesce(p.dna, '{}') = '{}' and p.avatar is null
  and not exists (select 1 from sessions x where x.user_id = p.id and coalesce(x.seen, x.created, 0) >= ?)
  and not exists (select 1 from access x where x.user_id = p.id)
  and not exists (select 1 from trips x where x.owner = p.id)
  and not exists (select 1 from posts x where x.owner = p.id)
  and not exists (select 1 from stories x where x.owner = p.id)
  and not exists (select 1 from prefs x where x.user_id = p.id)
  and not exists (select 1 from comments x where x.owner = p.id)
  and not exists (select 1 from media x where x.owner = p.id)
  and not exists (select 1 from blocks x where x.user_id = p.id)
  and not exists (select 1 from invites x where x.inviter = p.id or x.invitee = p.id)
  and not exists (select 1 from activity x where x.user_id = p.id or x.actor = p.id)
limit 2000"""
GONE_WITH_A_GUEST = (("sessions", "user_id"), ("rate", "user_id"), ("likes", "user_id"), ("reports", "user_id"),
                     ("blocks", "target"), ("tribe", "a"), ("tribe", "b"), ("profiles", "id"))


def prune():
    """Forget idle guests who saved nothing, ended account sessions and old rate rows. Returns the guests removed."""
    now = now_us()
    with db() as c:
        idle = now - GUEST_DAYS * DAY
        ids = [row["id"] for row in c.execute(EMPTY_GUESTS, (idle, DEFAULT_NAME, DEFAULT_NAME, idle)).fetchall()]
        for i in range(0, len(ids), 500):
            chunk = ids[i:i + 500]
            for table, column in GONE_WITH_A_GUEST:
                c.execute(f"delete from {table} where {column} in ({marks(len(chunk))})", chunk)
        c.execute("delete from sessions where coalesce(seen, created, 0) < ? and user_id in "
                  "(select id from profiles where firebase_uid is not null)", (now - SESSION_DAYS * DAY,))
        c.execute("delete from rate where created < ?", (now - 2 * DAY,))  # the longest window is a day
    return len(ids)


_prune_at = [0.0]  # when this instance last went to prune (time.monotonic()); 0 for never
HOUR = 3600


def prune_due(now=None):
    """True at most once an hour per server instance."""
    now = time.monotonic() if now is None else now
    if _prune_at[0] and now - _prune_at[0] < HOUR:
        return False
    _prune_at[0] = now
    return True


def claim_prune(c, now):
    """True for the one instance that takes this hour's prune; the others skip it."""
    c.execute("insert into meta(key, value) values(?,?) on conflict(key) do nothing", ("pruned", "0"))
    return c.execute("update meta set value=? where key=? and cast(value as bigint) < ?",
                     (str(now), "pruned", now - HOUR * 1_000_000)).rowcount == 1


def run_prune():
    """The hourly prune, from a request. A failure is logged and never reaches the request."""
    try:
        with db() as c:
            mine = claim_prune(c, now_us())
        if mine:
            prune()
    except Exception:
        logging.getLogger("triptribe").exception("Pruning idle guests failed")


def main(argv=None):
    """python -m backend.accounts prune: forget idle guests who saved nothing, now."""
    from . import app  # noqa: F401  (connects the store the server uses)
    parser = argparse.ArgumentParser(prog="python -m backend.accounts")
    parser.add_argument("action", choices=["prune"])
    parser.parse_args(argv)
    print(f"Removed {prune()} idle guests who saved nothing.")


# People --------------------------------------------------------------------------------------

def profile(c, user):
    return c.execute("select * from profiles where id=?", (user,)).fetchone()


def privacy_of(row):
    return dict(DEFAULT_PRIVACY, **json.loads(row["privacy"] or "{}"))


def account_of(row):
    if not row or not row["firebase_uid"]:
        return None
    return dict(username=row["username"], email=row["email"], provider=row["provider"], avatar=row["avatar"],
                cover=row["cover"], bio=row["bio"] or "", languages=json.loads(row["languages"] or "[]"),
                privacy=privacy_of(row))


def person(row):
    """How someone appears next to what they did: {username, name, avatar}."""
    return dict(username=row["username"], name=row["name"], avatar=row["avatar"])


def require_account(c, user, doing="do that"):
    row = profile(c, user)
    if not row or not row["firebase_uid"]:
        fail(f"Create an account or sign in to {doing}.", 401)
    return row


# Firebase ID tokens --------------------------------------------------------------------------

CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
_keys = {"keys": {}, "until": 0.0, "fetched": 0.0}


def fetch_certs():
    """Google's current token-signing certificates and their cache lifetime. Tests replace this."""
    with urlopen(CERTS_URL, timeout=5) as response:
        age = re.search(r"max-age=(\d+)", response.headers.get("Cache-Control", ""))
        return json.load(response), int(age.group(1)) if age else 3600


def signing_keys(refresh=False):
    stale = time.time() >= _keys["until"]
    if stale or (refresh and time.time() - _keys["fetched"] > 60):
        try:
            certs, age = fetch_certs()
            keys = {kid: load_pem_x509_certificate(pem.encode()).public_key() for kid, pem in certs.items()}
        except (OSError, ValueError, TypeError, AttributeError):
            fail("Sign-in is unavailable right now. Try again in a minute.", 503)
        _keys.update(keys=keys, until=time.time() + min(age, 86400), fetched=time.time())
    return _keys["keys"]


def emulator_host():
    host = os.getenv("FIREBASE_AUTH_EMULATOR_HOST")
    return host if host and not production() else None


# The web app's Firebase settings. backend/firebase_web.json holds the project's public web config,
# so a local server signs in for real with no setup. FIREBASE_* environment variables win over it;
# naming another project drops the committed values entirely. The emulator never uses them: it runs
# its own demo project (the one in .firebaserc).
WEB_CONFIG = Path(__file__).with_name("firebase_web.json")
EMULATOR_PROJECT = "demo-triptribe"
FIREBASE_ENV = dict(apiKey="FIREBASE_API_KEY", authDomain="FIREBASE_AUTH_DOMAIN", projectId="FIREBASE_PROJECT_ID",
                    appId="FIREBASE_APP_ID")


@lru_cache(maxsize=1)
def committed_web_config():
    try:
        data = json.loads(WEB_CONFIG.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return {k: data[k] for k in FIREBASE_ENV if isinstance(data.get(k), str) and data[k].strip()}


def web_settings():
    env = {k: os.environ[name].strip() for k, name in FIREBASE_ENV.items() if os.getenv(name, "").strip()}
    if emulator_host():
        base = dict(projectId=EMULATOR_PROJECT, apiKey="demo-api-key")
    else:
        base = dict(committed_web_config())
        if env.get("projectId", base.get("projectId")) != base.get("projectId"):
            base = {}
    settings = dict(base, **env)
    if settings.get("projectId"):
        settings.setdefault("authDomain", settings["projectId"] + ".firebaseapp.com")
    return settings


def firebase_project():
    """The project ID tokens must be issued for, or None when sign-in isn't set up."""
    return web_settings().get("projectId")


def firebase_config():
    """What the browser's Firebase SDK needs: {apiKey, authDomain, projectId, appId}, or None."""
    settings = web_settings()
    if not settings.get("projectId") or not settings.get("apiKey"):
        return None
    return dict(apiKey=settings["apiKey"], authDomain=settings["authDomain"], projectId=settings["projectId"],
                appId=settings.get("appId"))


def dev_auth():
    """Test sign-in without Firebase. Never on Vercel, whatever the environment says."""
    return os.getenv("TT_DEV_AUTH") == "1" and not on_vercel()


def verify_id_token(token):
    """The claims of a Firebase ID token: RS256 against Google's certificates, or unsigned from the emulator."""
    project = firebase_project()
    if not project:
        fail("Sign-in isn't set up on this server yet.", 503)
    if not isinstance(token, str) or not 20 < len(token) < 8192:
        fail(BAD_TOKEN, 401)
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError:
        fail(BAD_TOKEN, 401)
    issuer = "https://securetoken.google.com/" + project
    required = {"require": ["exp", "iat", "sub", "aud", "iss"]}
    try:
        if header.get("alg") == "none":
            if not emulator_host():
                fail(BAD_TOKEN, 401)
            options = dict(required, verify_signature=False, verify_exp=True, verify_iat=True, verify_aud=True,
                           verify_iss=True)
            claims = jwt.decode(token, options=options, audience=project, issuer=issuer, leeway=60)
        else:
            if header.get("alg") != "RS256":
                fail(BAD_TOKEN, 401)
            kid = header.get("kid")
            key = signing_keys().get(kid) or signing_keys(refresh=True).get(kid)
            if key is None:
                fail(BAD_TOKEN, 401)
            claims = jwt.decode(token, key, algorithms=["RS256"], audience=project, issuer=issuer, options=required,
                                leeway=60)
    except jwt.PyJWTError:
        fail(BAD_TOKEN, 401)
    sub = claims.get("sub")
    if not isinstance(sub, str) or not 0 < len(sub) <= 128:
        fail(BAD_TOKEN, 401)
    if not isinstance(claims.get("auth_time", 0), (int, float)) or claims.get("auth_time", 0) > time.time() + 60:
        fail(BAD_TOKEN, 401)
    return claims


def auth_config():
    firebase = firebase_config()
    host = emulator_host()
    emulator = (host if host.startswith("http") else "http://" + host) if host and firebase else None
    return dict(firebase=firebase, emulator=emulator, providers=["google", "email"],
                phone=os.getenv("TT_AUTH_PHONE") == "1", dev=dev_auth())


# Signing in and merging ----------------------------------------------------------------------

def sign_in(c, current, identity, provider, email=None, name=None, username=None):
    """Link `identity` to the current guest, or merge the guest into the account that already has it.
    Returns (user id, merged)."""
    me = profile(c, current)
    guest = me is not None and not me["firebase_uid"]
    found = c.execute("select id from profiles where firebase_uid=?", (identity,)).fetchone()
    if found:
        if found["id"] != current and guest:
            merge(c, current, found["id"])
            return found["id"], True
        return found["id"], False
    target = current if guest else new_guest(c)  # signed in as someone else: a separate, new account
    row = profile(c, target)
    fields = dict(firebase_uid=identity, provider=provider, email=email)
    if username:
        fields["username"] = username
    if name and (provider == "dev" or row["name"] in (None, DEFAULT_NAME)):
        fields["name"] = name
    c.execute(f"update profiles set {', '.join(k + '=?' for k in fields)} where id=?", (*fields.values(), target))
    return target, False


def merge(c, guest, account):
    """Fold a guest's trips, seats, votes, posts, stories, blocks, prefs and dna into an account,
    then retire the guest. Trip rows are locked while they change, and each trip's version moves on,
    so an edit someone started before the merge can't write the old seats back."""
    old, new = secrets_hash(guest), secrets_hash(account)
    for row in c.execute("select t.id, t.body from trips t join access a on a.trip=t.id where a.user_id=?" + c.lock,
                         (guest,)).fetchall():
        t = json.loads(row["body"])
        t["version"] = t.get("version", 1) + 1
        claims = t.get("claims")
        if claims is not None:
            held = new in claims.values()
            for member in [m for m, h in claims.items() if h == old]:
                if held:
                    del claims[member]  # the account already has a seat on this trip
                else:
                    claims[member], held = new, True
        for key, voters in t.get("votes", {}).items():
            t["votes"][key] = list(dict.fromkeys(new if v == old else v for v in voters))
        c.execute("update trips set body=? where id=?", (json.dumps(t), row["id"]))
    c.execute("insert into access(trip, user_id) select trip, ? from access where user_id=? on conflict do nothing",
              (account, guest))
    c.execute("delete from access where user_id=?", (guest,))
    for table, column in (("trips", "owner"), ("posts", "owner"), ("stories", "owner"), ("comments", "owner"),
                          ("media", "owner"), ("activity", "user_id"), ("activity", "actor"),
                          ("invites", "inviter"), ("invites", "invitee")):
        c.execute(f"update {table} set {column}=? where {column}=?", (account, guest))
    for row in c.execute("select id, body from posts where body like ?", ("%" + old + "%",)).fetchall():
        item = json.loads(row["body"])
        requests = item.get("requests", {})
        if old in requests:
            entry = requests.pop(old)
            if new not in requests:
                requests[new] = dict(entry, key=new)
            c.execute("update posts set body=? where id=?", (json.dumps(item), row["id"]))
    c.execute("insert into blocks(user_id, target) select ?, target from blocks where user_id=? and target<>? "
              "on conflict do nothing", (account, guest, account))
    c.execute("insert into blocks(user_id, target) select user_id, ? from blocks where target=? and user_id<>? "
              "on conflict do nothing", (account, guest, account))
    c.execute("insert into likes(post, user_id, created) select post, ?, created from likes where user_id=? "
              "on conflict do nothing", (account, guest))
    for table, column in (("blocks", "user_id"), ("blocks", "target"), ("likes", "user_id"), ("rate", "user_id")):
        c.execute(f"delete from {table} where {column}=?", (guest,))
    c.execute("delete from tribe where a=? or b=?", (guest, guest))
    mine, theirs = saved_prefs(c, account), saved_prefs(c, guest)
    combined = dict(theirs, **{k: v for k, v in mine.items() if v is not None})
    if combined != mine:
        c.execute("insert into prefs(user_id, body) values(?,?) on conflict(user_id) do update set body=excluded.body",
                  (account, json.dumps(combined)))
    c.execute("delete from prefs where user_id=?", (guest,))
    g, a = profile(c, guest), profile(c, account)
    fill = {k: g[k] for k in ("bio", "cover", "languages", "avatar") if g[k] and not a[k]}
    if json.loads(a["dna"] or "{}") == {} and json.loads(g["dna"] or "{}"):
        fill["dna"] = g["dna"]
    if a["name"] in (None, DEFAULT_NAME) and g["name"] not in (None, DEFAULT_NAME):
        fill["name"] = g["name"]
    if fill:
        c.execute(f"update profiles set {', '.join(k + '=?' for k in fill)} where id=?", (*fill.values(), account))
    c.execute("delete from sessions where user_id=?", (guest,))
    c.execute("delete from profiles where id=?", (guest,))


def saved_prefs(c, user):
    row = c.execute("select body from prefs where user_id=?", (user,)).fetchone()
    return json.loads(row[0]) if row else {}


def signed_in(c, r, user, merged):
    rotate(c, r, user)
    return dict(account=account_of(profile(c, user)), merged=merged)


@router.post("/api/auth/firebase")
def firebase_sign_in(p: dict, r: Request):
    claims = verify_id_token(p.get("idToken"))
    method = (claims.get("firebase") or {}).get("sign_in_provider")
    if method == "anonymous":
        fail("Sign in with Google or your email address.")
    email = claims.get("email") if isinstance(claims.get("email"), str) and len(claims["email"]) <= 254 else None
    name = claims.get("name")
    name = name.strip()[:40] if isinstance(name, str) and name.strip() and screen(name) == "ok" else None
    with db() as c:
        user, merged = sign_in(c, r.state.user, claims["sub"], PROVIDERS.get(method, "email"), email, name)
        return signed_in(c, r, user, merged)


@router.post("/api/auth/dev")
def dev_sign_in(p: dict, r: Request):
    if not dev_auth():
        fail("Not Found", 404)
    name = clean(p.get("name"), 40)
    username = normalize_username(p.get("username"))
    email = p.get("email")
    if email is not None and (not isinstance(email, str) or "@" not in email or len(email) > 254):
        fail("Enter an email address such as name@example.com.")
    with db() as c:
        identity = "dev:" + username
        if not c.execute("select 1 from profiles where firebase_uid=?", (identity,)).fetchone():
            problem = username_problem(c, username)
            if problem:
                fail(problem, 409 if problem == TAKEN else 400)
        user, merged = sign_in(c, r.state.user, identity, "dev", email, name, username)
        return signed_in(c, r, user, merged)


@router.post("/api/auth/signout")
def sign_out(r: Request, p: Optional[dict] = Body(None)):
    """This browser goes back to being a guest. With {everywhere: true}, every session of the account
    ends: other phones and browsers are signed out on their next request."""
    with db() as c:
        if not profile(c, r.state.user)["firebase_uid"]:
            fail("You're not signed in.")
        if isinstance(p, dict) and p.get("everywhere") is True:
            c.execute("delete from sessions where user_id=?", (r.state.user,))
        rotate(c, r, new_guest(c))
    return {"ok": True}


# Usernames -----------------------------------------------------------------------------------

TAKEN = "That username is taken."
RESERVED_REASON = "That username is reserved."
RESERVED = {
    "admin", "administrator", "root", "support", "help", "helpdesk", "contact", "team", "staff", "official",
    "moderator", "mod", "mods", "security", "system", "triptribe", "trip.tribe", "trip_tribe", "tribe", "api",
    "www", "app", "media", "static", "me", "you", "self", "settings", "account", "accounts", "login", "logout",
    "signin", "signout", "signup", "register", "auth", "welcome", "onboarding", "profile", "people", "activity",
    "post", "posts", "user", "users", "trip", "trips", "story", "stories", "home", "plan", "map", "community",
    "join", "kit", "guide", "place", "places", "saved", "feed", "about", "terms", "privacy", "legal", "null",
    "undefined", "none", "everyone", "nobody", "anonymous", "guest", "traveller", "traveler", "firebase",
    "google", "vercel",
}


def normalize_username(value):
    if not isinstance(value, str) or not value.strip():
        fail("Choose a username.")
    return value.strip().lstrip("@").lower()


def username_problem(c, name, me=None):
    """Why `name` can't be your username, or None. Names are stored lower-case, so case never matters."""
    if not 3 <= len(name) <= 20:
        return "Use 3 to 20 characters."
    if not re.fullmatch(r"[a-z0-9._]+", name):
        return "Use only letters, numbers, dots and underscores."
    if name[0] == "." or name[-1] == ".":
        return "A username can't start or end with a dot."
    if name in RESERVED or name.strip("._") in RESERVED:
        return RESERVED_REASON
    if screen(re.sub(r"[._]", " ", name)) == "block" or screen(name) == "block":
        return "Choose a different username."
    row = c.execute("select id from profiles where username=?", (name,)).fetchone()
    if row and row["id"] != me:
        return TAKEN
    return None


def suggest(c, name):
    stem = re.sub(r"[^a-z0-9._]", "", name).strip(".")[:14] or "traveller"
    year = time.strftime("%y")
    picks = []
    for option in (f"{stem}.travels", f"{stem}_{year}", f"{stem}.in", f"the.{stem}", f"{stem}{secrets.randbelow(90) + 10}",
                   f"{stem}.{secrets.randbelow(900) + 100}"):
        if len(picks) < 3 and username_problem(c, option) is None:
            picks.append(option)
    return picks


@router.get("/api/username")
def check_username(r: Request, u: str = ""):
    name = u.strip().lstrip("@").lower()
    with db() as c:
        problem = username_problem(c, name, r.state.user)
        out = dict(username=name, available=problem is None)
        if problem:
            out["reason"] = problem
        if problem in (TAKEN, RESERVED_REASON):
            out["suggestions"] = suggest(c, name)
        return out


# Profile fields ------------------------------------------------------------------------------

ACCOUNT_FIELDS = ("username", "bio", "languages", "cover", "privacy")
# Language names are words in any script: no digits, punctuation or markup.
LANGUAGE_JUNK = re.compile(r"[\d<>{}\[\]@#/\\:;\"'`~$%^&*+=|?!,._]")


def profile_changes(c, user, p):
    """Validated column updates for the account fields of POST /api/profile."""
    me = profile(c, user)
    out = {}
    if "username" in p:
        if not me["firebase_uid"]:
            fail("Create an account to choose a username.", 403)
        name = normalize_username(p["username"])
        problem = username_problem(c, name, user)
        if problem:
            fail(problem, 409 if problem == TAKEN else 400)
        out["username"] = name
    if "bio" in p:
        bio = optional_text(p["bio"], 160, "bio")
        check(bio, links=False)
        out["bio"] = bio
    if "languages" in p:
        tags = p["languages"]
        if not isinstance(tags, list) or len(tags) > 8:
            fail("Choose up to 8 languages.")
        for tag in tags:
            if not isinstance(tag, str) or not 2 <= len(tag.strip()) <= 30 or LANGUAGE_JUNK.search(tag):
                fail("Choose languages from the list.")
        check(*tags, links=False)
        out["languages"] = json.dumps(list(dict.fromkeys(t.strip() for t in tags)))
    if "cover" in p:
        if p["cover"] is not None and p["cover"] not in COVER_CITIES:
            fail("Choose a cover photo from the list.")
        out["cover"] = p["cover"]
    if "privacy" in p:
        choice = p["privacy"]
        if not isinstance(choice, dict) or not choice or any(k not in DEFAULT_PRIVACY or v not in LEVELS
                                                            for k, v in choice.items()):
            fail("Choose everyone, your tribe or nobody.")
        out["privacy"] = json.dumps(dict(privacy_of(me), **choice))
    return out


def apply_changes(c, user, changes):
    if not changes:
        return
    try:
        c.execute(f"update profiles set {', '.join(k + '=?' for k in changes)} where id=?", (*changes.values(), user))
    except Exception as e:
        if is_conflict(e):
            fail(TAKEN, 409)
        raise


if __name__ == "__main__":
    main()
