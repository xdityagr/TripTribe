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
        for body in ({}, dict(name=""), dict(name="x"*41), dict(home="Atlantis"), dict(home=7), dict(home=["Kochi"]),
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


def tiny_photo():
    import base64
    import io
    from PIL import Image
    out = io.BytesIO()
    Image.new("RGB", (4, 4), "red").save(out, "PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


class TripViewTests(ApiCase):
    def test_the_creator_claims_the_first_seat(self):
        t = self.trip()
        self.assertEqual((t["me"], t["claims"], t["upi"]), ("Ali", {"Ali": True}, {}))
        joined = self.join(t)
        self.assertEqual((joined["me"], joined["claims"]), (None, {"Ali": True}))

    def test_claim_hashes_are_never_exposed(self):
        t = self.trip()
        with module.db() as c:
            stored = json.loads(c.execute("select body from trips where id=?", (t["id"],)).fetchone()[0])
        hashed = stored["claims"]["Ali"]
        self.assertEqual(len(hashed), 24)
        for client in (self.a, self.b):
            if client is self.b:
                self.join(t)
            self.assertNotIn(hashed, client.get("/api/trips/" + t["id"]).text)
            self.assertNotIn(hashed, client.get("/api/home").text)

    def test_every_leg_names_its_mode(self):
        t = self.trip("Udaipur")
        legs = [s["leg"] for day in t["days"] for s in day]
        self.assertTrue(legs)
        for l in legs:
            self.assertIn(l["mode"], ("Walk", "Auto"))
        self.assertEqual(set(t["transport"][0]), {"Walk", "Auto", "Taxi", "Private car", "Bus / metro"})

    def test_trip_summaries_on_home(self):
        t = self.trip(budget=12000)
        t = self.ok(t, "expense", paise=60050, payer="Ali", participants=["Ali", "Bea"], name="Lunch")
        t = self.ok(t, "settle", **{"from": "Bea", "to": "Ali", "paise": 30025})
        t = self.ok(t, "note", text="Ferry at noon")
        t = self.ok(t, "photo", src=tiny_photo())
        summary = self.a.get("/api/home").json()["trips"][0]
        self.assertEqual(summary, dict(id=t["id"], title="Kochi journal", city="Kochi", date="2026-12-09", duration=2,
                                       members=["Ali", "Bea", "Chen"], budget=12000, spent=600.5,
                                       stops=sum(len(d) for d in t["days"]), planned_days=2, photos=1, notes=1,
                                       story=None, owner=True, me="Ali"))
        t = self.ok(t, "share")
        self.assertEqual(self.a.get("/api/home").json()["trips"][0]["story"], t["story"])
        self.join(t)
        theirs = self.b.get("/api/home").json()["trips"][0]
        self.assertEqual((theirs["owner"], theirs["me"], theirs["story"]), (False, None, t["story"]))

    def test_settlements_are_not_spending(self):
        t = self.trip()
        t = self.ok(t, "expense", paise=900, payer="Ali", participants=["Ali", "Bea", "Chen"], name="Chai")
        self.assertEqual(t["spent"], 9)
        t = self.ok(t, "settle", **{"from": "Bea", "to": "Ali", "paise": 300})
        self.assertEqual(t["spent"], 9)
        self.assertEqual(t["balances"], {"Ali": 300, "Bea": 0, "Chen": -300})


class SeatTests(ApiCase):
    def test_claiming_a_seat_releases_the_previous_one(self):
        t = self.trip()
        theirs = self.join(t)
        theirs = self.ok(theirs, "claim", self.b, member="Bea")
        self.assertEqual((theirs["me"], theirs["claims"], theirs["version"]), ("Bea", {"Ali": True, "Bea": True}, t["version"]+1))
        self.assertIn("already claimed", self.refused(theirs, "claim", self.b, member="Ali"))
        theirs = self.ok(theirs, "claim", self.b, member="Chen")
        self.assertEqual((theirs["me"], theirs["claims"]), ("Chen", {"Ali": True, "Chen": True}))
        mine = self.ok(theirs, "claim", member="Bea")
        self.assertEqual((mine["me"], mine["claims"]), ("Bea", {"Bea": True, "Chen": True}))
        self.assertEqual(self.b.get("/api/trips/" + t["id"]).json()["me"], "Chen")
        self.assertIn("member", self.refused(mine, "claim", member="Dev"))

    def test_upi_ids_are_set_by_the_traveller_or_the_organiser(self):
        t = self.trip()
        theirs = self.ok(self.join(t), "claim", self.b, member="Bea")
        theirs = self.ok(theirs, "upi", self.b, member="Bea", upi=" bea.k-1@okicici ")
        self.assertEqual(theirs["upi"], {"Bea": "bea.k-1@okicici"})
        self.refused(theirs, "upi", self.b, status=403, member="Ali", upi="ali@ybl")
        self.refused(theirs, "upi", self.b, status=403, member="Chen", upi="chen@ybl")
        mine = self.ok(theirs, "upi", member="Chen", upi="chen@ybl")
        mine = self.ok(mine, "upi", member="Bea", upi="bea@paytm")
        self.assertEqual(mine["upi"], {"Bea": "bea@paytm", "Chen": "chen@ybl"})
        for bad in ("bea", "b@okicici", "bea@1bank", "bea@b", "bea@ok icici", "bé@okicici", "x"*257 + "@bank", None, 7):
            self.assertIn("UPI", self.refused(mine, "upi", member="Bea", upi=bad), bad)
        mine = self.ok(mine, "upi", member="Chen", upi="")
        self.assertEqual(mine["upi"], {"Bea": "bea@paytm"})

    def test_rename_rewrites_every_reference(self):
        t = self.trip()
        theirs = self.ok(self.join(t), "claim", self.b, member="Bea")
        theirs = self.ok(theirs, "upi", self.b, member="Bea", upi="bea@okaxis")
        theirs = self.ok(theirs, "expense", self.b, paise=900, payer="Bea", participants=["Ali", "Bea", "Chen"], name="Chai")
        theirs = self.ok(theirs, "settle", self.b, **{"from": "Ali", "to": "Bea", "paise": 300})
        theirs = self.ok(theirs, "preference", self.b, member="Bea", interest="Nature")
        balances = theirs["balances"]
        theirs = self.ok(theirs, "rename", self.b, member="Bea", name=" Beatrice ")
        self.assertEqual(theirs["members"], ["Ali", "Beatrice", "Chen"])
        self.assertEqual([e["payer"] for e in theirs["expenses"]], ["Beatrice", "Ali"])
        self.assertEqual(theirs["expenses"][0]["shares"], {"Ali": 300, "Beatrice": 300, "Chen": 300})
        self.assertEqual(theirs["expenses"][1]["shares"], {"Beatrice": 300})
        self.assertEqual(theirs["preferences"], {"Beatrice": ["Nature"]})
        self.assertEqual((theirs["me"], theirs["claims"], theirs["upi"]),
                         ("Beatrice", {"Ali": True, "Beatrice": True}, {"Beatrice": "bea@okaxis"}))
        self.assertEqual(theirs["balances"], {("Beatrice" if k == "Bea" else k): v for k, v in balances.items()})
        self.assertIn("distinct", self.refused(theirs, "rename", self.b, member="Beatrice", name="Ali"))
        self.refused(theirs, "rename", self.b, status=403, member="Chen", name="Chen Li")
        mine = self.ok(theirs, "rename", member="Chen", name="Chen Li")
        self.assertEqual(mine["members"], ["Ali", "Beatrice", "Chen Li"])
        self.assertEqual(self.refused(mine, "rename", member="Ali", name="")[:5], "Enter")


class MoneyAndBookingTests(ApiCase):
    def test_settle_checks_who_and_how_much(self):
        t = self.trip()
        for fields in ({"from": "Ali", "to": "Ali", "paise": 100}, {"from": "Dev", "to": "Ali", "paise": 100},
                       {"from": "Ali", "to": "Bea", "paise": 0}, {"from": "Ali", "to": "Bea", "paise": "100"}):
            self.refused(t, "settle", **fields)
        t = self.ok(t, "settle", day=1, **{"from": "Ali", "to": "Bea", "paise": 2500})
        e = t["expenses"][0]
        self.assertEqual({k: e[k] for k in ("name", "paise", "payer", "shares", "day", "category")},
                         dict(name="Settlement", paise=2500, payer="Ali", shares={"Bea": 2500}, day=1, category="Settlement"))
        self.assertEqual(t["spent"], 0)

    def test_bookings_can_name_a_place_in_the_trip_city(self):
        t = self.trip()
        t = self.ok(t, "booking", text="Palace tickets", place="kochi-2")
        t = self.ok(t, "booking", day=1, text="Ferry")
        self.assertEqual(t["bookings"], [dict(text="Palace tickets", day=0, place="kochi-2"),
                                         dict(text="Ferry", day=1, place=None)])
        for place in ("jaipur-1", "kochi-99", 7, ["kochi-2"]):
            self.assertIn("destination", self.refused(t, "booking", text="Tickets", place=place))


class PlanEditTests(ApiCase):
    def ids(self, t, day=0):
        return [s["id"] for s in t["days"][day]]

    def test_move_a_stop_to_any_position_with_one_undo(self):
        from backend.engine import schedule
        t = self.trip("Jaipur", pace="Packed")
        before = t["days"][0]
        order = self.ids(t)
        self.assertGreaterEqual(len(order), 3)
        moved = self.ok(t, "move", place=order[-1], to=0)
        self.assertEqual(self.ids(moved), [order[-1]] + order[:-1])
        self.assertEqual(moved["days"][0], schedule(t, [order[-1]] + order[:-1]))
        self.assertEqual(moved["version"], t["version"] + 1)
        t = self.ok(moved, "undo")
        self.assertEqual(t["days"][0], before)
        for fields in (dict(place=order[0], to=len(order)), dict(place=order[0], to=-1), dict(place="jaipur-99", to=0),
                       dict(place=order[0])):
            self.refused(t, "move", **fields)

    def test_move_keeps_pinned_times_and_visited_stops(self):
        t = self.trip("Jaipur", pace="Packed")
        order = self.ids(t)
        pinned = self.ok(t, "pin", place=order[0])
        self.assertIn("pinned time", self.refused(pinned, "move", place=order[-1], to=0))
        t = self.ok(pinned, "pin", place=order[0])
        t = self.ok(t, "visit", place=order[0])
        self.assertIn("visited or skipped", self.refused(t, "move", place=order[-1], to=0))
        moved = self.ok(t, "move", place=order[-1], to=1)
        self.assertEqual(self.ids(moved), [order[0], order[-1]] + order[1:-1])
        self.assertEqual(moved["days"][0][0], t["days"][0][0])

    def test_add_at_an_exact_position_or_say_why_not(self):
        from backend.engine import replan
        t = self.trip("Jaipur")
        day = t["days"][0]
        used = {s["id"] for d in t["days"] for s in d}
        fitted = refused = 0
        for key in [k for k in module.PLACES if k.startswith("jaipur-") and k not in used]:
            for at in range(len(day) + 1):
                ids = self.ids(t)
                ids.insert(at, key)
                try:
                    expected = replan(t, day, ids)
                except ValueError:
                    expected = None
                r = self.act(t, "add", place=key, at=at)
                if expected is None:
                    self.assertEqual(r.status_code, 400, r.text)
                    self.assertIn("does not fit there", r.json()["detail"])
                    refused += 1
                else:
                    self.assertEqual(r.status_code, 200, r.text)
                    self.assertEqual(r.json()["days"][0], expected)
                    self.assertEqual(self.ids(r.json())[at], key)
                    fitted += 1
                    t = self.ok(r.json(), "undo")
                    self.assertEqual(t["days"][0], day)
        self.assertTrue(fitted and refused, (fitted, refused))
        self.refused(t, "add", place=key, at=len(day) + 1)
        self.refused(t, "add", place=key, at="1")

    def test_add_at_respects_visited_stops(self):
        t = self.trip("Jaipur")
        t = self.ok(t, "visit", place=self.ids(t)[0])
        spare = next(k for k in module.PLACES if k.startswith("jaipur-") and k not in self.ids(t))
        self.assertIn("visited or skipped", self.refused(t, "add", place=spare, at=0))


class BaseTests(ApiCase):
    def test_moving_the_base_reschedules_days_not_yet_started(self):
        from backend.engine import schedule
        t = self.trip("Jaipur")
        t = self.ok(t, "visit", day=1, place=t["days"][1][0]["id"])
        before = t
        t = self.ok(t, "base", origin_id="jaipur-4", start=480, end=1200)
        self.assertEqual((t["origin_id"], t["start"], t["end"]), ("jaipur-4", 480, 1200))
        self.assertEqual(t["days"][0], schedule(t, [s["id"] for s in before["days"][0]]))
        self.assertNotEqual(t["days"][0], before["days"][0])
        self.assertEqual(t["days"][1], before["days"][1])
        undone = self.ok(t, "undo")
        self.assertEqual({k: undone[k] for k in ("origin_id", "start", "end", "days")},
                         {k: before[k] for k in ("origin_id", "start", "end", "days")})
        centre = self.ok(undone, "base", origin_id=None)
        self.assertEqual((centre["origin_id"], centre["start"], centre["end"]), (None, 540, 1080))

    def test_a_base_that_no_longer_fits_is_refused_and_nothing_changes(self):
        t = self.trip("Jaipur")
        self.assertIn("Day 1 no longer fits", self.refused(t, "base", origin_id=None, start=900, end=960))
        for fields in (dict(origin_id="kochi-1"), dict(origin_id="jaipur-99"), dict(origin_id=["jaipur-1"]), dict(start=480),
                       dict(origin_id=None, start=300), dict(origin_id=None, start=600, end=620)):
            self.refused(t, "base", **fields)
        self.assertEqual(self.a.get("/api/trips/" + t["id"]).json()["version"], t["version"])

    def test_a_base_change_keeps_pinned_times(self):
        t = self.trip("Jaipur")
        t = self.ok(t, "pin", place=t["days"][0][-1]["id"])
        self.assertIn("Day 1 has a pinned time", self.refused(t, "base", origin_id=None, start=600))


class WeatherTests(ApiCase):
    DAILY = dict(time=["2026-12-10"], temperature_2m_max=[27.1], precipitation_probability_max=[10])

    def weather(self, city, reply):
        from unittest import mock
        urls = []

        def fake(url):
            urls.append(url)
            if isinstance(reply, Exception):
                raise reply
            return reply
        with mock.patch.object(module, "fetch_json", fake):
            r = self.a.get("/api/weather/" + city)
        return r, urls

    def test_current_conditions_come_with_the_forecast(self):
        now = dict(time="2026-12-10T18:00", interval=900, temperature_2m=23.6, weather_code=2, is_day=0)
        r, urls = self.weather("Udaipur", dict(daily=self.DAILY, current=now))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), dict(daily=self.DAILY, source="Open-Meteo",
                                        current=dict(temp=24, code=2, condition="Partly cloudy", is_day=False)))
        self.assertIn("latitude=24.575&longitude=73.681", urls[0])
        self.assertIn("current=temperature_2m,weather_code,is_day", urls[0])

    def test_codes_map_to_short_conditions(self):
        for code, condition in ((0, "Clear"), (3, "Cloudy"), (45, "Fog"), (61, "Light rain"), (63, "Rain"),
                                (81, "Showers"), (95, "Thunderstorm"), (42, "Changeable")):
            now = dict(temperature_2m=30, weather_code=code, is_day=1)
            current = self.weather("Kochi", dict(daily=self.DAILY, current=now))[0].json()["current"]
            self.assertEqual((current["condition"], current["is_day"]), (condition, True))

    def test_offline_or_odd_replies_leave_current_empty(self):
        from urllib.error import URLError
        for reply in (URLError("offline"), TimeoutError(), ValueError("bad json"), [], {}):
            r = self.weather("Jaipur", reply)[0]
            self.assertEqual(r.status_code, 200)
            self.assertEqual((r.json()["daily"], r.json()["current"]), (None, None), reply)
        for now in (None, dict(temperature_2m=None, weather_code=1, is_day=1), dict(weather_code=1)):
            r = self.weather("Jaipur", dict(daily=self.DAILY, current=now))[0].json()
            self.assertEqual((r["daily"], r["current"]), (self.DAILY, None))

    def test_home_cities_have_weather_and_unknown_places_do_not(self):
        r, urls = self.weather("Bengaluru", dict(daily=self.DAILY))
        self.assertEqual(r.status_code, 200)
        self.assertIn("latitude=12.9716&longitude=77.5946", urls[0])
        self.assertEqual(self.weather("Atlantis", dict(daily=self.DAILY))[0].status_code, 400)


class StoredTripTests(ApiCase):
    """Trips saved before the overhaul keep loading, with defaults for the new fields."""
    def store_as_before(self, t, change):
        with module.db() as c:
            body = json.loads(c.execute("select body from trips where id=?", (t["id"],)).fetchone()[0])
            change(body)
            c.execute("update trips set body=? where id=?", (json.dumps(body), t["id"]))

    def test_an_older_trip_loads_with_defaults(self):
        t = self.trip()
        self.join(t)

        def legacy(body):
            for k in ("claims", "upi", "preferences"):
                body.pop(k, None)
            for day in body["days"]:
                for s in day:
                    s["leg"].pop("mode")
            body["bookings"] = [dict(text="Ferry tickets", day=0)]
        self.store_as_before(t, legacy)
        mine = self.a.get("/api/trips/" + t["id"]).json()
        self.assertEqual((mine["me"], mine["claims"], mine["upi"]), ("Ali", {"Ali": True}, {}))
        self.assertTrue(all(s["leg"]["mode"] == "Auto" for day in mine["days"] for s in day))
        self.assertEqual(mine["bookings"], [dict(text="Ferry tickets", day=0, place=None)])
        theirs = self.b.get("/api/trips/" + t["id"]).json()
        self.assertEqual((theirs["me"], theirs["claims"]), (None, {"Ali": True}))
        self.assertEqual(self.a.get("/api/home").json()["trips"][0]["me"], "Ali")
        # And it can still be edited, after which the defaults are stored.
        mine = self.ok(mine, "claim", client=self.a, member="Bea")
        self.assertEqual((mine["me"], mine["claims"]), ("Bea", {"Bea": True}))

    def test_a_trip_from_the_first_release_still_loads(self):
        t = self.trip()

        def first_release(body):
            for k in ("claims", "upi", "preferences", "bookings", "photos", "origin_id", "start", "end", "group"):
                body.pop(k, None)
        self.store_as_before(t, first_release)
        r = self.a.get("/api/trips/" + t["id"])
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["start"], r.json()["end"], r.json()["photos"]), (540, 1080, []))
        self.assertEqual(self.a.get("/api/home").status_code, 200)


if __name__ == "__main__":
    unittest.main()
