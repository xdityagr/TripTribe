"""Small helpers shared by the API modules."""
import hashlib
import os
import secrets
import threading
import time
from pathlib import Path
from fastapi import HTTPException

ROOT = Path(__file__).resolve().parents[1]
# Vercel's file system is read-only outside /tmp.
DATA = Path(os.getenv("TRIPTRIBE_DATA") or ("/tmp/triptribe" if os.getenv("VERCEL") else ROOT/"data"))


def fail(message, code=400):
    raise HTTPException(code, message)


def clean(value, limit=160):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        fail("Enter valid text within the field limit.")
    return value.strip()


def optional_text(value, limit, label="text"):
    """Text that may be empty: None or a string of at most `limit` characters."""
    if value is None:
        return ""
    if not isinstance(value, str) or len(value.strip()) > limit:
        fail(f"Keep the {label} under {limit} characters.")
    return value.strip()


def number(value, lo, hi):
    if type(value) is not int or not lo <= value <= hi:
        fail(f"Choose a number between {lo} and {hi}.")
    return value


def uid():
    return secrets.token_urlsafe(18)


def secrets_hash(value):
    return hashlib.sha256(value.encode()).hexdigest()[:24]


_clock = threading.Lock()
_last = 0


def now_us():
    """Microseconds since the epoch, strictly increasing within this process, so rows order stably."""
    global _last
    with _clock:
        _last = max(time.time_ns() // 1000, _last + 1)
        return _last


def marks(n):
    """Placeholders for an IN (...) list of n values."""
    return ",".join("?" * n)


# Per-user limits: (actions, seconds). Kept in the database so every server instance shares them.
# "guest" counts new guests per network, not per user: phone networks in India put many people
# behind one address (CGNAT), so it stays generous.
LIMITS = {"post": (10, 3600), "comment": (20, 600), "media": (60, 3600), "tribe": (50, 86400),
          "invite": (50, 86400), "like": (300, 3600), "report": (20, 86400), "guest": (120, 3600)}
TOO_FAST = "You're going a little fast. Please wait a few minutes and try again."


def throttle(c, user, kind, message=TOO_FAST, status=429):
    """Count one `kind` action for `user`, refusing it (with `status`) when they are over the limit."""
    count, window = LIMITS[kind]
    now = now_us()
    c.execute("delete from rate where user_id=? and kind=? and created<?", (user, kind, now - window * 1_000_000))
    if c.execute("select count(*) as n from rate where user_id=? and kind=?", (user, kind)).fetchone()["n"] >= count:
        fail(message, status)
    c.execute("insert into rate(user_id, kind, created) values(?,?,?)", (user, kind, now))


def client_ip(request):
    """The visitor's network address. On Vercel the edge says who called (x-vercel-forwarded-for, else the
    first x-forwarded-for entry); anywhere else those headers could be anyone's, so use the socket."""
    if on_vercel():
        for name in ("x-vercel-forwarded-for", "x-forwarded-for"):
            first = (request.headers.get(name) or "").split(",")[0].strip()
            if first:
                return first[:64]
    return request.client.host if request.client else "unknown"


def on_vercel():
    return bool(os.getenv("VERCEL"))


def production():
    return on_vercel() or os.getenv("TT_ENV") == "production"
