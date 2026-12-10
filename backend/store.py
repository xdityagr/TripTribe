"""One small data layer for SQLite (local development, tests) and Postgres (DATABASE_URL, e.g. Neon).

SQL is written once: ? placeholders, ON CONFLICT for upserts, no rowid. Rows come back as
dicts that also index by position, so row["body"] and row[0] both work.

Existing SQLite files migrate in place: the reserved-in-Postgres `user` columns are renamed
to user_id, new columns are added, and the rows already there are kept.
"""
import json
import os
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from .util import now_us

SCHEMA_VERSION = 3

# Table -> column definitions. Table constraints (PRIMARY KEY(...)) come last.
TABLES = {
    "meta": ["key TEXT PRIMARY KEY", "value TEXT"],
    "profiles": ["id TEXT PRIMARY KEY", "name TEXT", "dna TEXT", "username TEXT", "email TEXT", "provider TEXT",
                 "firebase_uid TEXT", "avatar TEXT", "cover TEXT", "bio TEXT", "languages TEXT", "privacy TEXT",
                 "legacy INTEGER", "created BIGINT"],
    "sessions": ["token TEXT PRIMARY KEY", "user_id TEXT NOT NULL", "created BIGINT"],
    "trips": ["id TEXT PRIMARY KEY", "owner TEXT", "invite TEXT UNIQUE", "body TEXT", "created BIGINT"],
    "access": ["trip TEXT", "user_id TEXT", "PRIMARY KEY(trip, user_id)"],
    "posts": ["id TEXT PRIMARY KEY", "owner TEXT", "body TEXT", "city TEXT", "visibility TEXT", "created BIGINT"],
    "stories": ["id TEXT PRIMARY KEY", "trip TEXT UNIQUE", "body TEXT", "owner TEXT", "city TEXT", "created BIGINT"],
    "blocks": ["user_id TEXT", "target TEXT", "PRIMARY KEY(user_id, target)"],
    "prefs": ["user_id TEXT PRIMARY KEY", "body TEXT"],
    "likes": ["post TEXT", "user_id TEXT", "created BIGINT", "PRIMARY KEY(post, user_id)"],
    "comments": ["id TEXT PRIMARY KEY", "post TEXT", "owner TEXT", "body TEXT", "review TEXT", "created BIGINT"],
    "media": ["id TEXT PRIMARY KEY", "owner TEXT", "url TEXT", "thumb TEXT", "w INTEGER", "h INTEGER", "post TEXT",
              "created BIGINT"],
    "tribe": ["a TEXT", "b TEXT", "status TEXT", "created BIGINT", "PRIMARY KEY(a, b)"],
    "invites": ["id TEXT PRIMARY KEY", "trip TEXT", "inviter TEXT", "invitee TEXT", "status TEXT", "created BIGINT"],
    "activity": ["id TEXT PRIMARY KEY", "user_id TEXT", "kind TEXT", "actor TEXT", "ref TEXT", "seen INTEGER",
                 "created BIGINT"],
    "rate": ["user_id TEXT", "kind TEXT", "created BIGINT"],
}
INDEXES = [
    "CREATE UNIQUE INDEX IF NOT EXISTS profiles_username ON profiles(username)",
    "CREATE UNIQUE INDEX IF NOT EXISTS profiles_firebase ON profiles(firebase_uid)",
    "CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)",
    "CREATE INDEX IF NOT EXISTS access_user ON access(user_id)",
    "CREATE INDEX IF NOT EXISTS posts_city ON posts(city, created)",
    "CREATE INDEX IF NOT EXISTS posts_owner ON posts(owner, created)",
    "CREATE INDEX IF NOT EXISTS stories_owner ON stories(owner)",
    "CREATE INDEX IF NOT EXISTS stories_city ON stories(city, created)",
    "CREATE INDEX IF NOT EXISTS likes_user ON likes(user_id)",
    "CREATE INDEX IF NOT EXISTS comments_post ON comments(post, created)",
    "CREATE INDEX IF NOT EXISTS media_owner ON media(owner, created)",
    "CREATE INDEX IF NOT EXISTS tribe_b ON tribe(b)",
    "CREATE INDEX IF NOT EXISTS invites_trip ON invites(trip)",
    "CREATE INDEX IF NOT EXISTS invites_invitee ON invites(invitee)",
    "CREATE INDEX IF NOT EXISTS activity_user ON activity(user_id, created)",
    "CREATE INDEX IF NOT EXISTS rate_user ON rate(user_id, kind, created)",
]

# Schema 2, the safety fixes: who reported which post (three accounts send it for review), who sees
# a shared story (link, tribe or city; stories from before stay link-only), and when a session was
# last used (account sessions end after 180 days without use; idle empty guests are pruned).
TABLES["reports"] = ["post TEXT", "user_id TEXT", "created BIGINT", "PRIMARY KEY(post, user_id)"]
TABLES["sessions"].append("seen BIGINT")
TABLES["stories"].append("visibility TEXT")
INDEXES.append("CREATE INDEX IF NOT EXISTS reports_user ON reports(user_id)")


def backfill_safety(c):
    c.execute("update stories set visibility=? where visibility is null", ("link",))


# Schema 3, places from Google (backend/places.py): calls made each UTC day per bucket, against the daily
# caps, and which Google place each catalogue place is. Google's terms allow keeping the place ID only.
TABLES["places_usage"] = ["day TEXT", "bucket TEXT", "n INTEGER", "PRIMARY KEY(day, bucket)"]
TABLES["place_links"] = ["key TEXT PRIMARY KEY", "google_id TEXT", "checked_at BIGINT"]

# Columns the first release named `user`, a reserved word in Postgres.
RENAMED = ("access", "blocks", "prefs")


class Row(dict):
    """A result row: a dict by column name that also indexes by position."""
    def __getitem__(self, key):
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)


def _sqlite_row(cursor, values):
    return Row(zip([d[0] for d in cursor.description], values))


def _pg_row(cursor):
    names = [c.name for c in cursor.description or ()]
    return lambda values: Row(zip(names, values))


class Conn:
    """One transaction. execute() takes ?-style SQL on both databases."""
    def __init__(self, con, pg):
        self.con = con
        self.pg = pg

    def execute(self, sql, params=()):
        if not self.pg:
            return self.con.execute(sql, tuple(params))
        cur = self.con.cursor(row_factory=_pg_row)
        if params:
            cur.execute(sql.replace("%", "%%").replace("?", "%s"), tuple(params))
        else:
            cur.execute(sql)
        return cur

    @property
    def lock(self):
        """Append to a SELECT that reads a row it will rewrite (SQLite already holds the write lock)."""
        return " FOR UPDATE" if self.pg else ""


class Store:
    def __init__(self, target):
        self.target = str(target)
        self.pg = self.target.startswith(("postgres://", "postgresql://"))
        self._local = threading.local()

    @contextmanager
    def connect(self):
        if not self.pg:
            con = sqlite3.connect(self.target, timeout=6)
            con.row_factory = _sqlite_row
            try:
                con.execute("BEGIN IMMEDIATE")
                yield Conn(con, False)
                con.commit()
            finally:
                con.close()
            return
        con = self._pg()
        try:
            yield Conn(con, True)
            con.commit()
        except BaseException:
            try:
                con.rollback()
            except Exception:
                self.drop()
            raise

    def _pg(self):
        """A connection per thread, reused across requests and checked after a quiet spell."""
        import psycopg
        held = getattr(self._local, "held", None)
        if held is not None and not held.con.closed:
            if time.monotonic() - held.used < 30:
                held.used = time.monotonic()
                return held.con
            try:
                held.con.execute("select 1")
                held.con.commit()
                held.used = time.monotonic()
                return held.con
            except psycopg.Error:
                held.con.close()
        # prepare_threshold=None: no server-side prepared statements, so pooled (PgBouncer) URLs work.
        self._local.held = _Held(psycopg.connect(self.target, prepare_threshold=None, connect_timeout=10))
        return self._local.held.con

    def drop(self):
        """Forget this thread's connection (after an error left it unusable)."""
        held = getattr(self._local, "held", None)
        self._local.held = None
        if held is not None:
            held.close()


class _Held:
    """A thread's connection, closed when the thread ends."""
    def __init__(self, con):
        self.con, self.used = con, time.monotonic()

    def close(self):
        try:
            self.con.close()
        except Exception:
            pass

    __del__ = close


_store = None


def use(target):
    """Point the app at a database: a SQLite path or a postgres:// URL (or an existing Store)."""
    global _store
    _store = target if isinstance(target, Store) else Store(target)
    return _store


def current():
    return _store


def configured(data_dir):
    """Where the app keeps its data: DATABASE_URL, or a SQLite file in data_dir.
    Vercel's disk is per instance and short-lived, so there a database URL is required."""
    url = os.getenv("DATABASE_URL", "").strip()
    if url:
        return url
    if os.getenv("VERCEL"):
        raise RuntimeError("Set DATABASE_URL to a Postgres connection string (pooled). "
                           "Vercel's disk does not keep data between requests.")
    Path(data_dir).mkdir(parents=True, exist_ok=True)
    return Path(data_dir) / "trips.sqlite3"


def db():
    return _store.connect()


def is_conflict(exc):
    """True when a write broke a UNIQUE or PRIMARY KEY constraint."""
    if isinstance(exc, sqlite3.IntegrityError):
        return True
    try:
        import psycopg
        return isinstance(exc, psycopg.errors.UniqueViolation)
    except ImportError:
        return False


def columns(c, table):
    if c.pg:
        rows = c.execute("select column_name as name from information_schema.columns "
                         "where table_schema=current_schema() and table_name=?", (table,))
    else:
        rows = c.execute(f"pragma table_info({table})")
    return [r["name"] for r in rows]


def migrate(store=None):
    """Create or upgrade the schema in place. Safe to run on every start."""
    store = store or _store
    with store.connect() as c:
        if c.pg:
            c.execute("select pg_advisory_xact_lock(?)", (72026,))  # one migrator at a time
        c.execute("CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT)")
        row = c.execute("select value from meta where key=?", ("schema",)).fetchone()
        if row and int(row["value"]) >= SCHEMA_VERSION:
            return
        for table in RENAMED:
            if "user" in columns(c, table):
                c.execute(f'ALTER TABLE {table} RENAME COLUMN "user" TO user_id')
        for table, defs in TABLES.items():
            have = columns(c, table)
            if not have:
                c.execute(f"CREATE TABLE IF NOT EXISTS {table}({', '.join(defs)})")
                continue
            for d in defs:
                name, kind = d.split()[:2]
                if name != "PRIMARY" and name not in have:
                    c.execute(f"ALTER TABLE {table} ADD COLUMN {name} {kind}")
        for sql in INDEXES:
            c.execute(sql)
        backfill(c)
        c.execute("insert into meta values(?,?) on conflict(key) do update set value=excluded.value",
                  ("schema", str(SCHEMA_VERSION)))


def backfill(c):
    """Fill the columns added since the first release, keeping the original order of rows."""
    order = "id" if c.pg else "rowid"
    base = now_us()
    c.execute("update profiles set legacy=1 where created is null")  # their cookie is their id: adopt it once
    for table in ("profiles", "trips", "posts", "stories"):
        rows = c.execute(f"select id from {table} where created is null order by {order}").fetchall()
        for i, row in enumerate(rows):
            c.execute(f"update {table} set created=? where id=?", (base - (len(rows) - i) * 1000, row["id"]))
    for row in c.execute("select id, body from posts where city is null").fetchall():
        c.execute("update posts set city=?, visibility=? where id=?",
                  (json.loads(row["body"]).get("city"), "city", row["id"]))
    for row in c.execute("select s.id, s.body, t.owner from stories s left join trips t on t.id=s.trip "
                         "where s.city is null").fetchall():
        c.execute("update stories set owner=?, city=? where id=?",
                  (row["owner"], json.loads(row["body"]).get("city"), row["id"]))
    backfill_safety(c)


def wipe(store=None):
    """Empty every table (tests)."""
    store = store or _store
    with store.connect() as c:
        names = [t for t in TABLES if t != "meta"]
        if c.pg:
            c.execute("TRUNCATE " + ", ".join(names))
        else:
            for t in names:
                c.execute(f"delete from {t}")


def copy(source, target):
    """Copy every row from one database into another, migrated, empty one (e.g. local SQLite to Neon)."""
    source, target = Store(source), Store(target)
    migrate(source)
    migrate(target)
    with source.connect() as a, target.connect() as b:
        for table in TABLES:
            if table == "meta":
                continue
            rows = a.execute(f"select * from {table}").fetchall()
            for row in rows:
                b.execute(f"insert into {table}({', '.join(row)}) values({', '.join('?' * len(row))}) "
                          "on conflict do nothing", list(row.values()))
            print(f"{table}: {len(rows)}")


# ---- Map lookup cache (backend/geo.py) ------------------------------------------------------
# Answers from the free map service (Photon search and "what's around"), shared by every
# server instance so a question goes upstream at most once a day (search) or a week (nearby).
# The table is created on first use rather than by migrate(), so it needs no schema version, and
# it is disposable: copy() and wipe() leave it alone.
_GEO_TABLE = "CREATE TABLE IF NOT EXISTS geo_cache(key TEXT PRIMARY KEY, body TEXT, expires BIGINT)"
_GEO_INDEX = "CREATE INDEX IF NOT EXISTS geo_cache_expires ON geo_cache(expires)"
_geo_ready = set()


def _geo_connect():
    """A transaction on the current database, with the cache table made the first time."""
    target = _store.target
    if target not in _geo_ready:
        try:
            with _store.connect() as c:
                c.execute(_GEO_TABLE)
                c.execute(_GEO_INDEX)
        except Exception:
            # Another instance created it at the same moment; it is there now, or this raises.
            with _store.connect() as c:
                c.execute("select 1 from geo_cache limit 1")
        _geo_ready.add(target)
    return _store.connect()


def geo_get(key, now=None):
    """The cached answer for key, or None when there is none or it has expired."""
    now = int(time.time()) if now is None else now
    with _geo_connect() as c:
        row = c.execute("select body from geo_cache where key=? and expires>?", (key, now)).fetchone()
    return json.loads(row["body"]) if row else None


def geo_put(key, value, ttl, now=None):
    """Keep value under key for ttl seconds, clearing answers that have expired."""
    now = int(time.time()) if now is None else now
    with _geo_connect() as c:
        c.execute("delete from geo_cache where expires<=?", (now,))
        c.execute("insert into geo_cache(key, body, expires) values(?,?,?) on conflict(key) do update "
                  "set body=excluded.body, expires=excluded.expires", (key, json.dumps(value), now + int(ttl)))


if __name__ == "__main__":
    import sys
    if len(sys.argv) != 4 or sys.argv[1] != "copy":
        sys.exit("usage: python -m backend.store copy <sqlite path or url> <postgres url>")
    copy(sys.argv[2], sys.argv[3])
