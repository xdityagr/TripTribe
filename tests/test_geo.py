"""Map search and "what's around": the /api/geo proxies to Photon and Overpass.

Outbound HTTP is replaced by a scripted stand-in for urlopen, so these tests never touch the
network. They cover input checks, the shared cache, the per-person throttle and the friendly
errors when a map service is down or answers nonsense.
"""
import io
import json
import socket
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


def element(i, lat, lon, notable=False, kind="node", **tags):
    e = {"type": kind, "id": i, "tags": dict(tags)}
    if kind == "node":
        e.update(lat=lat, lon=lon)
    else:
        e["center"] = {"lat": lat, "lon": lon}
    if notable:
        e["tags"]["wikidata"] = f"Q{i}"
    return e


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


OVERPASS = {"elements": [
    element(1, 28.62, 77.22, amenity="cafe", name="Corner Chai"),
    element(2, 28.615, 77.215, notable=True, amenity="cafe", name="Indian Coffee House", opening_hours="Mo-Su 09:00-21:00"),
    element(3, 28.63, 77.23, amenity="cafe"),  # no name: not shown
    element(4, 28.61, 77.21, kind="way", amenity="cafe", name="Garden Cafe", **{"addr:suburb": "Lodhi Colony"}),
    element(2, 28.615, 77.215, notable=True, amenity="cafe", name="Indian Coffee House"),  # in both sets
]}


class NearbyTests(GeoCase):
    def test_kind_and_box_are_checked_before_asking(self):
        fake = self.upstream(OVERPASS)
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

    def test_asks_overpass_for_one_kind_in_the_box(self):
        fake = self.upstream(OVERPASS)
        r = self.nearby(kind="cafes", bbox="77.205,28.601,77.238,28.639")
        self.assertEqual(r.status_code, 200, r.text)
        call, = fake.calls
        self.assertEqual(call["url"], "https://overpass-api.de/api/interpreter")
        sent = parse_qs(call["data"].decode())["data"][0]
        self.assertIn("[out:json][timeout:10]", sent)
        self.assertIn('["amenity"="cafe"]', sent)
        self.assertIn("(28.60,77.20,28.64,77.24)", sent)  # south, west, north, east, snapped outwards
        self.assertNotIn("restaurant", sent)
        # The query may run for 10 s, but the public server queues requests first, so we wait longer
        # for the answer (still well inside a serverless function's limit).
        self.assertGreater(call["timeout"], 12)
        self.assertLessEqual(call["timeout"], 50)  # main and fallback together stay far inside a function's limit
        self.assertEqual(call["headers"]["User-agent"], "TripTribe/1.0")

    def test_results_put_notable_places_first_and_skip_the_unnamed(self):
        self.upstream(OVERPASS)
        body = self.nearby(kind="cafes", bbox=DELHI_BOX).json()
        self.assertEqual(body["kind"], "cafes")
        results = body["results"]
        self.assertEqual([x["name"] for x in results][:1], ["Indian Coffee House"])
        self.assertEqual(sorted(x["name"] for x in results), ["Corner Chai", "Garden Cafe", "Indian Coffee House"])
        coffee = results[0]
        self.assertEqual((coffee["id"], coffee["kind"], coffee["tag"], coffee["category"], coffee["hours"], coffee["notable"]),
                         ("n2", "cafes", "amenity=cafe", "Cafe", "Mo-Su 09:00-21:00", True))
        garden = next(x for x in results if x["name"] == "Garden Cafe")
        self.assertEqual((garden["id"], garden["lat"], garden["lon"], garden["area"]), ("w4", 28.61, 77.21, "Lodhi Colony"))

    def test_essentials_without_a_name_get_a_plain_label(self):
        self.upstream({"elements": [element(9, 28.62, 77.22, amenity="atm"),
                                    element(10, 28.621, 77.221, amenity="atm", operator="State Bank of India"),
                                    element(11, 28.622, 77.222, amenity="toilets")]})
        results = self.nearby(kind="essentials", bbox=DELHI_BOX).json()["results"]
        self.assertEqual(sorted(x["name"] for x in results), ["ATM", "State Bank of India", "Toilets"])

    def test_at_most_sixty_results(self):
        many = {"elements": [element(i, 28.6 + i / 10000, 77.2 + i / 10000, amenity="restaurant", name=f"Dhaba {i}")
                             for i in range(1, 120)]}
        self.upstream(many)
        self.assertEqual(len(self.nearby(kind="food", bbox=DELHI_BOX).json()["results"]), 60)

    def test_neighbouring_views_share_one_cached_answer(self):
        fake = self.upstream(OVERPASS)
        a = self.nearby(kind="cafes", bbox="77.205,28.601,77.238,28.639").json()
        b = self.nearby(client=TestClient(module.app), kind="cafes", bbox="77.201,28.605,77.235,28.638").json()
        self.assertEqual(len(fake.calls), 1)
        self.assertEqual(a, b)
        self.nearby(kind="food", bbox="77.205,28.601,77.238,28.639")
        self.assertEqual(len(fake.calls), 2)

    def test_each_person_is_throttled(self):
        self.upstream(OVERPASS)
        with mock.patch.dict(util.LIMITS, {"geo_nearby": (2, 600)}):
            self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 200)
            self.assertEqual(self.nearby(kind="food", bbox=DELHI_BOX).status_code, 200)
            self.assertEqual(self.nearby(kind="stays", bbox=DELHI_BOX).status_code, 429)

    def test_overpass_slow_or_down_is_a_friendly_503(self):
        # Every server busy: the main one times out and the fallback says 504.
        fake = self.upstream(socket.timeout("slow"), HTTPError("u", 504, "gateway", {}, None), OVERPASS)
        r = self.nearby(kind="cafes", bbox=DELHI_BOX)
        self.assertEqual(r.status_code, 503)
        self.assertIn("Try again", r.json()["detail"])
        self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 200)
        self.assertEqual(len(fake.calls), 3)

    def test_a_busy_overpass_falls_back_to_the_next_public_server(self):
        fake = self.upstream(HTTPError("u", 429, "busy", {}, None), OVERPASS)
        r = self.nearby(kind="cafes", bbox=DELHI_BOX)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual([c["url"] for c in fake.calls],
                         ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"])
        self.assertEqual(fake.calls[0]["data"], fake.calls[1]["data"])  # the same question to both

    def test_an_error_page_instead_of_data_counts_as_busy(self):
        # A broken server can answer 200 with an HTML "runtime error" page; ask the next one.
        page = b'<?xml version="1.0"?><html><body><p>Error: runtime error: open64</p></body></html>'
        fake = self.upstream(page, OVERPASS)
        self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 200)
        self.assertEqual(len(fake.calls), 2)

    def test_the_main_server_gets_longer_than_the_fallback(self):
        fake = self.upstream(socket.timeout("slow"), OVERPASS)
        self.nearby(kind="cafes", bbox=DELHI_BOX)
        first, second = fake.calls
        self.assertGreaterEqual(first["timeout"], 40)  # it queues requests for 40 s and more when busy
        self.assertLess(second["timeout"], first["timeout"])

    def test_a_refused_query_is_not_retried_elsewhere(self):
        fake = self.upstream(HTTPError("u", 400, "bad query", {}, None), OVERPASS)
        self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 502)
        self.assertEqual(len(fake.calls), 1)

    def test_overpass_refusing_the_query_is_a_502(self):
        self.upstream(HTTPError("u", 400, "bad query", {}, None))
        self.assertEqual(self.nearby(kind="cafes", bbox=DELHI_BOX).status_code, 502)


if __name__ == "__main__":
    unittest.main()
