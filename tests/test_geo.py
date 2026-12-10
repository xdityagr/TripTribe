"""Map search and "what's around": the /api/geo proxies to Photon.

Outbound HTTP is replaced by a scripted stand-in for urlopen, so these tests never touch the
network. They cover input checks, the shared cache, the per-person throttle and the friendly
errors when a map service is down or answers nonsense.
"""
import io
import json
import re
import socket
import time
import unittest
from unittest import mock
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlparse
from tt_support import isolate
from fastapi.testclient import TestClient
from backend import app as module
from backend import geo, store, util


class Upstream:
    """Stands in for urlopen: records each outbound request and replies from a script.

    The last scripted answer repeats. An exception in the script is raised instead."""
    def __init__(self, *answers):
        self.answers = list(answers)
        self.calls = []

    def __call__(self, request, timeout=None):
        self.calls.append(dict(url=request.full_url, data=request.data, timeout=timeout,
                               headers=dict(request.header_items())))
        answer = self.answers.pop(0) if len(self.answers) > 1 else self.answers[0]
        if isinstance(answer, BaseException):
            raise answer
        return io.BytesIO(answer if isinstance(answer, bytes) else json.dumps(answer).encode())


def feature(name, lon, lat, key="tourism", value="attraction", country="IN", osm=("N", 1), **props):
    p = dict(osm_type=osm[0], osm_id=osm[1], osm_key=key, osm_value=value, type="house", name=name,
             countrycode=country, **props)
    return {"type": "Feature", "properties": p, "geometry": {"type": "Point", "coordinates": [lon, lat]}}


INDIA_GATE = feature("India Gate", 77.2294928, 28.6129332, key="historic", value="monument", osm=("W", 361709652),
                     street="Shahjahan Road", locality="Pandara Park", district="Central Vista", city="New Delhi",
                     county="New Delhi", state="Delhi")
PHOTON = {"type": "FeatureCollection", "features": [
    INDIA_GATE,
    dict(INDIA_GATE),  # the same object twice
    feature("India Gate Park", 77.229, 28.612, key="leisure", value="park", osm=("W", 58719250), city="New Delhi",
            state="Delhi"),
    feature("Gateway of India", 72.8347, 18.922, osm=("W", 1), city="Mumbai", state="Maharashtra"),
    feature("Lahore Gate", 74.31, 31.58, country="PK", osm=("N", 2)),  # outside India
    feature("", 77.2, 28.6, osm=("N", 3)),  # nothing to call it
    feature("Delhi", 77.21, 28.64, key="place", value="city", osm=("R", 1942586), state="Delhi"),
]}

DELHI_BOX = "77.20,28.60,77.24,28.64"


class GeoCase(unittest.TestCase):
    def setUp(self):
        isolate(self)
        geo_rows = store.geo_get("warm-up")  # creates the cache table in this database
        self.assertIsNone(geo_rows)
        with store.db() as c:
            c.execute("delete from geo_cache")
        self.client = TestClient(module.app)

    def upstream(self, *answers):
        fake = Upstream(*answers)
        patcher = mock.patch.object(geo, "urlopen", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        return fake

    def search(self, client=None, **params):
        return (client or self.client).get("/api/geo/search", params=params)

    def nearby(self, client=None, **params):
        return (client or self.client).get("/api/geo/nearby", params=params)


class SearchTests(GeoCase):
    def test_query_must_be_two_to_a_hundred_characters(self):
        fake = self.upstream(PHOTON)
        for q in (None, "", "a", "   ", " b ", "x" * 101):
            params = {} if q is None else {"q": q}
            r = self.search(**params)
            self.assertEqual(r.status_code, 400, q)
            self.assertIn("characters", r.json()["detail"])
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.search(q="x" * 100).status_code, 200)

    def test_coordinates_must_be_real_numbers(self):
        fake = self.upstream(PHOTON)
        for lat, lon in (("nan", "77"), ("inf", "77"), ("28", "-inf"), ("91", "77"), ("28", "181"),
                         ("28", None), (None, "77"), ("north", "77"), ("1e400", "77")):
            params = {"q": "India Gate"}
            if lat is not None:
                params["lat"] = lat
            if lon is not None:
                params["lon"] = lon
            self.assertEqual(self.search(**params).status_code, 400, (lat, lon))
        self.assertEqual(fake.calls, [])

    def test_asks_photon_for_india_biased_to_the_map_centre(self):
        fake = self.upstream(PHOTON)
        r = self.search(q="India  Gate ", lat="28.6139", lon="77.2090")
        self.assertEqual(r.status_code, 200, r.text)
        call, = fake.calls
        url = urlparse(call["url"])
        self.assertEqual(f"{url.scheme}://{url.netloc}{url.path}", "https://photon.komoot.io/api/")
        query = {k: v[0] for k, v in parse_qs(url.query).items()}
        self.assertEqual(query["q"], "India Gate")
        self.assertEqual(query["bbox"], "68,6,98,37.5")
        self.assertEqual(query["lang"], "en")
        self.assertEqual((query["lat"], query["lon"]), ("28.6", "77.2"))  # rounded, so neighbours share the cache
        self.assertLessEqual(int(query["limit"]), 20)
        self.assertLessEqual(call["timeout"], 12)

    def test_results_are_normalised_deduplicated_and_kept_in_india(self):
        self.upstream(PHOTON)
        results = self.search(q="gate", lat="28.61", lon="77.21").json()["results"]
        self.assertEqual([x["name"] for x in results], ["India Gate", "India Gate Park", "Gateway of India", "Delhi"])
        gate = results[0]
        self.assertEqual(gate, dict(id="W361709652", name="India Gate", category="Monument", tag="historic=monument",
                                    type="house", lat=28.612933, lon=77.229493, area="Pandara Park",
                                    city="New Delhi", state="Delhi"))
        self.assertEqual(results[3]["category"], "City")

    def test_bias_outside_india_is_ignored_not_refused(self):
        fake = self.upstream(PHOTON)
        self.assertEqual(self.search(q="India Gate", lat="51.5", lon="-0.12").status_code, 200)
        query = parse_qs(urlparse(fake.calls[0]["url"]).query)
        self.assertNotIn("lat", query)
        self.assertNotIn("lon", query)

    def test_requests_carry_a_generic_user_agent(self):
        fake = self.upstream(PHOTON)
        self.search(q="India Gate")
        agent = fake.calls[0]["headers"]["User-agent"]
        self.assertEqual(agent, "TripTribe/1.0")
        self.assertNotIn("@", agent)
        self.assertNotIn("http", agent)

    def test_same_question_is_answered_from_the_cache_for_everyone(self):
        fake = self.upstream(PHOTON)
        first = self.search(q="India Gate", lat="28.61", lon="77.21").json()
        again = self.search(q="india   gate", lat="28.62", lon="77.22").json()  # same words, same 0.1° cell
        other = self.search(client=TestClient(module.app), q="INDIA GATE", lat="28.64", lon="77.19").json()
        self.assertEqual(len(fake.calls), 1)
        self.assertEqual(first, again)
        self.assertEqual(first, other)
        self.search(q="India Gate", lat="19.07", lon="72.87")  # elsewhere: a new question
        self.assertEqual(len(fake.calls), 2)

    def test_an_expired_answer_is_asked_again(self):
        fake = self.upstream(PHOTON)
        self.search(q="India Gate")
        with store.db() as c:
            c.execute("update geo_cache set expires=0")
        self.search(q="India Gate")
        self.assertEqual(len(fake.calls), 2)

    def test_each_person_is_throttled(self):
        fake = self.upstream(PHOTON)
        with mock.patch.dict(util.LIMITS, {"geo_search": (3, 600)}):
            for i in range(3):
                self.assertEqual(self.search(q=f"place {i}").status_code, 200)
            r = self.search(q="place 4")
            self.assertEqual(r.status_code, 429)
            self.assertIn("a little fast", r.json()["detail"])
            self.assertEqual(self.search(client=TestClient(module.app), q="place 5").status_code, 200)
        self.assertEqual(len(fake.calls), 4)

    def test_photon_down_is_a_friendly_503_and_nothing_is_cached(self):
        fake = self.upstream(URLError("down"), socket.timeout("slow"), HTTPError("u", 429, "busy", {}, None), PHOTON)
        for _ in range(3):
            r = self.search(q="India Gate")
            self.assertEqual(r.status_code, 503)
            self.assertIn("Try again", r.json()["detail"])
        self.assertEqual(self.search(q="India Gate").status_code, 200)
        self.assertEqual(len(fake.calls), 4)

    def test_an_error_page_from_photon_is_a_friendly_503(self):
        self.upstream(b"<html>oops</html>")
        r = self.search(q="India Gate")
        self.assertEqual(r.status_code, 503)
        self.assertIn("Try again", r.json()["detail"])

    def test_nonsense_from_photon_is_a_502(self):
        for answer in ([], {"features": "no"}):
            fake = self.upstream(answer)
            r = self.search(q="India Gate")
            self.assertEqual(r.status_code, 502, answer)
            self.assertIn("Try again", r.json()["detail"])
            self.assertEqual(len(fake.calls), 1)


def around(name, lon, lat, key="amenity", value="cafe", osm=("N", 1), **props):
    return feature(name, lon, lat, key=key, value=value, osm=osm, **props)


# What Photon's reverse lookup sends back: nearest first.
AROUND = {"type": "FeatureCollection", "features": [
    around("Indian Coffee House", 77.2201, 28.6201, osm=("N", 2), locality="Connaught Place", city="New Delhi",
           state="Delhi"),
    around("Corner Chai", 77.221, 28.621, key="shop", value="tea", osm=("N", 1)),
    around("", 77.222, 28.622, osm=("N", 3), street="Janpath"),  # no name: not shown, not even as a street
    around("Garden Cafe", 77.215, 28.61, osm=("W", 4), district="Lodhi Colony"),
    around("Indian Coffee House", 77.2201, 28.6201, osm=("N", 2)),  # the same object twice
    around("Indian coffee house", 77.22012, 28.62008, osm=("N", 5)),  # one place mapped twice
    around("Lahore Cafe", 74.31, 31.58, country="PK", osm=("N", 6)),  # outside India
]}


class NearbyTests(GeoCase):
    def test_kind_and_box_are_checked_before_asking(self):
        fake = self.upstream(AROUND)
        bad = [
            dict(kind="spaceships", bbox=DELHI_BOX),
            dict(bbox=DELHI_BOX),
            dict(kind="cafes"),
            dict(kind="cafes", bbox="77.2,28.6,77.24"),
            dict(kind="cafes", bbox="a,b,c,d"),
            dict(kind="cafes", bbox="77.24,28.60,77.20,28.64"),  # west of east
            dict(kind="cafes", bbox="77.20,28.64,77.24,28.60"),  # south of north
            dict(kind="cafes", bbox="nan,28.60,77.24,28.64"),
            dict(kind="cafes", bbox="77.20,28.60,inf,28.64"),
            dict(kind="cafes", bbox="76.0,28.0,77.0,29.0"),  # a whole region: too big
            dict(kind="cafes", bbox="2.30,48.85,2.34,48.87"),  # Paris
            dict(kind="cafes", bbox="1" * 120),
        ]
        for params in bad:
            r = self.nearby(**params)
            self.assertEqual(r.status_code, 400, params)
            self.assertTrue(r.json()["detail"])
        self.assertEqual(fake.calls, [])

    def test_asks_photon_for_one_kind_around_the_middle_of_the_view(self):
        fake = self.upstream(AROUND)
        r = self.nearby(kind="cafes", bbox="77.205,28.601,77.238,28.639")
        self.assertEqual(r.status_code, 200, r.text)
        call, = fake.calls
        url = urlparse(call["url"])
        self.assertEqual(f"{url.scheme}://{url.netloc}{url.path}", "https://photon.komoot.io/reverse")
        self.assertIsNone(call["data"])
        query = parse_qs(url.query)
        # The view snaps outwards to 77.20,28.60,77.24,28.64: its middle, and a circle that covers it.
        self.assertEqual((query["lat"], query["lon"]), (["28.62"], ["77.22"]))
        self.assertEqual(query["radius"], ["3"])
        self.assertEqual(query["limit"], ["50"])
        self.assertEqual(query["lang"], ["en"])
        self.assertEqual(sorted(query["osm_tag"]), ["amenity:cafe", "shop:coffee", "shop:tea"])
        self.assertLessEqual(call["timeout"], 12)  # a quick service: no long waits
        self.assertEqual(call["headers"]["User-agent"], "TripTribe/1.0")

    def test_every_kind_asks_for_its_own_tags(self):
        fake = self.upstream(AROUND)
        asked = {}
        for kind in geo.KINDS:
            self.nearby(kind=kind, bbox=DELHI_BOX)
            asked[kind] = set(parse_qs(urlparse(fake.calls[-1]["url"]).query)["osm_tag"])
        self.assertIn("historic:monument", asked["sights"])
        self.assertIn("amenity:restaurant", asked["food"])
        self.assertIn("tourism:hotel", asked["stays"])
        self.assertIn("leisure:park", asked["nature"])
        self.assertIn("shop:mall", asked["shopping"])
        self.assertIn("railway:station", asked["transit"])
        self.assertNotIn("highway:bus_stop", asked["transit"])  # they crowd out the metro and railway stations
        self.assertIn("amenity:atm", asked["essentials"])
        every = [tag for tags in asked.values() for tag in tags]
        self.assertEqual(len(every), len(set(every)), "a tag belongs to one kind only")
        self.assertTrue(all(re.fullmatch(r"[a-z_]+:[a-z_]+", tag) for tag in every), every)

    def test_a_wide_view_asks_for_a_circle_of_at_most_fifteen_km(self):
        fake = self.upstream(AROUND)
        self.nearby(kind="food", bbox="77.00,28.40,77.24,28.64")
        self.assertEqual(parse_qs(urlparse(fake.calls[0]["url"]).query)["radius"], ["15"])
        self.nearby(kind="food", bbox="77.21,28.61,77.212,28.612")  # very close in: snaps out to a 0.02° box
        self.assertEqual(parse_qs(urlparse(fake.calls[1]["url"]).query)["radius"], ["2"])

    def test_results_keep_photons_nearest_first_order_and_skip_the_unnamed(self):
        self.upstream(AROUND)
        body = self.nearby(kind="cafes", bbox=DELHI_BOX).json()
        self.assertEqual(body["kind"], "cafes")
        results = body["results"]
        self.assertEqual([x["name"] for x in results], ["Indian Coffee House", "Corner Chai", "Garden Cafe"])
        self.assertEqual(results[0], dict(id="N2", name="Indian Coffee House", category="Cafe", kind="cafes",
                                          tag="amenity=cafe", lat=28.6201, lon=77.2201, area="Connaught Place",
                                          city="New Delhi", state="Delhi", hours=None, notable=False))
        self.assertEqual((results[1]["tag"], results[1]["category"]), ("shop=tea", "Tea"))
        self.assertEqual((results[2]["id"], results[2]["area"]), ("W4", "Lodhi Colony"))

    def test_essentials_without_a_name_get_a_plain_label(self):
        self.upstream({"features": [around("", 77.22, 28.62, value="atm", osm=("N", 9)),
                                    around("State Bank of India", 77.221, 28.621, value="atm", osm=("N", 10)),
                                    around("", 77.222, 28.622, value="toilets", osm=("N", 11))]})
        results = self.nearby(kind="essentials", bbox=DELHI_BOX).json()["results"]
        self.assertEqual([x["name"] for x in results], ["ATM", "State Bank of India", "Toilets"])

    def test_stations_are_called_stations(self):
        # Photon can't tell a metro station from a railway station: both are railway=station.
        self.upstream({"features": [around("Rajiv Chowk", 77.219, 28.633, key="railway", value="station")]})
        result, = self.nearby(kind="transit", bbox=DELHI_BOX).json()["results"]
        self.assertEqual(result["category"], "Station")

    def test_at_most_fifty_results(self):
        many = {"features": [around(f"Dhaba {i}", 77.2 + i / 10000, 28.6 + i / 10000, value="restaurant", osm=("N", i))
                             for i in range(1, 80)]}
        self.upstream(many)
        self.assertEqual(len(self.nearby(kind="food", bbox=DELHI_BOX).json()["results"]), 50)

    def test_neighbouring_views_share_one_cached_answer(self):
        fake = self.upstream(AROUND)
        a = self.nearby(kind="cafes", bbox="77.205,28.601,77.238,28.639").json()
        b = self.nearby(client=TestClient(module.app), kind="cafes", bbox="77.201,28.605,77.235,28.638").json()
        self.assertEqual(len(fake.calls), 1)
        self.assertEqual(a, b)
        self.nearby(kind="food", bbox="77.205,28.601,77.238,28.639")
        self.assertEqual(len(fake.calls), 2)

    def test_answers_from_the_old_overpass_cache_are_not_reused(self):
        # Overpass answers were cached by box; Photon's answers are a different shape of question.
        store.geo_put("nearby:cafes:77.20,28.60,77.24,28.64", [{"id": "n1", "name": "Old"}], geo.NEARBY_TTL)
        fake = self.upstream(AROUND)
        results = self.nearby(kind="cafes", bbox=DELHI_BOX).json()["results"]
        self.assertEqual(len(fake.calls), 1)
        self.assertEqual(results[0]["name"], "Indian Coffee House")

    def test_everyone_together_has_a_ceiling_on_questions_sent_to_photon(self):
        # Per-person limits can be dodged by a client that keeps throwing its guest cookie away. Photon is a
        # shared free service: past the ceiling we stop asking it, and say so, but cached answers still flow.
        fake = self.upstream(AROUND)
        with mock.patch.dict(util.LIMITS, {"geo_upstream": (2, 3600)}):
            self.assertEqual(self.nearby(client=TestClient(module.app), kind="cafes", bbox=DELHI_BOX).status_code, 200)
            self.assertEqual(self.search(client=TestClient(module.app), q="India Gate").status_code, 200)
            r = self.nearby(client=TestClient(module.app), kind="food", bbox=DELHI_BOX)
            self.assertEqual(r.status_code, 503)
            self.assertIn("busy", r.json()["detail"])
            self.assertEqual(self.search(client=TestClient(module.app), q="Hawa Mahal").status_code, 503)
            self.assertEqual(self.nearby(client=TestClient(module.app), kind="cafes", bbox=DELHI_BOX).status_code, 200)
        self.assertEqual(len(fake.calls), 2)

    def test_an_empty_answer_is_asked_again_within_the_hour(self):
        # "Nothing here" may be a hiccup upstream: don't keep it for a week.
        self.upstream({"type": "FeatureCollection", "features": []})
        self.nearby(kind="cafes", bbox=DELHI_BOX)
        self.search(q="Nowhere Gate")
        with store.db() as c:
            rows = c.execute("select key, expires from geo_cache").fetchall()
        self.assertEqual(len(rows), 2)
        now = int(time.time())
        for row in rows:
            self.assertLessEqual(row["expires"] - now, 3600 + 5, row["key"])

    def test_each_person_is_throttled(self):
        self.upstream(AROUND)
        with mock.patch.dict(util.LIMITS, {"geo_nearby": (2, 600)}):
            self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 200)
            self.assertEqual(self.nearby(kind="food", bbox=DELHI_BOX).status_code, 200)
            self.assertEqual(self.nearby(kind="stays", bbox=DELHI_BOX).status_code, 429)

    def test_photon_slow_or_down_is_a_friendly_503_and_nothing_is_cached(self):
        fake = self.upstream(socket.timeout("slow"), HTTPError("u", 503, "busy", {}, None), b"<html>oops</html>", AROUND)
        for _ in range(3):
            r = self.nearby(kind="cafes", bbox=DELHI_BOX)
            self.assertEqual(r.status_code, 503)
            self.assertIn("Try again", r.json()["detail"])
        self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 200)
        self.assertEqual(len(fake.calls), 4)

    def test_nonsense_or_a_refusal_from_photon_is_a_502(self):
        for answer in ([], {"features": "no"}, HTTPError("u", 400, "bad request", {}, None)):
            self.upstream(answer)
            r = self.nearby(kind="cafes", bbox=DELHI_BOX)
            self.assertEqual(r.status_code, 502, answer)
            self.assertIn("Try again", r.json()["detail"])

    def test_no_request_goes_to_overpass_any_more(self):
        self.assertFalse(hasattr(geo, "OVERPASS_SERVERS"))
        fake = self.upstream(AROUND)
        for kind in geo.KINDS:
            self.nearby(kind=kind, bbox=DELHI_BOX)
        self.assertTrue(all(c["url"].startswith("https://photon.komoot.io/") for c in fake.calls))


if __name__ == "__main__":
    unittest.main()
