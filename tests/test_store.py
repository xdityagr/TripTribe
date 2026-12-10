"""The data layer: rows, concurrent trip edits, re-running migrations and copying SQLite into Postgres."""
import tempfile
import threading
import unittest
from pathlib import Path
from tt_support import isolate, PG_URL
from fastapi.testclient import TestClient
from backend import app as module, store


class StoreTests(unittest.TestCase):
    def setUp(self):
        isolate(self)

    def test_rows_are_dicts_that_also_index_by_position(self):
        with store.db() as c:
            c.execute("insert into prefs(user_id, body) values(?,?)", ("u1", '{"home": "Pune"}'))
            row = c.execute("select user_id, body from prefs where body like ?", ('%"Pune"%',)).fetchone()
        self.assertEqual((row["user_id"], row[0], row[1], dict(row)), ("u1", "u1", row["body"], dict(user_id="u1", body=row["body"])))

    def test_migrating_again_changes_nothing(self):
        a = TestClient(module.app)
        a.post("/api/trips", json=dict(city="Kochi", date="2026-12-20", members=["Ali"]))
        store.migrate()
        store.migrate()
        self.assertEqual(len(a.get("/api/home").json()["trips"]), 1)

    def test_two_edits_on_the_same_version_cannot_both_win(self):
        a, b = TestClient(module.app), TestClient(module.app)
        tid = a.post("/api/trips", json=dict(city="Kochi", date="2026-12-20", members=["Ali", "Bea"])).json()["id"]
        t = a.get("/api/trips/" + tid).json()
        b.post("/api/join/" + t["invite"])
        results = []

        def note(c, text):
            r = c.post(f"/api/trips/{tid}/action", json=dict(version=t["version"], op="note", text=text))
            results.append(r.status_code)
        for _ in range(3):
            threads = [threading.Thread(target=note, args=(c, c is a and "from a" or "from b")) for c in (a, b)]
            for th in threads:
                th.start()
            for th in threads:
                th.join()
            t = a.get("/api/trips/" + tid).json()
        self.assertEqual(sorted(results), [200, 200, 200, 409, 409, 409])
        self.assertEqual(len(t["notes"]), 3)
        self.assertEqual(t["version"], 4)


@unittest.skipUnless(PG_URL, "needs Postgres (python tests/run_pg.py)")
class CopyTests(unittest.TestCase):
    def test_a_local_database_copies_into_postgres(self):
        isolate(self)  # an empty Postgres
        pg = store.current()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        local = Path(tmp.name) / "trips.sqlite3"
        store.use(local)
        store.migrate()
        a = TestClient(module.app)
        a.post("/api/auth/dev", json=dict(name="Asha", username="asha"))
        a.post("/api/profile", json=dict(home="Pune", bio="Hills"))
        tid = a.post("/api/trips", json=dict(city="Kochi", date="2026-12-20", members=["Ali"])).json()["id"]
        a.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="Ghat", text="Early", date="2026-12-01"))
        before = a.get("/api/home").json()
        store.copy(local, PG_URL)
        store.use(pg)
        after = a.get("/api/home").json()
        self.assertEqual((after["account"], after["home"], [t["id"] for t in after["trips"]]),
                         (before["account"], "Pune", [tid]))
        self.assertEqual(a.get("/api/trips/" + tid).json()["me"], "Ali")
        self.assertEqual([p["title"] for p in a.get("/api/community/Kochi").json()], ["Ghat"])


if __name__ == "__main__":
    unittest.main()
