"""API additions for the design overhaul. Each test uses an isolated SQLite database."""
import json
import unittest
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from backend import app as module
from backend.catalog import CITIES, CITY_INFO, HOLIDAYS, HOME_CITIES, LONG_WEEKENDS


class ApiCase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        original = module.DATA
        # Copy schema only, so tests never read or change travellers' trips.
        with module.db() as c:
            schema = c.execute("select sql from sqlite_master where type='table'").fetchall()
        module.DATA = Path(self.tmp.name)
        self.addCleanup(setattr, module, "DATA", original)
        with module.db() as c:
            for row in schema:
                c.execute(row[0])
        self.a = TestClient(module.app)
        self.b = TestClient(module.app)

    def trip(self, city="Kochi", client=None, **extra):
        body = dict(city=city, date="2026-12-09", members=["Ali", "Bea", "Chen"], interests=["Food", "Craft"])
        body.update(extra)
        r = (client or self.a).post("/api/trips", json=body)
        self.assertEqual(r.status_code, 200, r.text)
        return (client or self.a).get("/api/trips/" + r.json()["id"]).json()

    def act(self, t, op, client=None, **fields):
        return (client or self.a).post("/api/trips/" + t["id"] + "/action", json=dict(version=t["version"], op=op, **fields))

    def ok(self, t, op, client=None, **fields):
        r = self.act(t, op, client, **fields)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def refused(self, t, op, client=None, status=400, **fields):
        r = self.act(t, op, client, **fields)
        self.assertEqual(r.status_code, status, r.text)
        return r.json()["detail"]

    def join(self, t, client=None):
        client = client or self.b
        self.assertEqual(client.post("/api/join/" + t["invite"]).status_code, 200)
        return client.get("/api/trips/" + t["id"]).json()


STYLE = dict(name="Slow wanderer", pace="Relaxed", interests=["Food", "Heritage"])


class ProfileTests(ApiCase):
    def home(self, client=None):
        return (client or self.a).get("/api/home").json()

    def test_a_new_profile_has_no_home_or_style(self):
        h = self.home()
        self.assertIsNone(h["home"])
        self.assertIsNone(h["style"])
        self.assertEqual(h["name"], "Traveller")

    def test_name_home_and_style_can_be_set_separately(self):
        self.assertEqual(self.a.post("/api/profile", json=dict(home="Bengaluru")).status_code, 200)
        self.assertEqual(self.a.post("/api/profile", json=dict(style=dict(STYLE, interests=["Food", "Food"]))).status_code, 200)
        self.assertEqual(self.a.post("/api/profile", json=dict(name="Aanya")).status_code, 200)
        h = self.home()
        self.assertEqual((h["name"], h["home"]), ("Aanya", "Bengaluru"))
        self.assertEqual(h["style"], dict(STYLE, interests=["Food"]))
        self.assertIsNone(self.home(self.b)["home"])

    def test_name_home_and_style_can_be_set_together_and_cleared(self):
        r = self.a.post("/api/profile", json=dict(name="Aanya", home="Udaipur", style=STYLE))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((self.home()["home"], self.home()["style"]), ("Udaipur", STYLE))
        self.a.post("/api/profile", json=dict(home=None))
        self.assertIsNone(self.home()["home"])
        self.assertEqual(self.home()["style"], STYLE)

    def test_invalid_fields_are_refused_and_nothing_changes(self):
        self.a.post("/api/profile", json=dict(name="Aanya", home="Kochi", style=STYLE))
        for body in ({}, dict(name=""), dict(name="x"*41), dict(home="Atlantis"), dict(home=7),
                     dict(style="Relaxed"), dict(style=dict(STYLE, pace="Slow")),
                     dict(style=dict(STYLE, interests=["Beaches"])), dict(style=dict(STYLE, interests="Food")),
                     dict(style=dict(STYLE, name="x"*41)), dict(style=dict(pace="Relaxed", interests=[])),
                     dict(name="Bea", home="Atlantis")):
            self.assertEqual(self.a.post("/api/profile", json=body).status_code, 400, body)
        h = self.home()
        self.assertEqual((h["name"], h["home"], h["style"]), ("Aanya", "Kochi", STYLE))

    def test_learning_from_a_trip_keeps_home_and_style(self):
        self.a.post("/api/profile", json=dict(home="Pune", style=STYLE))
        t = self.trip()
        self.ok(t, "learn", feedback="Too rushed")
        h = self.home()
        self.assertEqual(h["dna"]["pace"], "Relaxed")
        self.assertEqual((h["home"], h["style"]), ("Pune", STYLE))

    def test_home_carries_the_editorial_data(self):
        h = self.home()
        self.assertEqual(h["home_cities"], HOME_CITIES)
        self.assertEqual(h["holidays"], HOLIDAYS)
        self.assertEqual(h["long_weekends"], LONG_WEEKENDS)
        self.assertEqual(h["city_info"], CITY_INFO)
        self.assertEqual(set(h["city_info"]), set(CITIES))


if __name__ == "__main__":
    unittest.main()
