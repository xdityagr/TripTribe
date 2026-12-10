"""Test isolation: every test gets an empty database and media folder of its own.

Import this before backend.app. By default each test uses a fresh SQLite file. To run the
suite on Postgres, set TT_TEST_DATABASE_URL, or TT_TEST_PGSERVER=1 to start a throwaway
server with the pgserver package (python tests/run_pg.py does that).
"""
import atexit
import os
import shutil
import tempfile
import unittest
from pathlib import Path

# Never let tests touch a real database or the owner's data folder.
_HOME = tempfile.mkdtemp(prefix="tt-tests-")
atexit.register(shutil.rmtree, _HOME, True)
os.environ["TRIPTRIBE_DATA"] = _HOME
for _name in ("DATABASE_URL", "BLOB_READ_WRITE_TOKEN", "FIREBASE_AUTH_EMULATOR_HOST", "FIREBASE_PROJECT_ID",
              "FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_APP_ID", "TT_AUTH_PHONE", "VERCEL", "TT_ENV"):
    os.environ.pop(_name, None)
os.environ["TT_DEV_AUTH"] = "1"


def _postgres_url():
    url = os.getenv("TT_TEST_DATABASE_URL")
    if url or os.getenv("TT_TEST_PGSERVER") != "1":
        return url
    import pgserver
    server = pgserver.get_server(Path(_HOME) / "pg", cleanup_mode="stop")
    return server.get_uri()


PG_URL = _postgres_url()

from backend import store, media  # noqa: E402  (after the environment is set)

_pg_store = None


def isolate(case):
    """Point the app at an empty database and media folder for this test."""
    global _pg_store
    tmp = tempfile.TemporaryDirectory()
    case.addCleanup(tmp.cleanup)
    before_store, before_media = store.current(), media.ROOT
    if PG_URL:
        if _pg_store is None:
            _pg_store = store.Store(PG_URL)
            with _pg_store.connect() as c:
                c.execute("DROP SCHEMA public CASCADE")
                c.execute("CREATE SCHEMA public")
            store.migrate(_pg_store)
        store.use(_pg_store)
        store.wipe()
    else:
        store.use(Path(tmp.name) / "trips.sqlite3")
        store.migrate()
    media.ROOT = Path(tmp.name) / "media"
    case.addCleanup(setattr, media, "ROOT", before_media)
    case.addCleanup(store.use, before_store)


class Isolated(unittest.TestCase):
    def setUp(self):
        isolate(self)
