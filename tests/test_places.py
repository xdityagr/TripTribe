"""Places from Google: the /api/places proxies to Places API (New).

There is no real key here and nothing ever reaches Google: urlopen is replaced by a stand-in that
answers by which Places method was asked. These tests cover the keys, the field masks and bodies
sent, the mapping from Google's JSON to our contract, input checks, the photo redirect, the daily
caps and per-person throttle, upstream failures, and the catalogue links (the only thing kept).
"""
import io
import json
import os
import socket
import tempfile
import threading
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from tt_support import isolate
from fastapi.testclient import TestClient
from backend import app as module
from backend import places, store, util
from backend.catalog import PLACES as CATALOGUE

KEY = "test-server-key-123"
BROWSER = "test-browser-key-456"

LIST_MASK = ("places.id,places.displayName,places.primaryType,places.primaryTypeDisplayName,places.location,"
             "places.rating,places.userRatingCount,places.priceLevel,places.currentOpeningHours.openNow,"
             "places.currentOpeningHours.nextCloseTime,places.utcOffsetMinutes,places.shortFormattedAddress,"
             "places.photos")
DETAILS_MASK = ("id,displayName,primaryType,primaryTypeDisplayName,location,rating,userRatingCount,priceLevel,"
                "priceRange,currentOpeningHours,regularOpeningHours,utcOffsetMinutes,nationalPhoneNumber,websiteUri,"
                "googleMapsUri,shortFormattedAddress,photos,editorialSummary,generativeSummary,reviewSummary,reviews,"
                "dineIn,takeout,delivery,servesVegetarianFood,outdoorSeating,reservable,goodForGroups,allowsDogs,"
                "restroom,accessibilityOptions,parkingOptions")


def method_of(url):
    path = urlparse(url).path
    if path.endswith(":searchNearby"):
        return "nearby"
    if path.endswith(":searchText"):
        return "text"
    if path.endswith("/media"):
        return "photo"
    return "details"


class Google:
    """Stands in for urlopen: records each request and answers by the Places method asked. An answer
    may be a function of the call, and an exception (or a function returning one) is raised."""
    def __init__(self, **answers):
        self.answers = answers
        self.calls = []
        self.lock = threading.Lock()

    def __call__(self, request, timeout=None):
        call = dict(url=request.full_url, method=request.get_method(), timeout=timeout,
                    body=json.loads(request.data) if request.data else None,
                    headers={k.lower(): v for k, v in request.header_items()})
        call["what"] = method_of(call["url"])
        with self.lock:
            self.calls.append(call)
        answer = self.answers[call["what"]]
        if callable(answer):
            answer = answer(call)
        if isinstance(answer, BaseException):
            raise answer
        return io.BytesIO(answer if isinstance(answer, bytes) else json.dumps(answer).encode())

    def asked(self, what):
        return [c for c in self.calls if c["what"] == what]


PHOTO = "places/ChIJV1KuKyb9DDkRiEOR5pkSzUM/photos/AXCi2Q5mN-Lz_8bVd9u1"
COFFEE_HOUSE = {
    "id": "ChIJV1KuKyb9DDkRiEOR5pkSzUM",
    "displayName": {"text": "Indian Coffee House", "languageCode": "en"},
    "primaryType": "cafe",
    "primaryTypeDisplayName": {"text": "Cafe", "languageCode": "en"},
    "location": {"latitude": 28.6328027, "longitude": 77.2197713},
    "rating": 4.1,
    "userRatingCount": 18234,
    "priceLevel": "PRICE_LEVEL_INEXPENSIVE",
    "currentOpeningHours": {"openNow": True, "nextCloseTime": "2026-12-10T15:30:00Z"},
    "utcOffsetMinutes": 330,
    "shortFormattedAddress": "Mohan Singh Place, Connaught Place, New Delhi",
    "photos": [{
        "name": PHOTO, "widthPx": 4032, "heightPx": 3024,
        "authorAttributions": [{"displayName": "Rohan Mehta", "uri": "//maps.google.com/maps/contrib/115526",
                                "photoUri": "//lh3.googleusercontent.com/a-/ALV-UjX=s100-p-k-no-mo"}],
        "flagContentUri": "https://www.google.com/local/review/rap/report?postId=x",
        "googleMapsUri": "https://www.google.com/maps/place//data=!3m4!1e2"}],
}
COFFEE_HOUSE_PLACE = {
    "id": "ChIJV1KuKyb9DDkRiEOR5pkSzUM", "name": "Indian Coffee House", "kind": "cafes", "type": "Cafe",
    "lat": 28.632803, "lon": 77.219771, "rating": 4.1, "ratings": 18234, "price": 1, "openNow": True,
    "closesAt": "9 pm", "address": "Mohan Singh Place, Connaught Place, New Delhi",
    "photo": {"url": "/api/places/photo?id=ChIJV1KuKyb9DDkRiEOR5pkSzUM&n=0&w=800", "width": 4032, "height": 3024,
              "author": {"name": "Rohan Mehta", "uri": "https://maps.google.com/maps/contrib/115526"}},
}
DHABA = {"id": "ChIJ_dhaba_connaught_01", "displayName": {"text": "Kake Da Hotel"}, "primaryType": "indian_restaurant",
         "location": {"latitude": 28.6339, "longitude": 77.2213},
         "currentOpeningHours": {"openNow": False}}  # closed: no nextCloseTime, and no utcOffsetMinutes
UNTYPED = {"id": "ChIJ_untyped_place_001", "displayName": {"text": "Wenger's"},
           "location": {"latitude": 28.6331, "longitude": 77.2178},
           "currentOpeningHours": {"openNow": True, "nextCloseTime": "2026-12-10T08:00:00.123456789Z"}}
LIST_ANSWER = {"places": [
    COFFEE_HOUSE,
    DHABA,
    UNTYPED,
    {"id": "ChIJ_no_location_0001", "displayName": {"text": "Nowhere"}},  # can't be pinned
    {"id": "bad id!", "displayName": {"text": "Bad"}, "location": {"latitude": 28.6, "longitude": 77.2}},
    {"id": "ChIJ_no_name_00000001", "location": {"latitude": 28.6, "longitude": 77.2}},
    dict(COFFEE_HOUSE),  # the same place twice
    {"id": "ChIJ_dubai_0000000001", "displayName": {"text": "Dubai Cafe"},
     "location": {"latitude": 25.2048, "longitude": 55.2708}, "primaryType": "cafe"},  # outside India
    "nonsense",
]}


def details_answer():
    photos = [{"name": f"places/ChIJV1KuKyb9DDkRiEOR5pkSzUM/photos/P{i}", "widthPx": 1200, "heightPx": 800,
               "authorAttributions": [{"displayName": f"Guest {i}", "uri": f"https://maps.google.com/maps/contrib/{i}"}]}
              for i in range(12)]
    photos.insert(1, {"name": "https://evil.example/photo.jpg", "widthPx": 10, "heightPx": 10})
    return dict(
        COFFEE_HOUSE,
        nationalPhoneNumber="011 2341 2345",
        websiteUri="http://indiancoffeehouse.example/",
        googleMapsUri="https://maps.google.com/?cid=4885624418787541896",
        priceRange={"startPrice": {"currencyCode": "INR", "units": "200"},
                    "endPrice": {"currencyCode": "INR", "units": "400"}},
        currentOpeningHours={"openNow": True, "nextCloseTime": "2026-12-10T15:30:00Z", "weekdayDescriptions": [
            "Thursday: 9:00 AM – 9:30 PM",  # today's special hours, today first
            "Friday: 11:00 AM – 3:00 PM, 7:00 – 11:30 PM"]},
        regularOpeningHours={"openNow": True, "weekdayDescriptions": [
            "Monday: 9:00 AM – 9:00 PM", "Tuesday: 9:00 AM – 9:00 PM", "Wednesday: Closed",
            "Thursday: 9:00 AM – 9:00 PM", "Friday: 11:00 AM – 3:00 PM, 7:00 – 11:30 PM",
            "Saturday: Open 24 hours", "Sunday: 9:00 AM – 9:00 PM"]},
        photos=photos,
        editorialSummary={"text": "Cooperative-run coffee house, a landmark since 1957.", "languageCode": "en"},
        generativeSummary={"overview": {"text": "Old-school cafe with filter coffee and dosas.", "languageCode": "en-US"}},
        reviewSummary={"text": {"text": "People say the coffee is strong and the service is quick.",
                                "languageCode": "en-US"}, "flagContentUri": "https://www.google.com/x"},
        reviews=[
            {"name": "places/x/reviews/1", "relativePublishTimeDescription": "2 weeks ago", "rating": 5,
             "text": {"text": "Great filter coffee.\n\nCheap too.", "languageCode": "en"},
             "originalText": {"text": "Great filter coffee.\n\nCheap too.", "languageCode": "en"},
             "authorAttribution": {"displayName": "Asha K", "uri": "https://www.google.com/maps/contrib/1/reviews",
                                   "photoUri": "https://lh3.googleusercontent.com/a/x"},
             "publishTime": "2026-11-26T10:00:00Z"},
            {"rating": 4, "relativePublishTimeDescription": "a month ago", "authorAttribution": {"displayName": "Silent"}},
            {"rating": 3, "relativePublishTimeDescription": "3 months ago", "text": {"text": "Long wait. " * 60},
             "authorAttribution": {"displayName": "Vikram", "uri": "javascript:alert(1)"}},
            {"rating": 4, "originalText": {"text": "कॉफ़ी अच्छी है"}, "relativePublishTimeDescription": "a year ago"},
            {"rating": 1, "text": {"text": "A fourth review with text, past the three we show."}},
        ],
        dineIn=True, takeout=True, delivery=False, servesVegetarianFood=True, outdoorSeating=True, reservable=False,
        goodForGroups=True, restroom=True,
        accessibilityOptions={"wheelchairAccessibleEntrance": True, "wheelchairAccessibleSeating": False},
        parkingOptions={"freeParkingLot": False, "paidStreetParking": True},
    )


PHOTO_URI = "https://lh3.googleusercontent.com/place-photos/AJRVA0aBc-dEf=s4800-w800"
THURSDAY_MORNING = datetime(2026, 12, 10, 6, 0, tzinfo=timezone.utc)  # 11:30 am in India


def http_error(code, message="", status="ERROR"):
    body = json.dumps({"error": {"code": code, "message": message, "status": status}}).encode()
    return lambda call: HTTPError(call["url"], code, status, {}, io.BytesIO(body))


class PlacesCase(unittest.TestCase):
    def setUp(self):
        isolate(self)
        env = mock.patch.dict(os.environ, {"GOOGLE_PLACES_KEY": KEY})
        env.start()
        self.addCleanup(env.stop)
        for name in places.SETTINGS:
            if name != "GOOGLE_PLACES_KEY":
                os.environ.pop(name, None)
        for target, value in (("_dotenv", {}), ("utcnow", lambda: THURSDAY_MORNING)):
            patcher = mock.patch.object(places, target, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.client = TestClient(module.app, follow_redirects=False)

    def google(self, **answers):
        answers = dict(dict(nearby=LIST_ANSWER, text=LIST_ANSWER, details=details_answer(),
                            photo={"name": PHOTO + "/media", "photoUri": PHOTO_URI}), **answers)
        fake = Google(**answers)
        patcher = mock.patch.object(places, "urlopen", fake)
        patcher.start()
        self.addCleanup(patcher.stop)
        return fake

    def get(self, path, client=None, **params):
        return (client or self.client).get("/api/places/" + path, params=params)

    def picks(self, *keys, client=None):
        items = [dict(key=k, name="whatever", lat=0, lon=0) for k in keys]
        return (client or self.client).post("/api/places/picks", json={"items": items})

    def assertRefused(self, r, status, error):
        self.assertEqual(r.status_code, status, r.text)
        body = r.json()
        self.assertEqual(body["error"], error)
        self.assertIsInstance(body["detail"], str)  # the app's api() helper shows this sentence

    def usage(self):
        with store.db() as c:
            return {(row["day"], row["bucket"]): row["n"] for row in c.execute("select * from places_usage")}


# ---- Keys and config ---------------------------------------------------------------------------

class KeyTests(PlacesCase):
    def test_without_a_server_key_everything_but_config_is_off(self):
        os.environ.pop("GOOGLE_PLACES_KEY")
        fake = self.google()
        for r in (self.get("nearby", lat="28.63", lon="77.22", kind="cafes"), self.get("search", q="India Gate"),
                  self.get("details", id=COFFEE_HOUSE["id"]), self.get("photo", name=PHOTO),
                  self.picks("jaipur-1"), self.get("nearby"),
                  self.client.post("/api/places/picks", content=b"{", headers={"content-type": "application/json"})):
            self.assertRefused(r, 503, "places_off")
        r = self.get("config")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json(), {"enabled": False, "mapsKey": None, "mapId": None})
        self.assertEqual(fake.calls, [])

    def test_config_says_whether_places_are_on_and_hands_out_only_the_browser_key(self):
        self.assertEqual(self.get("config").json(), {"enabled": True, "mapsKey": None, "mapId": None})
        os.environ["GOOGLE_MAPS_BROWSER_KEY"] = BROWSER
        self.assertEqual(self.get("config").json(), {"enabled": True, "mapsKey": BROWSER, "mapId": None})
        self.assertNotIn(KEY, self.get("config").text)

    def test_config_hands_out_a_well_formed_map_id_and_nothing_else(self):
        try:
            os.environ["GOOGLE_MAPS_MAP_ID"] = "4f1c2b9e8d7a6c5b"
            self.assertEqual(self.get("config").json()["mapId"], "4f1c2b9e8d7a6c5b")
            os.environ["GOOGLE_MAPS_MAP_ID"] = "<script>alert(1)</script>"
            self.assertIsNone(self.get("config").json()["mapId"])
        finally:
            os.environ.pop("GOOGLE_MAPS_MAP_ID", None)

    def test_the_shared_key_stands_in_for_either_one(self):
        os.environ.pop("GOOGLE_PLACES_KEY")
        os.environ["GOOGLE_MAPS_API_KEY"] = "shared-key"
        self.assertEqual(self.get("config").json(), {"enabled": True, "mapsKey": "shared-key", "mapId": None})
        fake = self.google()
        self.assertEqual(self.get("search", q="India Gate").status_code, 200)
        self.assertEqual(fake.calls[0]["headers"]["x-goog-api-key"], "shared-key")
        os.environ["GOOGLE_MAPS_BROWSER_KEY"] = BROWSER
        os.environ["GOOGLE_PLACES_KEY"] = KEY
        self.assertEqual(self.get("config").json()["mapsKey"], BROWSER)
        self.get("search", q="India Gate")
        self.assertEqual(fake.calls[1]["headers"]["x-goog-api-key"], KEY)

    def test_config_costs_nothing(self):
        fake = self.google()
        for _ in range(5):
            self.get("config")
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.usage(), {})

    def test_keys_can_come_from_a_local_env_file(self):
        os.environ.pop("GOOGLE_PLACES_KEY")
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        Path(folder.name, ".env").write_text(  # as Notepad saves it: with a byte-order mark
            "GOOGLE_PLACES_KEY=from-dotenv  # server\nexport GOOGLE_MAPS_BROWSER_KEY='browser-dotenv'\n# local settings\n"
            "DATABASE_URL=postgres://not-read\nPLACES_CAP_LIST=\"7\"\nGOOGLE_MAPS_MAP_ID=7c07897d86019\n", encoding="utf-8-sig")
        with mock.patch.object(places, "ROOT", Path(folder.name)), mock.patch.object(places, "_dotenv", None):
            self.assertEqual(self.get("config").json(), {"enabled": True, "mapsKey": "browser-dotenv", "mapId": "7c07897d86019"})
            self.assertEqual(places.server_key(), "from-dotenv")
            self.assertEqual(places.cap("list"), 7)
            self.assertNotIn("DATABASE_URL", places._dotenv)
            os.environ["GOOGLE_MAPS_BROWSER_KEY"] = "from-environment"  # the environment wins
            self.assertEqual(self.get("config").json()["mapsKey"], "from-environment")
        with mock.patch.object(places, "ROOT", Path(folder.name)), mock.patch.object(places, "_dotenv", None), \
                mock.patch.dict(os.environ, {"VERCEL": "1"}):
            os.environ.pop("GOOGLE_MAPS_BROWSER_KEY")
            self.assertEqual(self.get("config").json(), {"enabled": False, "mapsKey": None, "mapId": None})  # not on Vercel

    def test_guests_can_use_places(self):
        # The Map opens for guests who chose to look around first, so places don't need an account.
        self.google()
        guest = TestClient(module.app)
        self.assertIsNone(guest.get("/api/home").json()["account"])
        self.assertEqual(self.get("nearby", client=guest, lat="28.63", lon="77.22", kind="food").status_code, 200)


# ---- Nearby ------------------------------------------------------------------------------------

class NearbyTests(PlacesCase):
    def test_asks_google_for_popular_places_of_one_kind_in_a_circle(self):
        fake = self.google()
        r = self.get("nearby", lat="28.6315", lon="77.2167", kind="cafes")
        self.assertEqual(r.status_code, 200, r.text)
        call, = fake.calls
        self.assertEqual((call["method"], call["url"]), ("POST", "https://places.googleapis.com/v1/places:searchNearby"))
        self.assertEqual(call["body"], {
            "includedTypes": ["cafe", "coffee_shop", "bakery"], "maxResultCount": 20, "rankPreference": "POPULARITY",
            "languageCode": "en", "regionCode": "in",
            "locationRestriction": {"circle": {"center": {"latitude": 28.6315, "longitude": 77.2167}, "radius": 1500.0}}})
        self.assertEqual(call["headers"]["x-goog-fieldmask"], LIST_MASK)
        self.assertEqual(call["headers"]["x-goog-api-key"], KEY)
        self.assertEqual(call["headers"]["user-agent"], "TripTribe/1.0")
        self.assertEqual(call["headers"]["content-type"], "application/json")
        self.assertNotIn(KEY, call["url"])  # the key travels in a header, never in an address
        self.assertLessEqual(call["timeout"], 12)

    def test_every_kind_asks_for_its_own_table_a_types(self):
        fake = self.google()
        for kind, types in places.KINDS.items():
            self.get("nearby", lat="28.63", lon="77.22", kind=kind)
            self.assertEqual(fake.calls[-1]["body"]["includedTypes"], types)
        self.assertEqual(places.KINDS["essentials"], ["atm", "pharmacy", "hospital"])
        self.assertEqual(places.KINDS["transit"], ["train_station", "subway_station", "bus_station", "airport"])
        every = [t for types in places.KINDS.values() for t in types]
        self.assertEqual(len(every), len(set(every)))

    def test_radius_is_clamped_and_defaults_to_1500_metres(self):
        fake = self.google()
        for radius, sent in ((None, 1500.0), ("", 1500.0), ("50", 200.0), ("-3", 200.0), ("2500", 2500.0),
                             ("99999", 5000.0), ("750.4", 750.0)):
            params = dict(lat="28.63", lon="77.22", kind="food")
            if radius is not None:
                params["radius"] = radius
            self.assertEqual(self.get("nearby", **params).status_code, 200, radius)
            self.assertEqual(fake.calls[-1]["body"]["locationRestriction"]["circle"]["radius"], sent, radius)

    def test_answers_are_mapped_to_our_places(self):
        self.google()
        found = self.get("nearby", lat="28.63", lon="77.22", kind="cafes").json()["places"]
        self.assertEqual([p["name"] for p in found], ["Indian Coffee House", "Kake Da Hotel", "Wenger's"])
        self.assertEqual(found[0], COFFEE_HOUSE_PLACE)
        self.assertEqual(found[1], {
            "id": "ChIJ_dhaba_connaught_01", "name": "Kake Da Hotel", "kind": "food", "type": None, "lat": 28.6339,
            "lon": 77.2213, "rating": None, "ratings": None, "price": None, "openNow": False, "closesAt": None,
            "address": None, "photo": None})
        # No primary type: it matched the kind asked for. Closing time in India's time when no offset is given.
        self.assertEqual((found[2]["kind"], found[2]["closesAt"]), ("cafes", "1:30 pm"))

    def test_bad_input_is_refused_before_asking(self):
        fake = self.google()
        for params in (dict(lat="28.63", lon="77.22"), dict(lat="28.63", lon="77.22", kind="spaceships"),
                       dict(lon="77.22", kind="food"), dict(lat="28.63", kind="food"),
                       dict(lat="nan", lon="77.22", kind="food"), dict(lat="28.63", lon="inf", kind="food"),
                       dict(lat="north", lon="77.22", kind="food"), dict(lat="91", lon="77.22", kind="food"),
                       dict(lat="48.8566", lon="2.3522", kind="food"),  # Paris
                       dict(lat="28.63", lon="77.22", kind="food", radius="wide"),
                       dict(lat="28.63", lon="77.22", kind="food", radius="nan")):
            self.assertRefused(self.get("nearby", **params), 400, "bad_input")
        self.assertEqual(fake.calls, [])

    def test_answers_are_never_stored(self):
        self.google()
        self.assertEqual(self.get("nearby", lat="28.63", lon="77.22", kind="cafes").headers["cache-control"], "no-store")


# ---- Search ------------------------------------------------------------------------------------

class SearchTests(PlacesCase):
    def test_asks_google_by_name_biased_to_the_map_centre(self):
        fake = self.google()
        r = self.get("search", q="  India   Gate ", lat="28.61", lon="77.21")
        self.assertEqual(r.status_code, 200, r.text)
        call, = fake.calls
        self.assertEqual((call["method"], call["url"]), ("POST", "https://places.googleapis.com/v1/places:searchText"))
        self.assertEqual(call["body"], {
            "textQuery": "India Gate", "pageSize": 12, "languageCode": "en", "regionCode": "in",
            "locationBias": {"circle": {"center": {"latitude": 28.61, "longitude": 77.21}, "radius": 20000.0}}})
        self.assertEqual(call["headers"]["x-goog-fieldmask"], LIST_MASK)
        self.assertEqual(call["headers"]["x-goog-api-key"], KEY)

    def test_without_a_centre_or_far_from_india_there_is_no_bias(self):
        fake = self.google()
        self.get("search", q="India Gate")
        self.get("search", q="India Gate", lat="51.5", lon="-0.12")  # London
        for call in fake.calls:
            self.assertEqual(call["body"], {"textQuery": "India Gate", "pageSize": 12, "languageCode": "en",
                                            "regionCode": "in"})

    def test_answers_are_mapped_to_our_places(self):
        self.google()
        found = self.get("search", q="coffee").json()["places"]
        self.assertEqual(found[0], COFFEE_HOUSE_PLACE)
        self.assertEqual([p["kind"] for p in found], ["cafes", "food", "other"])  # no layer was asked for

    def test_an_empty_answer_is_no_places(self):
        self.google(text={})
        self.assertEqual(self.get("search", q="zzzz").json(), {"places": []})

    def test_bad_input_is_refused_before_asking(self):
        fake = self.google()
        for params in ({}, dict(q=""), dict(q="a"), dict(q="  b  "), dict(q="x" * 121),
                       dict(q="India Gate", lat="28.6"), dict(q="India Gate", lon="77.2"),
                       dict(q="India Gate", lat="x", lon="77.2"), dict(q="India Gate", lat="28.6", lon="nan")):
            self.assertRefused(self.get("search", **params), 400, "bad_input")
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.get("search", q="x" * 120).status_code, 200)


# ---- Details -----------------------------------------------------------------------------------

class DetailsTests(PlacesCase):
    def test_asks_google_for_one_place_with_the_details_mask(self):
        fake = self.google()
        self.assertEqual(self.get("details", id=COFFEE_HOUSE["id"]).status_code, 200)
        call, = fake.calls
        self.assertEqual(call["method"], "GET")
        self.assertEqual(call["url"], "https://places.googleapis.com/v1/places/ChIJV1KuKyb9DDkRiEOR5pkSzUM"
                                      "?languageCode=en&regionCode=in")
        self.assertEqual(call["headers"]["x-goog-fieldmask"], DETAILS_MASK)
        self.assertEqual(call["headers"]["x-goog-api-key"], KEY)
        self.assertIsNone(call["body"])

    def test_a_full_answer_is_mapped_to_our_details(self):
        self.google()
        d = self.get("details", id=COFFEE_HOUSE["id"]).json()
        photos = d.pop("photos")
        reviews = d.pop("reviews")
        self.assertEqual(d, {
            "source": "google", "id": "ChIJV1KuKyb9DDkRiEOR5pkSzUM", "name": "Indian Coffee House", "kind": "cafes",
            "type": "Cafe", "lat": 28.632803, "lon": 77.219771,
            "address": "Mohan Singh Place, Connaught Place, New Delhi", "phone": "011 2341 2345",
            "website": "http://indiancoffeehouse.example/", "mapsUrl": "https://maps.google.com/?cid=4885624418787541896",
            "rating": 4.1, "ratings": 18234, "price": 1, "priceText": "₹200–400",
            "open": {"now": True, "today": "9 am – 9:30 pm", "week": [
                "Monday: 9 am – 9 pm", "Tuesday: 9 am – 9 pm", "Wednesday: Closed", "Thursday: 9 am – 9 pm",
                "Friday: 11 am – 3 pm, 7 – 11:30 pm", "Saturday: Open 24 hours", "Sunday: 9 am – 9 pm"]},
            "summary": "People say the coffee is strong and the service is quick.", "summarySource": "reviews",
            "highlights": ["Dine-in", "Takeaway", "Pure veg options", "Outdoor seating", "Good for groups", "Restroom",
                           "Wheelchair access", "Parking"],
        })
        self.assertEqual(len(photos), 10)  # the odd one out, not a Google photo name, is dropped
        self.assertEqual(photos[0], {"url": "/api/places/photo?id=ChIJV1KuKyb9DDkRiEOR5pkSzUM&n=0&w=800",
                                     "width": 1200, "height": 800,
                                     "author": {"name": "Guest 0", "uri": "https://maps.google.com/maps/contrib/0"}})
        self.assertEqual(photos[1]["url"], "/api/places/photo?id=ChIJV1KuKyb9DDkRiEOR5pkSzUM&n=1&w=800")
        self.assertEqual(len(reviews), 3)
        self.assertEqual(reviews[0], {"author": {"name": "Asha K", "uri": "https://www.google.com/maps/contrib/1/reviews"},
                                      "rating": 5, "text": "Great filter coffee. Cheap too.", "when": "2 weeks ago"})
        long = reviews[1]
        self.assertEqual(long["author"], {"name": "Vikram", "uri": None})  # never a javascript: link
        self.assertLessEqual(len(long["text"]), 300)
        self.assertTrue(long["text"].startswith("Long wait. Long wait.") and long["text"].endswith("…"), long["text"])
        self.assertEqual(reviews[2], {"author": None, "rating": 4, "text": "कॉफ़ी अच्छी है", "when": "a year ago"})

    def test_today_follows_the_day_in_india_not_in_utc(self):
        self.google()
        late = datetime(2026, 12, 10, 20, 0, tzinfo=timezone.utc)  # 1:30 am on Friday in India
        with mock.patch.object(places, "utcnow", lambda: late):
            self.assertEqual(self.get("details", id=COFFEE_HOUSE["id"]).json()["open"]["today"], "11 am – 3 pm, 7 – 11:30 pm")

    def test_summary_falls_back_from_reviews_to_google_to_none(self):
        answer = details_answer()
        self.google(details=lambda call: answer)
        del answer["reviewSummary"]
        d = self.get("details", id=COFFEE_HOUSE["id"]).json()
        self.assertEqual((d["summary"], d["summarySource"]), ("Old-school cafe with filter coffee and dosas.", "google"))
        del answer["generativeSummary"]
        d = self.get("details", id=COFFEE_HOUSE["id"]).json()
        self.assertEqual((d["summary"], d["summarySource"]),
                         ("Cooperative-run coffee house, a landmark since 1957.", "google"))
        del answer["editorialSummary"]
        d = self.get("details", id=COFFEE_HOUSE["id"]).json()
        self.assertEqual((d["summary"], d["summarySource"]), (None, None))

    def test_every_field_may_be_missing(self):
        self.google(details={"id": "ChIJ_bare_place_000001", "photos": "no", "reviews": [None, 3],
                             "currentOpeningHours": "?", "priceRange": {"startPrice": {"units": "x"}},
                             "parkingOptions": [], "location": {"latitude": "28"}, "rating": True, "priceLevel": {}})
        self.assertEqual(self.get("details", id="ChIJ_bare_place_000001").json(), {
            "source": "google", "id": "ChIJ_bare_place_000001", "name": None, "kind": "other", "type": None,
            "lat": None, "lon": None, "address": None, "phone": None, "website": None, "mapsUrl": None, "rating": None,
            "ratings": None, "price": None, "priceText": None, "photos": [], "open": None, "summary": None,
            "summarySource": None, "highlights": [], "reviews": []})
        self.google(details={})
        self.assertEqual(self.get("details", id="ChIJ_asked_for_000001").json()["id"], "ChIJ_asked_for_000001")

    def test_hours_known_only_as_open_or_closed(self):
        self.google(details={"id": COFFEE_HOUSE["id"], "currentOpeningHours": {"openNow": False}})
        self.assertEqual(self.get("details", id=COFFEE_HOUSE["id"]).json()["open"],
                         {"now": False, "today": None, "week": []})

    def test_a_bad_id_is_refused_before_asking(self):
        fake = self.google()
        for pid in (None, "", "short", "has a space in it", "../../etc/passwd", "ChIJ/../../x", "x" * 301,
                    "ChIJ%2F..%2Fx", "ChIJabc?fields=*"):
            r = self.get("details") if pid is None else self.get("details", id=pid)
            self.assertRefused(r, 400, "bad_input")
        self.assertEqual(fake.calls, [])


class FormatTests(unittest.TestCase):
    def test_opening_hours_read_like_the_app(self):
        line = places.hours_line
        self.assertEqual(line("Monday: 7:00 AM – 11:00 PM"), "Monday: 7 am – 11 pm")
        self.assertEqual(line("Tuesday: 12:00 PM – 12:30 AM"), "Tuesday: 12 pm – 12:30 am")
        self.assertEqual(line("Wednesday: 07:00–23:30"), "Wednesday: 7 am – 11:30 pm")  # a 24-hour clock
        self.assertEqual(line("Thursday: Open 24 hours"), "Thursday: Open 24 hours")

    def test_price_ranges(self):
        span = lambda lo=None, hi=None: {k: {"currencyCode": "INR", "units": v} for k, v in
                                         (("startPrice", lo), ("endPrice", hi)) if v is not None}
        self.assertEqual(places.price_text(span("400", "600")), "₹400–600")
        self.assertEqual(places.price_text(span("1000", "2000")), "₹1,000–2,000")
        self.assertEqual(places.price_text(span("2000")), "₹2,000+")
        self.assertEqual(places.price_text(span("150000", "1200000")), "₹1,50,000–12,00,000")
        self.assertEqual(places.price_text({"startPrice": {"currencyCode": "USD", "units": "20"}}), "$20+")
        self.assertIsNone(places.price_text(None))
        self.assertIsNone(places.price_text({}))

    def test_price_levels(self):
        for level, price in (("PRICE_LEVEL_FREE", None), ("PRICE_LEVEL_UNSPECIFIED", None),
                             ("PRICE_LEVEL_INEXPENSIVE", 1), ("PRICE_LEVEL_MODERATE", 2),
                             ("PRICE_LEVEL_EXPENSIVE", 3), ("PRICE_LEVEL_VERY_EXPENSIVE", 4)):
            self.assertEqual(places.price_of({"priceLevel": level}), price, level)

    def test_closing_times(self):
        self.assertEqual(places.local_time("2026-12-10T17:30:00Z", 330), "11 pm")
        self.assertEqual(places.local_time("2026-12-10T18:30:00Z", 330), "12 am")
        self.assertEqual(places.local_time("2026-12-10T06:30:00Z", 330), "12 pm")
        self.assertEqual(places.local_time("2026-12-10T17:30:00Z", 345), "11:15 pm")  # Kathmandu
        self.assertIsNone(places.local_time("soon", 330))

    def test_kinds_from_primary_types(self):
        self.assertEqual(places.kind_of("hindu_temple"), "sights")
        self.assertEqual(places.kind_of("south_indian_restaurant"), "food")
        self.assertEqual(places.kind_of("hotel"), "stays")
        self.assertEqual(places.kind_of("car_wash"), "other")
        self.assertEqual(places.kind_of(None), "other")
        for kind, types in places.KINDS.items():
            for t in types:
                self.assertEqual(places.kind_of(t), kind, t)


# ---- Photos ------------------------------------------------------------------------------------

class PhotoTests(PlacesCase):
    def test_redirects_to_the_photo_and_lets_the_browser_keep_it_an_hour(self):
        fake = self.google()
        r = self.get("photo", name=PHOTO)
        self.assertEqual(r.status_code, 302, r.text)
        self.assertEqual(r.headers["location"], PHOTO_URI)
        self.assertEqual(r.headers["cache-control"], "private, max-age=3600")
        call, = fake.calls
        self.assertEqual(call["method"], "GET")
        self.assertEqual(call["url"], f"https://places.googleapis.com/v1/{PHOTO}/media?maxWidthPx=800&skipHttpRedirect=true")
        self.assertEqual(call["headers"]["x-goog-api-key"], KEY)

    def test_width_is_clamped(self):
        fake = self.google()
        for w, sent in (("50", 100), ("640", 640), ("5000", 1600), ("399.6", 400)):
            self.assertEqual(self.get("photo", name=PHOTO, w=w).status_code, 302, w)
            self.assertIn(f"maxWidthPx={sent}&", fake.calls[-1]["url"])
        self.assertRefused(self.get("photo", name=PHOTO, w="big"), 400, "bad_input")

    def test_only_google_photo_names_are_fetched(self):
        fake = self.google()
        for name in (None, "", "https://evil.example/x.jpg", "places/abc/photos/../../x", "places/abc/photos/x?y=1",
                     "places/abc/photos/x/media", "../places/abc/photos/x", "places/abc/photos/", "places//photos/x",
                     "places/abc/photos/x\n", "PLACES/abc/photos/x", "places/abc/photos/x y", "//evil.example/x",
                     "places/abc/reviews/x", "places/a.b/photos/x", "places/abc/photos/x#y"):
            r = self.get("photo") if name is None else self.get("photo", name=name)
            self.assertRefused(r, 400, "bad_input")
        self.assertEqual(fake.calls, [])

    def test_redirects_only_to_googles_image_servers(self):
        for uri in ("https://evil.example/photo.jpg", "http://lh3.googleusercontent.com/x",
                    "https://googleusercontent.com.evil.example/x", "https://lh3.googleusercontent.com@evil.example/x",
                    "https://user@lh3.googleusercontent.com/x", "https://evil.example/?u=lh3.googleusercontent.com",
                    "https://xgoogleusercontent.com/x", "javascript:alert(1)", "//lh3.googleusercontent.com/x",
                    "https://lh3.googleusercontent.com:8443/x", "https://lh3.googleusercontent.com/x\r\nSet-Cookie: a=b",
                    "", None, 42):
            answer = {"name": PHOTO + "/media"} if uri is None else {"photoUri": uri}
            self.google(photo=answer)
            with self.assertLogs("triptribe", "WARNING"):
                r = self.get("photo", name=PHOTO)
            self.assertRefused(r, 502, "places_down")
            self.assertNotIn("location", r.headers)
            self.assertEqual(r.headers["cache-control"], "no-store")
        for uri in ("https://lh5.googleusercontent.com/p/AF1QipN=w800-h600", "https://lh3.ggpht.com/abc=s800",
                    "https://googleusercontent.com/x"):
            self.google(photo={"photoUri": uri})
            r = self.get("photo", name=PHOTO)
            self.assertEqual((r.status_code, r.headers["location"]), (302, uri))


# ---- Caps, throttle and failures ---------------------------------------------------------------

class CapTests(PlacesCase):
    def test_defaults_and_overrides(self):
        self.assertEqual({b: places.cap(b) for b in places.CAPS}, {"list": 800, "details": 500, "photo": 4000, "free": 5000})
        os.environ.update(PLACES_CAP_LIST="12", PLACES_CAP_DETAILS="nonsense", PLACES_CAP_PHOTO="-4")
        self.assertEqual((places.cap("list"), places.cap("details"), places.cap("photo")), (12, 500, 0))

    def test_a_used_up_bucket_answers_busy_without_asking_google(self):
        os.environ["PLACES_CAP_LIST"] = "2"
        fake = self.google()
        self.assertEqual(self.get("nearby", lat="28.63", lon="77.22", kind="cafes").status_code, 200)
        self.assertEqual(self.get("search", q="India Gate").status_code, 200)
        self.assertRefused(self.get("search", q="Red Fort"), 429, "places_busy")
        self.assertRefused(self.get("nearby", client=TestClient(module.app), lat="28.63", lon="77.22", kind="food"),
                           429, "places_busy")  # a cap for everyone, not per person
        self.assertEqual(len(fake.calls), 2)
        self.assertEqual(self.get("details", id=COFFEE_HOUSE["id"]).status_code, 200)  # its own bucket
        self.assertEqual(self.usage(), {("2026-12-10", "list"): 2, ("2026-12-10", "details"): 1})

    def test_each_bucket_has_its_own_cap(self):
        os.environ.update(PLACES_CAP_DETAILS="1", PLACES_CAP_PHOTO="1")
        self.google()
        self.assertEqual(self.get("details", id=COFFEE_HOUSE["id"]).status_code, 200)
        self.assertRefused(self.get("details", id=COFFEE_HOUSE["id"]), 429, "places_busy")
        self.assertEqual(self.get("photo", name=PHOTO).status_code, 302)
        self.assertRefused(self.get("photo", name=PHOTO), 429, "places_busy")

    def test_caps_count_the_utc_day(self):
        os.environ["PLACES_CAP_LIST"] = "1"
        self.google()
        evening = datetime(2026, 12, 10, 20, 0, tzinfo=timezone.utc)  # already the 11th in India
        with mock.patch.object(places, "utcnow", lambda: evening):
            self.assertEqual(self.get("search", q="India Gate").status_code, 200)
        self.assertRefused(self.get("search", q="India Gate"), 429, "places_busy")  # same UTC day
        with mock.patch.object(places, "utcnow", lambda: evening + timedelta(hours=4)):
            self.assertEqual(self.get("search", q="India Gate").status_code, 200)
        self.assertEqual(self.usage(), {("2026-12-10", "list"): 1, ("2026-12-11", "list"): 1})

    def test_old_days_are_forgotten(self):
        with store.db() as c:
            c.execute("insert into places_usage(day, bucket, n) values(?,?,?)", ("2026-09-01", "list", 9))
            c.execute("insert into places_usage(day, bucket, n) values(?,?,?)", ("2026-12-01", "list", 9))
        self.google()
        self.get("search", q="India Gate")
        self.assertEqual(self.usage(), {("2026-12-01", "list"): 9, ("2026-12-10", "list"): 1})

    def test_each_person_is_throttled(self):
        fake = self.google()
        with mock.patch.dict(util.LIMITS, {"places_nearby": (2, 600)}):
            for kind in ("cafes", "food"):
                self.assertEqual(self.get("nearby", lat="28.63", lon="77.22", kind=kind).status_code, 200)
            self.assertRefused(self.get("nearby", lat="28.63", lon="77.22", kind="stays"), 429, "places_busy")
            other = TestClient(module.app)
            self.assertEqual(self.get("nearby", client=other, lat="28.63", lon="77.22", kind="stays").status_code, 200)
        self.assertEqual(len(fake.calls), 3)
        self.assertEqual(self.usage()[("2026-12-10", "list")], 3)  # the refused one cost nothing


class UpstreamTests(PlacesCase):
    FAILURES = (URLError("down"), socket.timeout("slow"), http_error(500, "Internal error", "INTERNAL"),
                http_error(403, "Places API (New) has not been used in project 1 before or it is disabled.",
                           "PERMISSION_DENIED"),
                http_error(400, f"API key not valid: {KEY}", "INVALID_ARGUMENT"), b"<html>oops</html>", b"[]", b"\xff")

    def requests(self):
        return (lambda: self.get("nearby", lat="28.63", lon="77.22", kind="cafes"),
                lambda: self.get("search", q="India Gate"),
                lambda: self.get("details", id=COFFEE_HOUSE["id"]),
                lambda: self.get("photo", name=PHOTO),
                lambda: self.picks("jaipur-1"))

    def test_google_failing_or_slow_is_a_502(self):
        for failure in self.FAILURES:
            self.google(nearby=failure, text=failure, details=failure, photo=failure)
            for ask in self.requests():
                with self.assertLogs("triptribe", "WARNING") as logs:
                    self.assertRefused(ask(), 502, "places_down")
                self.assertNotIn(KEY, "\n".join(logs.output))

    def test_the_owner_is_told_why_without_the_key(self):
        self.google(text=self.FAILURES[3])
        with self.assertLogs("triptribe", "WARNING") as logs:
            self.get("search", q="India Gate")
        self.assertIn("has not been used", logs.output[0])
        self.google(text=self.FAILURES[4])
        with self.assertLogs("triptribe", "WARNING") as logs:
            self.get("search", q="India Gate")
        self.assertIn("API key not valid: [key]", logs.output[0])

    def test_googles_own_quota_is_busy_not_down(self):
        busy = http_error(429, "Quota exceeded for quota metric 'SearchTextRequest'", "RESOURCE_EXHAUSTED")
        self.google(nearby=busy, text=busy, details=busy, photo=busy)
        for ask in self.requests():
            with self.assertLogs("triptribe", "WARNING"):
                self.assertRefused(ask(), 429, "places_busy")

    def test_a_failure_is_not_remembered(self):
        fake = self.google(text=URLError("down"))
        with self.assertLogs("triptribe", "WARNING"):
            self.assertEqual(self.get("search", q="India Gate").status_code, 502)
        fake.answers["text"] = LIST_ANSWER
        self.assertEqual(self.get("search", q="India Gate").status_code, 200)


# ---- Catalogue picks ---------------------------------------------------------------------------

def near(key, north_metres, pid, name="Somewhere"):
    """A Text Search result north of a catalogue place by about this many metres."""
    p = CATALOGUE[key]
    return {"id": pid, "displayName": {"text": name}, "location": {"latitude": p["lat"] + north_metres / 111195,
                                                                     "longitude": p["lon"]}}


TEXT_ANSWERS = {
    "Hawa Mahal, Jaipur": {"places": [near("jaipur-1", 780, "ChIJ_hawa_mahal_road01", "Hawa Mahal Road"),
                                      near("jaipur-1", 55, "ChIJ_hawa_mahal_000001", "Hawa Mahal"),
                                      near("jaipur-1", 330, "ChIJ_hawa_mahal_view01", "Hawa Mahal Viewpoint"),
                                      {"id": "bad id!", "location": {"latitude": 26.9239, "longitude": 75.8267}}]},
    "City Palace, Jaipur": {"places": [near("jaipur-2", 1100, "ChIJ_city_palace_far01")]},  # too far to be it
    "Jantar Mantar, Jaipur": {"places": [near("jaipur-3", 10, "ChIJ_jantar_mantar_001")]},
}


def pick_photo(pid):
    return f"places/{pid}/photos/AXCi2Q_{pid[-2:]}"


def pick_details(call):
    pid = urlparse(call["url"]).path.split("/")[-1]
    return {"id": pid, "photos": [{"name": pick_photo(pid), "widthPx": 800, "heightPx": 600,
                                   "authorAttributions": [{"displayName": "Meera", "uri": "https://maps.google.com/c/9"}]}]}


class PicksTests(PlacesCase):
    def google(self, **answers):
        return super().google(**dict(dict(text=lambda call: TEXT_ANSWERS[call["body"]["textQuery"]],
                                          details=pick_details), **answers))

    def links(self):
        with store.db() as c:
            return {row["key"]: row["google_id"] for row in c.execute("select * from place_links")}

    def test_links_catalogue_places_to_the_nearest_google_place(self):
        fake = self.google()
        r = self.picks("jaipur-1", "jaipur-2")
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json(), {"picks": {
            "jaipur-1": {"id": "ChIJ_hawa_mahal_000001", "photo": {
                "url": "/api/places/photo?place=jaipur-1&w=800",
                "width": 800, "height": 600, "author": {"name": "Meera", "uri": "https://maps.google.com/c/9"}}},
            "jaipur-2": {"id": None, "photo": None}}})
        searches = sorted(fake.asked("text"), key=lambda c: c["body"]["textQuery"])
        self.assertEqual([c["body"] for c in searches], [
            {"textQuery": "City Palace, Jaipur", "pageSize": 5, "languageCode": "en", "regionCode": "in",
             "locationBias": {"circle": {"center": {"latitude": 26.9258, "longitude": 75.8237}, "radius": 300.0}}},
            {"textQuery": "Hawa Mahal, Jaipur", "pageSize": 5, "languageCode": "en", "regionCode": "in",
             "locationBias": {"circle": {"center": {"latitude": 26.9239, "longitude": 75.8267}, "radius": 300.0}}}])
        for call in searches:
            self.assertEqual(call["headers"]["x-goog-fieldmask"], "places.id,places.displayName,places.location")
        photo_call, = fake.asked("details")  # the check for photos, reused for the photo
        self.assertEqual(photo_call["url"], "https://places.googleapis.com/v1/places/ChIJ_hawa_mahal_000001"
                                            "?languageCode=en&regionCode=in")
        self.assertEqual(photo_call["headers"]["x-goog-fieldmask"], "id,photos")
        self.assertEqual(self.links(), {"jaipur-1": "ChIJ_hawa_mahal_000001", "jaipur-2": None})
        self.assertEqual(self.usage(), {("2026-12-10", "free"): 3})

    def test_stored_links_are_reused(self):
        fake = self.google()
        self.picks("jaipur-1", "jaipur-2", "jaipur-3")
        self.assertEqual(len(fake.asked("text")), 3)
        again = self.picks("jaipur-3", "jaipur-1", "jaipur-2", client=TestClient(module.app)).json()["picks"]
        self.assertEqual(len(fake.asked("text")), 3)  # no new searches, for anyone
        self.assertEqual(len(fake.asked("details")), 4)  # photos are asked for each time: they can't be kept
        self.assertEqual(list(again), ["jaipur-3", "jaipur-1", "jaipur-2"])
        self.assertEqual(again["jaipur-3"]["id"], "ChIJ_jantar_mantar_001")
        self.assertEqual(again["jaipur-2"], {"id": None, "photo": None})

    def test_a_place_google_lacked_is_looked_up_again_after_thirty_days(self):
        fake = self.google()
        self.picks("jaipur-2")
        day = 86400 * 1_000_000
        with store.db() as c:
            c.execute("update place_links set checked_at=?", (util.now_us() - 29 * day,))
        self.picks("jaipur-2")
        self.assertEqual(len(fake.asked("text")), 1)
        with store.db() as c:
            c.execute("update place_links set checked_at=?", (util.now_us() - 31 * day,))
        fake.answers["text"] = {"places": [near("jaipur-2", 40, "ChIJ_city_palace_0001")]}
        self.assertEqual(self.picks("jaipur-2").json()["picks"]["jaipur-2"]["id"], "ChIJ_city_palace_0001")
        self.assertEqual(len(fake.asked("text")), 2)
        self.assertEqual(self.links(), {"jaipur-2": "ChIJ_city_palace_0001"})

    def test_past_the_free_cap_what_is_stored_comes_back_without_photos(self):
        with store.db() as c:
            c.execute("insert into place_links(key, google_id, checked_at) values(?,?,?)",
                      ("jaipur-1", "ChIJ_hawa_mahal_000001", util.now_us()))
        os.environ["PLACES_CAP_FREE"] = "0"
        fake = self.google()
        self.assertEqual(self.picks("jaipur-1", "jaipur-2").json(), {"picks": {
            "jaipur-1": {"id": "ChIJ_hawa_mahal_000001", "photo": None}, "jaipur-2": {"id": None, "photo": None}}})
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.links(), {"jaipur-1": "ChIJ_hawa_mahal_000001"})  # jaipur-2 waits for room
        os.environ["PLACES_CAP_FREE"] = "2"  # one search and one photo
        got = self.picks("jaipur-1", "jaipur-3").json()["picks"]
        self.assertEqual(len(fake.calls), 2)
        self.assertEqual(sum(1 for v in got.values() if v["photo"]), 1)
        self.assertEqual(got["jaipur-3"]["id"], "ChIJ_jantar_mantar_001")

    def test_only_catalogue_places_are_linked(self):
        fake = self.google()
        r = self.picks("not-a-place", "jaipur-99")
        self.assertEqual(r.json(), {"picks": {"not-a-place": {"id": None, "photo": None},
                                              "jaipur-99": {"id": None, "photo": None}}})
        self.assertEqual(fake.calls, [])
        self.assertEqual(self.links(), {})
        self.assertEqual(self.picks().json(), {"picks": {}})

    def test_the_catalogue_says_where_a_place_is_not_the_request(self):
        fake = self.google()
        self.client.post("/api/places/picks", json={"items": [
            {"key": "jaipur-1", "name": "Somewhere else", "lat": 19.07, "lon": 72.87}]})
        self.assertEqual(fake.asked("text")[0]["body"]["textQuery"], "Hawa Mahal, Jaipur")

    def test_a_place_google_no_longer_knows_is_unlinked(self):
        fake = self.google()
        self.picks("jaipur-1")
        fake.answers["details"] = http_error(404, "Not found", "NOT_FOUND")
        self.assertEqual(self.picks("jaipur-1").json(), {"picks": {"jaipur-1": {"id": None, "photo": None}}})
        self.assertEqual(self.links(), {})
        fake.answers["details"] = pick_details
        self.assertEqual(self.picks("jaipur-1").json()["picks"]["jaipur-1"]["id"], "ChIJ_hawa_mahal_000001")
        self.assertEqual(len(fake.asked("text")), 2)

    def test_bad_input_is_refused(self):
        fake = self.google()
        post = lambda body: self.client.post("/api/places/picks", json=body)
        for body in (None, [], {"items": "jaipur-1"}, {"items": [{"name": "Hawa Mahal"}]}, {"items": ["jaipur-1"]},
                     {"items": [{"key": ""}]}, {"items": [{"key": 7}]}, {"items": [{"key": "x" * 101}]},
                     {"items": [{"key": f"k{i}"} for i in range(21)]}):
            self.assertRefused(post(body), 400, "bad_input")
        self.assertRefused(self.client.post("/api/places/picks", content=b"{", headers={"content-type": "application/json"}),
                           400, "bad_input")
        self.assertEqual(fake.calls, [])
        self.assertEqual(post({"items": [{"key": f"k{i}"} for i in range(20)]}).status_code, 200)

    def test_each_person_is_throttled(self):
        self.google()
        with mock.patch.dict(util.LIMITS, {"places_picks": (1, 600)}):
            self.assertEqual(self.picks("jaipur-1").status_code, 200)
            self.assertRefused(self.picks("jaipur-1"), 429, "places_busy")


class NothingKeptTests(PlacesCase):
    def test_only_place_ids_are_kept(self):
        self.google(text=lambda call: TEXT_ANSWERS.get(call["body"]["textQuery"], LIST_ANSWER))
        self.get("nearby", lat="28.63", lon="77.22", kind="cafes")
        self.get("search", q="coffee")
        self.get("details", id=COFFEE_HOUSE["id"])
        self.get("photo", name=PHOTO)
        self.picks("jaipur-1", "jaipur-3")
        kept = []
        for table in list(store.TABLES) + ["geo_cache"]:
            try:
                with store.db() as c:
                    kept += [json.dumps(list(row.values()), ensure_ascii=False) for row in c.execute(f"select * from {table}")]
            except Exception:
                pass  # geo_cache is made on first use
        kept = "\n".join(kept)
        for said in ("Indian Coffee House", "Connaught Place", "filter coffee", "AXCi2Q", PHOTO_URI, "Hawa Mahal",
                     "Meera", "011 2341 2345", "Cafe"):
            self.assertNotIn(said, kept)
        self.assertIn("ChIJ_hawa_mahal_000001", kept)


if __name__ == "__main__":
    unittest.main()


# ---- Fixed photo links: one link per photo that never changes, so the browser can keep it -------

class FixedPhotoTests(PlacesCase):
    def google(self, **answers):
        return super().google(**dict(dict(text=lambda call: TEXT_ANSWERS[call["body"]["textQuery"]],
                                          details=pick_details), **answers))

    def test_a_catalogue_place_has_one_fixed_link_that_the_browser_keeps_a_day(self):
        fake = self.google()
        r = self.get("photo", place="jaipur-1", w="400")
        self.assertEqual(r.status_code, 302, r.text)
        self.assertEqual(r.headers["location"], PHOTO_URI)
        self.assertEqual(r.headers["cache-control"], "private, max-age=86400")  # as long as Google lets it keep the image
        self.assertEqual([c["what"] for c in fake.calls], ["text", "details", "photo"])  # the check is reused
        self.assertEqual(fake.asked("details")[0]["headers"]["x-goog-fieldmask"], "id,photos")  # the free SKU
        self.assertEqual(fake.asked("photo")[0]["url"], "https://places.googleapis.com/v1/"
                         + pick_photo("ChIJ_hawa_mahal_000001") + "/media?maxWidthPx=400&skipHttpRedirect=true")
        again = self.get("photo", place="jaipur-1", w="400", client=TestClient(module.app, follow_redirects=False))
        self.assertEqual(again.headers["location"], PHOTO_URI)
        self.assertEqual(len(fake.asked("text")), 1)  # the link to Google is kept; the search is never repeated
        self.assertEqual(self.picks("jaipur-1").json()["picks"]["jaipur-1"]["photo"]["url"], "/api/places/photo?place=jaipur-1&w=800")

    def test_a_place_with_no_photo_of_its_own_gets_the_no_photo_picture_never_another_photo(self):
        fake = self.google()
        r = self.get("photo", place="jaipur-2")  # Google has no match near enough
        self.assertEqual((r.status_code, r.headers["location"]), (302, places.NO_PHOTO))
        self.assertEqual(r.headers["cache-control"], "private, max-age=3600")  # it may have one tomorrow
        fake.answers["details"] = lambda call: {"id": "ChIJ_jantar_mantar_001"}  # linked, but without photos
        r = self.get("photo", place="jaipur-3")
        self.assertEqual(r.headers["location"], places.NO_PHOTO)
        self.assertEqual(fake.asked("photo"), [])
        self.assertTrue(places.NO_PHOTO.startswith("/") and not places.NO_PHOTO.startswith("//"))

    def test_google_places_and_their_galleries_have_fixed_links_by_place_and_number(self):
        fake = self.google(details=details_answer())
        r = self.get("photo", id=COFFEE_HOUSE["id"], n="1", w="1200")
        self.assertEqual((r.status_code, r.headers["location"]), (302, PHOTO_URI))
        self.assertEqual(r.headers["cache-control"], "private, max-age=86400")
        details, = fake.asked("details")
        self.assertEqual(details["headers"]["x-goog-fieldmask"], "id,photos")
        # number 1 counts Google's photos only: the odd one out at index 1 is skipped, as in the gallery
        self.assertIn("/v1/places/ChIJV1KuKyb9DDkRiEOR5pkSzUM/photos/P1/media?maxWidthPx=1200&", fake.asked("photo")[0]["url"])
        self.assertEqual(self.get("photo", id=COFFEE_HOUSE["id"]).status_code, 302)  # no number: the first
        self.assertIn("/photos/P0/media?maxWidthPx=800&", fake.asked("photo")[-1]["url"])
        fake.answers["details"] = pick_details  # one photo only
        r = self.get("photo", id="ChIJ_jantar_mantar_001", n="3")
        self.assertEqual((r.status_code, r.headers["location"]), (302, places.NO_PHOTO))
        self.assertEqual(len(fake.asked("photo")), 2)

    def test_a_google_place_that_is_gone_shows_the_no_photo_picture(self):
        self.google(details=http_error(404, "Not found", "NOT_FOUND"))
        r = self.get("photo", id=COFFEE_HOUSE["id"])
        self.assertEqual((r.status_code, r.headers["location"]), (302, places.NO_PHOTO))

    def test_exactly_one_well_formed_way_of_naming_the_photo(self):
        fake = self.google()
        for params in ({}, dict(place="jaipur-1", id=COFFEE_HOUSE["id"]), dict(name=PHOTO, place="jaipur-1"),
                       dict(place="not-a-place"), dict(place=""), dict(id="bad id!"), dict(id=COFFEE_HOUSE["id"], n="-1"),
                       dict(id=COFFEE_HOUSE["id"], n="x"), dict(id=COFFEE_HOUSE["id"], n="10"), dict(place="jaipur-1", n="1")):
            self.assertRefused(self.get("photo", **params), 400, "bad_input")
        self.assertEqual(fake.calls, [])

    def test_without_a_key_fixed_links_are_off_too(self):
        os.environ.pop("GOOGLE_PLACES_KEY")
        fake = self.google()
        for params in (dict(place="jaipur-1"), dict(id=COFFEE_HOUSE["id"])):
            self.assertRefused(self.get("photo", **params), 503, "places_off")
        self.assertEqual(fake.calls, [])

    def test_past_the_free_cap_the_no_photo_picture_is_not_kept(self):
        os.environ["PLACES_CAP_FREE"] = "0"
        fake = self.google()
        for params in (dict(place="jaipur-1"), dict(id=COFFEE_HOUSE["id"])):
            r = self.get("photo", **params)
            self.assertEqual((r.status_code, r.headers["location"]), (302, places.NO_PHOTO))
            self.assertEqual(r.headers["cache-control"], "no-store")  # ask again next time
        self.assertEqual(fake.calls, [])


# ---- Matching a catalogue place to the Google place that shows it ------------------------------

BARE = ("ChIJ_bada_bazar_area01", "ChIJ_hawa_mahal_000001")  # Google places without photos, in these tests


def photo_details(bare=BARE):
    return lambda call: {"id": urlparse(call["url"]).path.split("/")[-1]} if urlparse(call["url"]).path.split("/")[-1] in bare \
        else pick_details(call)


class MatchTests(PlacesCase):
    def google(self, **answers):
        texts = dict(TEXT_ANSWERS, **{
            "Bada Bazaar, Udaipur": {"places": [near("udaipur-5", 239, "ChIJ_bada_bazar_area01", "Bada Bazar")]},
            "Bada Bazaar market, Udaipur": {"places": [near("udaipur-5", 494, "ChIJ_bada_bazaar_mkt01", "Bada Bazaar"),
                                                       near("udaipur-5", 239, "ChIJ_bada_bazar_area01", "Bada Bazar")]}})
        return super().google(**dict(dict(text=lambda call: texts[call["body"]["textQuery"]], details=photo_details()), **answers))

    def link(self, k):
        with store.db() as c:
            row = c.execute("select google_id from place_links where key=?", (k,)).fetchone()
        return row and row["google_id"]

    def test_a_market_named_after_its_area_is_found_by_asking_for_the_market(self):
        self.assertEqual(CATALOGUE["udaipur-5"]["tag"], "Shopping")
        fake = self.google()
        r = self.get("photo", place="udaipur-5")
        self.assertEqual((r.status_code, r.headers["location"]), (302, PHOTO_URI))
        self.assertEqual([c["body"]["textQuery"] for c in fake.asked("text")], ["Bada Bazaar, Udaipur", "Bada Bazaar market, Udaipur"])
        self.assertEqual(self.link("udaipur-5"), "ChIJ_bada_bazaar_mkt01")

    def test_the_nearest_match_with_photos_wins(self):
        fake = self.google()
        self.get("photo", place="jaipur-1")  # Hawa Mahal: the nearest match (55 m) has no photos here; the next (330 m) has
        self.assertEqual(self.link("jaipur-1"), "ChIJ_hawa_mahal_view01")
        self.assertEqual(len(fake.asked("text")), 1)  # a heritage place: no second search

    def test_with_no_photos_anywhere_the_nearest_match_is_kept(self):
        self.google(details=lambda call: {"id": urlparse(call["url"]).path.split("/")[-1]})
        r = self.get("photo", place="jaipur-1")
        self.assertEqual(r.headers["location"], places.NO_PHOTO)
        self.assertEqual(self.link("jaipur-1"), "ChIJ_hawa_mahal_000001")

    def test_a_place_linked_to_a_match_without_photos_is_matched_again_after_a_day(self):
        hour = 3600 * 1_000_000
        with store.db() as c:
            c.execute("insert into place_links(key, google_id, checked_at) values(?,?,?)",
                      ("udaipur-5", "ChIJ_bada_bazar_area01", util.now_us() - 2 * hour))
        fake = self.google()
        self.assertEqual(self.get("photo", place="udaipur-5").headers["location"], places.NO_PHOTO)
        self.assertEqual(fake.asked("text"), [])  # matched two hours ago: not yet
        with store.db() as c:
            c.execute("update place_links set checked_at=?", (util.now_us() - 25 * hour,))
        r = self.get("photo", place="udaipur-5")
        self.assertEqual(r.headers["location"], PHOTO_URI)
        self.assertEqual(self.link("udaipur-5"), "ChIJ_bada_bazaar_mkt01")
        self.assertEqual(self.picks("udaipur-5").json()["picks"]["udaipur-5"]["id"], "ChIJ_bada_bazaar_mkt01")


class SpreadOutPlaceTests(PlacesCase):
    """A district or a promenade is spread out: Google's pin for it can be well away from ours."""

    def answer(self, *found):
        return self.google(text=lambda call: {"places": list(found)}, details=photo_details(bare=()))

    def link(self, k):
        with store.db() as c:
            row = c.execute("select google_id from place_links where key=?", (k,)).fetchone()
        return row and row["google_id"]

    def test_the_same_name_counts_further_away(self):
        self.assertEqual(CATALOGUE["delhi-5"]["name"], "Lodhi Art District")
        self.answer(near("delhi-5", 536, "ChIJ_lodhi_art_distr01", "Lodhi Art District"))
        self.get("photo", place="delhi-5")
        self.assertEqual(self.link("delhi-5"), "ChIJ_lodhi_art_distr01")

    def test_every_word_of_our_name_in_theirs_counts(self):
        self.assertEqual(CATALOGUE["panaji-2"]["name"], "Mandovi promenade")
        self.answer(near("panaji-2", 1920, "ChIJ_mandovi_prom_0001", "Mandovi Riverfront Promenade"))
        self.get("photo", place="panaji-2")
        self.assertEqual(self.link("panaji-2"), "ChIJ_mandovi_prom_0001")

    def test_another_name_still_has_to_be_close(self):
        self.answer(near("delhi-5", 536, "ChIJ_khan_market_0001", "Khan Market"))
        self.get("photo", place="delhi-5")
        self.assertIsNone(self.link("delhi-5"))

    def test_even_the_same_name_is_not_taken_from_across_town(self):
        self.answer(near("panaji-2", 2600, "ChIJ_mandovi_prom_0002", "Mandovi promenade"))
        self.get("photo", place="panaji-2")
        self.assertIsNone(self.link("panaji-2"))
