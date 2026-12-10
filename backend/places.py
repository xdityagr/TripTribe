"""Places from Google for the map: a thin, safe proxy to Places API (New).

GET  /api/places/config                        {"enabled", "mapsKey", "mapId"}: whether places are on, and the browser
                                               key for the Maps JavaScript base map. Never refused.
GET  /api/places/nearby?lat=&lon=&kind=&radius= popular places of one kind around a point in India.
GET  /api/places/search?q=&lat=&lon=           places by name, biased towards the map centre.
GET  /api/places/details?id=                   one place in full: hours, contact, photos, summary, reviews.
GET  /api/places/photo?place=|id=&n=|name=&w=  a 302 to the photo on Google's image servers: a catalogue
                                               place's first photo, a Google place's nth (0-9), or a named one.
POST /api/places/picks {"items": [...]}        Google ids and a photo for our own catalogue places.

Google's terms let us keep place IDs and nothing else, so no answer from Google is stored or cached
here. Photos are linked by place (place= or id=&n=), never by Google's photo names, which change on every
answer: one link per photo that never changes lets the browser keep its own copy of the redirect for a
day, as long as Google lets it keep the image. A place without a photo of its own is sent to NO_PHOTO,
never to another place's or its city's photo. Spending
has a daily cap per bucket (list, details, photo, free) counted in the database for every server
instance, and each person is throttled. Keys come from the environment, or from .env when running
locally, and are never logged. Only the browser key, which is made for browsers, leaves the server.

Every refusal is JSON {"error": code, "detail": a sentence}: places_off (503, no server key),
places_busy (429, a cap or the throttle), places_down (502, Google failed or was slow) and
bad_input (400).
"""
import json
import logging
import math
import os
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request as Outbound, urlopen
from fastapi import APIRouter, Body, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.routing import APIRoute
from starlette.exceptions import HTTPException
from . import store
from .catalog import PLACES as CATALOGUE
from .geo import in_india, number, text
from .util import LIMITS, ROOT, fail, marks, now_us, on_vercel, throttle

API = "https://places.googleapis.com/v1/"
NEARBY = API + "places:searchNearby"
TEXT_SEARCH = API + "places:searchText"
AGENT = "TripTribe/1.0"
TIMEOUT = 10  # seconds: about how long we wait for Google
MAX_BYTES = 2_000_000
LANGUAGE = {"languageCode": "en", "regionCode": "in"}
LANGUAGE_QUERY = "languageCode=en&regionCode=in"

LIST_MASK = ",".join("places." + f for f in (
    "id", "displayName", "primaryType", "primaryTypeDisplayName", "location", "rating", "userRatingCount",
    "priceLevel", "currentOpeningHours.openNow", "currentOpeningHours.nextCloseTime", "utcOffsetMinutes",
    "shortFormattedAddress", "photos"))
DETAILS_MASK = ",".join((
    "id", "displayName", "primaryType", "primaryTypeDisplayName", "location", "rating", "userRatingCount",
    "priceLevel", "priceRange", "currentOpeningHours", "regularOpeningHours", "utcOffsetMinutes",
    "nationalPhoneNumber", "websiteUri", "googleMapsUri", "shortFormattedAddress", "photos", "editorialSummary",
    "generativeSummary", "reviewSummary", "reviews", "dineIn", "takeout", "delivery", "servesVegetarianFood",
    "outdoorSeating", "reservable", "goodForGroups", "allowsDogs", "restroom", "accessibilityOptions",
    "parkingOptions"))
PICK_MASK = "places.id,places.displayName,places.location"
PICK_PHOTO_MASK = "id,photos"  # Place Details, IDs only: the free SKU

PLACE_ID = re.compile(r"[A-Za-z0-9_-]{8,300}")
PHOTO_NAME = re.compile(r"places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+")
PHOTO_HOSTS = ("googleusercontent.com", "ggpht.com")

# Long-standing Table A types only, so Google never refuses the request.
KINDS = {
    "sights": ["tourist_attraction", "museum", "art_gallery", "hindu_temple", "historical_landmark"],
    "food": ["restaurant"],
    "cafes": ["cafe", "coffee_shop", "bakery"],
    "stays": ["lodging"],
    "nature": ["park", "national_park", "hiking_area"],
    "shopping": ["shopping_mall", "book_store", "clothing_store", "jewelry_store"],
    "transit": ["train_station", "subway_station", "bus_station", "airport"],
    "essentials": ["atm", "pharmacy", "hospital"],
}
# A result's primaryType back to one of our kinds. A place matches a kind by any of its types, so its
# primary type is often a near neighbour ("indian_restaurant", "hotel"): those are listed too.
KIND_OF = {t: kind for kind, types in KINDS.items() for t in types}
for _kind, _types in {
    "sights": "monument historical_place cultural_landmark place_of_worship church mosque synagogue zoo aquarium "
              "amusement_park planetarium observation_deck visitor_center cultural_center",
    "food": "meal_takeaway meal_delivery food_court diner",
    "cafes": "tea_house dessert_shop ice_cream_shop juice_shop donut_shop confectionery",
    "stays": "hotel hostel guest_house motel resort_hotel bed_and_breakfast inn extended_stay_hotel cottage "
             "farmstay campground",
    "nature": "garden botanical_garden beach state_park nature_preserve wildlife_park wildlife_refuge",
    "shopping": "market gift_shop department_store shoe_store store supermarket grocery_store convenience_store",
    "transit": "transit_station light_rail_station bus_stop ferry_terminal international_airport taxi_stand",
    "essentials": "drugstore bank doctor gas_station public_bathroom police",
}.items():
    KIND_OF.update(dict.fromkeys(_types.split(), _kind))

PRICES = {"PRICE_LEVEL_INEXPENSIVE": 1, "PRICE_LEVEL_MODERATE": 2, "PRICE_LEVEL_EXPENSIVE": 3,
          "PRICE_LEVEL_VERY_EXPENSIVE": 4}
CURRENCIES = {"INR": "₹", "USD": "$", "EUR": "€", "GBP": "£"}
HIGHLIGHTS = (("dineIn", "Dine-in"), ("takeout", "Takeaway"), ("delivery", "Delivery"),
              ("servesVegetarianFood", "Pure veg options"), ("outdoorSeating", "Outdoor seating"),
              ("reservable", "Reservations"), ("goodForGroups", "Good for groups"), ("allowsDogs", "Dog friendly"),
              ("restroom", "Restroom"))
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
INDIA_OFFSET = 330  # minutes ahead of UTC

# Daily caps on calls to Google, per bucket, for the UTC day. PLACES_CAP_<BUCKET> overrides each one.
CAPS = {"list": 800, "details": 500, "photo": 4000, "free": 5000}
KEEP_DAYS = 40  # how long a day's counts stay in the database
RETRY_NULL = 30 * 86400 * 1_000_000  # a catalogue place Google didn't have is looked up again after this
RETRY_BARE = 86400 * 1_000_000  # one linked to a match without photos, after this
LINK_REACH = 500  # metres: the furthest a Google place may be from our catalogue place to count as it
NAME_REACH = 2500  # metres: as far, for one carrying every word of our name (a district, a promenade)
MAX_PICKS = 20
WORKERS = 6
LIMITS.update(places_nearby=(40, 600), places_search=(60, 600), places_details=(60, 600),
              places_photo=(400, 600), places_picks=(20, 600))

ERRORS = {400: "bad_input", 429: "places_busy", 502: "places_down", 503: "places_off"}
OFF = "Places from Google aren't switched on here yet."
BUSY = "Places are busy right now. Try again in a little while."
DOWN = "Couldn't reach Google just now. Try again in a moment."

SETTINGS = ("GOOGLE_PLACES_KEY", "GOOGLE_MAPS_BROWSER_KEY", "GOOGLE_MAPS_API_KEY", "GOOGLE_MAPS_MAP_ID") + tuple(
    "PLACES_CAP_" + bucket.upper() for bucket in CAPS)
log = logging.getLogger("triptribe")


class PlacesRoute(APIRoute):
    """Every refusal from this router is JSON {"error": code, "detail": sentence}."""
    def get_route_handler(self):
        handle = super().get_route_handler()

        async def answer(request):
            try:
                return await handle(request)
            except RequestValidationError:  # only picks takes a body; config, which needs no key, takes nothing
                return refusal(503, OFF) if not server_key() else refusal(400, "Send the request as JSON.")
            except HTTPException as e:
                if e.status_code not in ERRORS:
                    raise
                return refusal(e.status_code, e.detail)
        return answer


def refusal(status, detail):
    return JSONResponse({"error": ERRORS[status], "detail": detail}, status)


router = APIRouter(route_class=PlacesRoute)


# ---- Settings ----------------------------------------------------------------------------------

_dotenv = None  # this module's settings from .env, read once (local runs only)


def setting(name):
    """A setting from the environment, else (not on Vercel) from .env in the project folder."""
    value = os.getenv(name)
    if value is None and not on_vercel():
        global _dotenv
        if _dotenv is None:
            _dotenv = read_dotenv(ROOT / ".env")
        value = _dotenv.get(name)
    return (value or "").strip() or None


def read_dotenv(path):
    """NAME=value lines from a .env file, for this module's settings only."""
    found = {}
    try:
        lines = path.read_text(encoding="utf-8-sig").splitlines()  # Notepad may start it with a BOM
    except (OSError, UnicodeDecodeError):
        return found
    for line in lines:
        line = line.strip()
        if line.startswith("export "):
            line = line[len("export "):]
        name, equals, value = line.partition("=")
        name, value = name.strip(), value.strip()
        if not equals or name not in SETTINGS:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        else:
            value = value.split(" #")[0].strip()
        found[name] = value
    return found


def server_key():
    return setting("GOOGLE_PLACES_KEY") or setting("GOOGLE_MAPS_API_KEY")


def browser_key():
    return setting("GOOGLE_MAPS_BROWSER_KEY") or setting("GOOGLE_MAPS_API_KEY")


def need_key():
    key = server_key()
    if not key:
        fail(OFF, 503)
    return key


def cap(bucket):
    raw = setting("PLACES_CAP_" + bucket.upper())
    try:
        return max(0, int(raw)) if raw is not None else CAPS[bucket]
    except ValueError:
        return CAPS[bucket]


# ---- Daily caps and the per-person throttle ------------------------------------------------------

def utcnow():
    return datetime.now(timezone.utc)


def spend(bucket, want=1):
    """Take up to `want` calls from today's cap (UTC) for bucket. Returns how many were granted."""
    today = utcnow().date()
    day, oldest = today.isoformat(), (today - timedelta(days=KEEP_DAYS)).isoformat()
    limit = cap(bucket)
    with store.db() as c:
        if c.execute("insert into places_usage(day, bucket, n) values(?,?,0) on conflict(day, bucket) do nothing",
                     (day, bucket)).rowcount:
            c.execute("delete from places_usage where day<?", (oldest,))  # a new day: forget the oldest
        used = c.execute("select n from places_usage where day=? and bucket=?" + c.lock, (day, bucket)).fetchone()["n"]
        granted = max(0, min(want, limit - used))
        if granted:
            c.execute("update places_usage set n=n+? where day=? and bucket=?", (granted, day, bucket))
    return granted


def take(bucket):
    """One call from today's cap for bucket, or a 429 when it's used up."""
    if not spend(bucket):
        fail(BUSY, 429)


def per_person(r, kind):
    with store.db() as c:
        throttle(c, r.state.user, kind)


# ---- Google ------------------------------------------------------------------------------------

def google(url, key, mask=None, body=None, missing_ok=False):
    """One request to Places API (New). Google failing or slow is a 502; Google's own quota a 429.
    With missing_ok, a place Google doesn't know (404) is None."""
    headers = {"User-Agent": AGENT, "Accept": "application/json", "X-Goog-Api-Key": key}
    if mask:
        headers["X-Goog-FieldMask"] = mask
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = Outbound(url, data=data, headers=headers, method="POST" if data is not None else "GET")
    what = urlsplit(url).path[len("/v1/"):]
    try:
        with urlopen(request, timeout=TIMEOUT) as response:
            answer = json.loads(response.read(MAX_BYTES).decode("utf-8"))
    except HTTPError as e:
        if e.code == 404 and missing_ok:
            return None
        complain(what, key, e.code, said(e))
        fail(BUSY if e.code == 429 else DOWN, 429 if e.code == 429 else 502)
    except (URLError, OSError, UnicodeDecodeError, ValueError) as e:  # unreachable, timed out, not JSON
        complain(what, key, type(e).__name__, str(e))
        fail(DOWN, 502)
    if not isinstance(answer, dict):
        complain(what, key, "answer", "not a JSON object")
        fail(DOWN, 502)
    return answer


def said(error):
    """What Google said when it refused, for the log."""
    try:
        return dig(json.loads(error.read(4000).decode("utf-8")), "error", "message") or error.reason
    except Exception:
        return getattr(error, "reason", "")


def complain(what, key, code, message):
    """Log a failed call for the owner (an API not enabled, a key restricted wrongly), never the key."""
    log.warning("Google Places %s failed: %s %s", what[:80], code, str(message).replace(key, "[key]")[:300])


# ---- Reading Google's answers: any field may be missing ---------------------------------------

def dig(value, *path):
    for step in path:
        if not isinstance(value, dict):
            return None
        value = value.get(step)
    return value


def real(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) else None


def count(value):
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else None


def flag(value):
    return value if isinstance(value, bool) else None


def items(value):
    return value if isinstance(value, list) else []


def link(value):
    """An http(s) address, or None. Google writes some as //host/path."""
    if not isinstance(value, str) or len(value) > 2000:
        return None
    value = value.strip()
    if value.startswith("//"):
        value = "https:" + value
    try:
        parts = urlsplit(value)
    except ValueError:
        return None
    return value if parts.scheme in ("http", "https") and parts.hostname else None


def kind_of(primary, fallback="other"):
    if not isinstance(primary, str):
        return fallback
    if primary in KIND_OF:
        return KIND_OF[primary]
    return "food" if primary.endswith("_restaurant") else fallback


def utc_offset(p):
    minutes = p.get("utcOffsetMinutes")
    ok = isinstance(minutes, int) and not isinstance(minutes, bool) and abs(minutes) <= 18 * 60
    return minutes if ok else INDIA_OFFSET


def clock(hour, minute, meridiem=None):
    """7 am, 11:30 pm. Without a meridiem the hour is on the 24-hour clock."""
    if meridiem is None:
        meridiem, hour = ("am" if hour < 12 else "pm"), hour % 12 or 12
    return f"{hour}{'' if minute == 0 else f':{minute:02d}'} {meridiem}"


def local_time(stamp, offset):
    """"11 pm" for an RFC 3339 time, in the place's own time."""
    if not isinstance(stamp, str) or len(stamp) > 40:
        return None
    try:
        at = datetime.fromisoformat(re.sub(r"\.\d+", "", stamp).replace("Z", "+00:00"))
    except ValueError:
        return None
    if at.tzinfo is None:
        at = at.replace(tzinfo=timezone.utc)
    at = at.astimezone(timezone(timedelta(minutes=offset)))
    return clock(at.hour, at.minute)


TIME = re.compile(r"\b(\d{1,2}):(\d{2})(?:\s*([AaPp])\.?[Mm]\.?)?")
MERIDIEM = re.compile(r"\d\s*[AaPp]\.?[Mm]\b")


def hours_line(line):
    """Google's "Monday: 7:00 AM – 11:00 PM" (with narrow spaces) as "Monday: 7 am – 11 pm"."""
    line = " ".join(line.replace(" ", " ").replace(" ", " ").replace("\xa0", " ").split())
    line = re.sub(r"\s*–\s*", " – ", line)
    twelve = MERIDIEM.search(line)

    def short(m):
        hour, minute, meridiem = int(m.group(1)), int(m.group(2)), m.group(3)
        if meridiem:
            return clock(hour, minute, meridiem.lower() + "m")
        if twelve:  # "7:00 – 11:00 PM": the first time shares the second's meridiem
            return str(hour) + ("" if minute == 0 else f":{minute:02d}")
        return clock(hour, minute)
    return TIME.sub(short, line)


def photo_name(p):
    name = p.get("name") if isinstance(p, dict) else None
    return name if isinstance(name, str) and len(name) <= 2000 and PHOTO_NAME.fullmatch(name) else None


def google_photos(p):
    """A place's photos that are Google photo names, in Google's order: what n counts."""
    return [x for x in items(p.get("photos")) if photo_name(x)]


def photo_of(p, n):
    """Photo n of a place, by its fixed link: the place id is the one in the photo's name."""
    pid = photo_name(p).split("/")[1]
    return dict(url=f"/api/places/photo?id={pid}&n={n}&w=800", width=count(p.get("widthPx")),
                height=count(p.get("heightPx")), author=person_of(next(iter(items(p.get("authorAttributions"))), None)))


def photos_of(p, limit):
    return [photo_of(x, n) for n, x in enumerate(google_photos(p)[:limit])]


def person_of(a):
    if not isinstance(a, dict):
        return None
    name, uri = text(a.get("displayName"), 80), link(a.get("uri"))
    return dict(name=name, uri=uri) if name or uri else None


def coordinates(p):
    lat, lon = real(dig(p, "location", "latitude")), real(dig(p, "location", "longitude"))
    if lat is None or lon is None or not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None, None
    return round(lat, 6), round(lon, 6)


def place_of(p, fallback="other"):
    """A list item: {id, name, kind, type, lat, lon, rating, ratings, price, openNow, closesAt, address, photo}."""
    if not isinstance(p, dict) or not isinstance(p.get("id"), str) or not PLACE_ID.fullmatch(p["id"]):
        return None
    name = text(dig(p, "displayName", "text"))
    lat, lon = coordinates(p)
    if not name or lat is None or not in_india(lon, lat):
        return None
    return dict(id=p["id"], name=name, kind=kind_of(p.get("primaryType"), fallback),
                type=text(dig(p, "primaryTypeDisplayName", "text"), 60), lat=lat, lon=lon,
                rating=real(p.get("rating")), ratings=count(p.get("userRatingCount")), price=price_of(p),
                openNow=flag(dig(p, "currentOpeningHours", "openNow")),
                closesAt=local_time(dig(p, "currentOpeningHours", "nextCloseTime"), utc_offset(p)),
                address=text(p.get("shortFormattedAddress"), 200), photo=next(iter(photos_of(p, 1)), None))


def places_of(answer, fallback="other"):
    out, seen = [], set()
    for p in items(answer.get("places")):
        place = place_of(p, fallback)
        if place and place["id"] not in seen:
            seen.add(place["id"])
            out.append(place)
    return out


def price_of(p):
    level = p.get("priceLevel")
    return PRICES.get(level) if isinstance(level, str) else None


def money(m):
    try:
        return m["currencyCode"], int(m.get("units") or 0)
    except (TypeError, KeyError, ValueError, AttributeError):
        return None


def grouped(n, currency):
    """1,500 or, in rupees, 1,50,000."""
    if currency != "INR" or n < 100000:
        return f"{n:,}"
    head, tail = str(n)[:-3], str(n)[-3:]
    pairs = []
    while len(head) > 2:
        head, pairs = head[:-2], [head[-2:]] + pairs
    return ",".join([head] + pairs + [tail])


def price_text(span):
    """₹400–600 from priceRange, ₹2,000+ with no top, else None."""
    low, high = money(dig(span, "startPrice")), money(dig(span, "endPrice"))
    if not low and not high:
        return None
    code = (low or high)[0]
    sign = CURRENCIES.get(code, f"{code} ")
    if low and high:
        return f"{sign}{grouped(low[1], code)}–{grouped(high[1], code)}"
    return f"{sign}{grouped(low[1], code)}+" if low else f"Up to {sign}{grouped(high[1], code)}"


def hours_of(p, offset):
    """{now, today, week} from the opening hours, or None when Google doesn't know them."""
    current, regular = p.get("currentOpeningHours"), p.get("regularOpeningHours")
    now = flag(dig(current, "openNow"))
    if now is None:
        now = flag(dig(regular, "openNow"))
    lines = lambda hours: [hours_line(x) for x in items(dig(hours, "weekdayDescriptions")) if isinstance(x, str)][:7]
    week = lines(regular) or lines(current)
    if now is None and not week:
        return None
    day = WEEKDAYS[(utcnow() + timedelta(minutes=offset)).weekday()] + ":"
    today = next((x[len(day):].strip() for x in lines(current) + week if x.startswith(day)), None)
    return dict(now=now, today=today or None, week=week)


def summary_of(p):
    for path, source in ((("reviewSummary", "text", "text"), "reviews"), (("generativeSummary", "overview", "text"), "google"),
                         (("editorialSummary", "text"), "google")):
        found = text(dig(p, *path), 1500)
        if found:
            return found, source
    return None, None


def highlights_of(p):
    out = [label for field, label in HIGHLIGHTS if p.get(field) is True]
    if dig(p, "accessibilityOptions", "wheelchairAccessibleEntrance") is True:
        out.append("Wheelchair access")
    parking = p.get("parkingOptions")
    if isinstance(parking, dict) and any(v is True for v in parking.values()):
        out.append("Parking")
    return out


def clip(words, limit=300):
    words = " ".join(words.split())
    if len(words) <= limit:
        return words
    cut = words[:limit - 1]
    if " " in cut[limit // 2:]:
        cut = cut[:cut.rfind(" ")]
    return cut.rstrip(" ,.;:-") + "…"


def reviews_of(p):
    out = []
    for review in items(p.get("reviews")):
        if not isinstance(review, dict):
            continue
        words = text(dig(review, "text", "text"), 5000) or text(dig(review, "originalText", "text"), 5000)
        if not words:
            continue
        out.append(dict(author=person_of(review.get("authorAttribution")), rating=real(review.get("rating")),
                        text=clip(words), when=text(review.get("relativePublishTimeDescription"), 40)))
        if len(out) == 3:
            break
    return out


def details_of(p, asked):
    lat, lon = coordinates(p)
    summary, source = summary_of(p)
    pid = p.get("id") if isinstance(p.get("id"), str) and PLACE_ID.fullmatch(p["id"]) else asked
    return dict(source="google", id=pid, name=text(dig(p, "displayName", "text")), kind=kind_of(p.get("primaryType")),
                type=text(dig(p, "primaryTypeDisplayName", "text"), 60), lat=lat, lon=lon,
                address=text(p.get("shortFormattedAddress"), 200), phone=text(p.get("nationalPhoneNumber"), 40),
                website=link(p.get("websiteUri")), mapsUrl=link(p.get("googleMapsUri")),
                rating=real(p.get("rating")), ratings=count(p.get("userRatingCount")), price=price_of(p),
                priceText=price_text(p.get("priceRange")), photos=photos_of(p, 10), open=hours_of(p, utc_offset(p)),
                summary=summary, summarySource=source, highlights=highlights_of(p), reviews=reviews_of(p))


# ---- Endpoints ---------------------------------------------------------------------------------

def circle(lat, lon, radius):
    return {"circle": {"center": {"latitude": lat, "longitude": lon}, "radius": float(radius)}}


# A Map ID (Cloud Console, Map Management) turns on Google's vector map and its cloud styling.
# It is not a secret, but only a well-formed one is handed to the page.
MAP_ID = re.compile(r"^[A-Za-z0-9_-]{4,64}$")


def map_id():
    value = (setting("GOOGLE_MAPS_MAP_ID") or "").strip()
    return value if MAP_ID.match(value) else None


@router.get("/api/places/config")
def config():
    return {"enabled": bool(server_key()), "mapsKey": browser_key(), "mapId": map_id()}


@router.get("/api/places/nearby")
def nearby(r: Request, lat: str | None = None, lon: str | None = None, kind: str | None = None,
           radius: str | None = None):
    key = need_key()
    if kind not in KINDS:
        fail("Choose what to look for: " + ", ".join(KINDS) + ".")
    if lat is None or lon is None:
        fail("Send the map centre as lat and lon.")
    y, x = number(lat, -90, 90, "latitude"), number(lon, -180, 180, "longitude")
    if not in_india(x, y):
        fail("Move the map over India to see what's around.")
    reach = 1500 if radius in (None, "") else min(5000, max(200, number(radius, -math.inf, math.inf, "radius")))
    per_person(r, "places_nearby")
    take("list")
    answer = google(NEARBY, key, LIST_MASK, dict(
        includedTypes=KINDS[kind], maxResultCount=20, rankPreference="POPULARITY",
        locationRestriction=circle(y, x, round(reach)), **LANGUAGE))
    return {"places": places_of(answer, fallback=kind)}


@router.get("/api/places/search")
def search(r: Request, q: str | None = None, lat: str | None = None, lon: str | None = None):
    key = need_key()
    words = " ".join(q.split()) if isinstance(q, str) and len(q) <= 120 else ""
    if len(words) < 2:
        fail("Type 2 to 120 characters to search.")
    if (lat is None) != (lon is None):
        fail("Send both lat and lon, or neither.")
    ask = dict(textQuery=words, pageSize=12, **LANGUAGE)
    if lat is not None:
        y, x = number(lat, -90, 90, "latitude"), number(lon, -180, 180, "longitude")
        if in_india(x, y, margin=2):  # a centre far outside India is no use as a bias
            ask["locationBias"] = circle(y, x, 20000)
    per_person(r, "places_search")
    take("list")
    return {"places": places_of(google(TEXT_SEARCH, key, LIST_MASK, ask))}


@router.get("/api/places/details")
def details(r: Request, place: str | None = Query(None, alias="id")):
    key = need_key()
    if not isinstance(place, str) or not PLACE_ID.fullmatch(place):
        fail("Choose a place.")
    per_person(r, "places_details")
    take("details")
    return details_of(google(f"{API}places/{place}?{LANGUAGE_QUERY}", key, DETAILS_MASK), place)


def google_image(uri):
    """True for an https address on Google's image servers, the only place a photo may send the browser."""
    if not isinstance(uri, str) or len(uri) > 4000 or not uri.isprintable() or " " in uri:
        return False
    try:
        parts = urlsplit(uri)
        port = parts.port
    except ValueError:
        return False
    host = (parts.hostname or "").rstrip(".")
    return (parts.scheme == "https" and port in (None, 443) and parts.username is None and parts.password is None
            and any(host == h or host.endswith("." + h) for h in PHOTO_HOSTS))


NO_PHOTO = "/tt/no-photo.svg"  # a place without a photo of its own
KEEP_PHOTO = "private, max-age=86400"  # Google lets the browser keep the image itself a day
KEEP_NO_PHOTO = "private, max-age=3600"  # it may have one tomorrow
PHOTOS_PER_PLACE = 10  # n runs 0-9, as the gallery does


@router.get("/api/places/photo")
def photo(r: Request, name: str | None = None, place: str | None = None, id: str | None = None,
          n: str | None = None, w: str | None = None):
    key = need_key()
    if sum(x is not None for x in (name, place, id)) != 1 or (n is not None and id is None):
        fail("Choose a photo.")
    if name is not None and not (len(name) <= 2000 and PHOTO_NAME.fullmatch(name)):
        fail("Choose a photo.")
    if place is not None and place not in CATALOGUE:
        fail("Choose a photo.")
    if id is not None and not PLACE_ID.fullmatch(id):
        fail("Choose a photo.")
    index = 0 if n in (None, "") else number(n, 0, PHOTOS_PER_PLACE - 1, "photo number")
    if index != int(index):
        fail("Choose a photo.")
    width = 800 if w in (None, "") else round(min(1600, max(100, number(w, -math.inf, math.inf, "width"))))
    per_person(r, "places_photo")
    if name is not None:  # a named photo: Google's names change, so the browser keeps it only an hour
        return media(name, width, key, "private, max-age=3600")
    seen = {}
    pid = linked(place, key, seen) if place is not None else id
    if pid is CAPPED:
        return RedirectResponse(NO_PHOTO, 302, headers={"Cache-Control": "no-store"})  # past the free cap: ask again
    named = nth_photo(pid, int(index), key, seen) if pid else None
    if named is None and place is not None and index == 0 and pid and bare_for_a_day(place):
        pid = relink(place, key, seen)  # linked to a match without photos a day ago: look again
        named = nth_photo(pid, 0, key, seen) if pid and pid is not CAPPED else None
    if named is GONE and place is not None:  # Google no longer knows the linked id: look it up again next time
        with store.db() as c:
            c.execute("delete from place_links where key=?", (place,))
    if not isinstance(named, str):
        return RedirectResponse(NO_PHOTO, 302, headers={"Cache-Control": "no-store" if named is CAPPED else KEEP_NO_PHOTO})
    return media(named, width, key, KEEP_PHOTO)


def media(name, width, key, keep):
    take("photo")
    answer = google(f"{API}{name}/media?maxWidthPx={width}&skipHttpRedirect=true", key)
    uri = answer.get("photoUri")
    if not google_image(uri):
        complain("media", key, "photoUri", "not on Google's image servers")
        fail(DOWN, 502)
    return RedirectResponse(uri, 302, headers={"Cache-Control": keep})


# ---- Catalogue places linked to Google ----------------------------------------------------------

def metres(lat1, lon1, lat2, lon2):
    a = (math.sin(math.radians(lat2 - lat1) / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2))
         * math.sin(math.radians(lon2 - lon1) / 2) ** 2)
    return 2 * 6371000 * math.asin(math.sqrt(min(1.0, a)))


def together(job, things):
    """job(thing) for each thing, a few at once: Google calls only, no database work."""
    if len(things) <= 1:
        return [job(t) for t in things]
    with ThreadPoolExecutor(max_workers=min(WORKERS, len(things))) as pool:
        return list(pool.map(job, things))


# A word that finds the place rather than the area it is named after ("Bada Bazaar" alone finds the
# neighbourhood, which has no photos; "Bada Bazaar market" finds the market).
HINTS = {"Shopping": "market", "Craft": "crafts"}
CHECK_MATCHES = 3  # matches per search checked for photos


def words(text):
    return set(re.findall(r"[a-z0-9]+", text.lower())) if isinstance(text, str) else set()


def matches(p, query, key):
    """Text Search results that count as catalogue place p, nearest first: [(metres, id)]. Within
    LINK_REACH, or NAME_REACH when Google's name holds every word of ours."""
    answer = google(TEXT_SEARCH, key, PICK_MASK, dict(
        textQuery=query, pageSize=5, locationBias=circle(p["lat"], p["lon"], 300), **LANGUAGE))
    out = []
    for found in items(answer.get("places")):
        pid = dig(found, "id")
        lat, lon = coordinates(found)
        if isinstance(pid, str) and PLACE_ID.fullmatch(pid) and lat is not None:
            away = metres(p["lat"], p["lon"], lat, lon)
            named = words(p["name"]) <= words(dig(found, "displayName", "text"))
            if away <= (NAME_REACH if named else LINK_REACH):
                out.append((away, pid))
    return sorted(out)


def details(pid, key, seen=None):
    """Place Details (id, photos) for pid; None when Google no longer knows it. `seen` holds the answers
    already fetched in this request, so one request never asks twice; it is never kept past it."""
    if seen is not None and pid in seen:
        return seen[pid]
    answer = google(f"{API}places/{pid}?{LANGUAGE_QUERY}", key, PICK_PHOTO_MASK, missing_ok=True)
    if seen is not None:
        seen[pid] = answer
    return answer


def has_photos(pid, key, seen=None):
    if (seen is None or pid not in seen) and not spend("free", 1):
        return False
    answer = details(pid, key, seen)
    return bool(answer and google_photos(answer))


def find(pick, key, seen=None):
    """The Google id of a catalogue place: the nearest match within LINK_REACH that has photos, asked as
    "name, city" and then, for a market or crafts place, with HINTS; with no photos anywhere, the nearest
    match; None without one. Run once a place is linked, and for a match without photos, after a day."""
    p = CATALOGUE[pick]
    queries = [f"{p['name']}, {p['city']}"]
    if HINTS.get(p.get("tag")):
        queries.append(f"{p['name']} {HINTS[p['tag']]}, {p['city']}")
    nearest, checked = None, set()
    for n, query in enumerate(queries):
        if n and not spend("free", 1):
            break
        found = matches(p, query, key)
        if found and (nearest is None or found[0][0] < nearest[0]):
            nearest = found[0]
        for _, pid in found[:CHECK_MATCHES]:
            if pid not in checked:
                checked.add(pid)
                if has_photos(pid, key, seen):
                    return pid
    return nearest and nearest[1]


GONE = object()  # Google no longer knows a linked id
CAPPED = object()  # past the free cap for today


def first_photo(pid, key, seen=None):
    answer = details(pid, key, seen)
    return GONE if answer is None else next(iter(photos_of(answer, 1)), None)


def nth_photo(pid, index, key, seen=None):
    """The name of a Google place's photo `index`, None when it has no such photo, GONE when Google no
    longer knows the place, CAPPED past the free cap. Place Details with photos only is the free SKU."""
    if (seen is None or pid not in seen) and not spend("free", 1):
        return CAPPED
    answer = details(pid, key, seen)
    if answer is None:
        return GONE
    named = google_photos(answer)
    return photo_name(named[index]) if index < len(named) else None


def bare_for_a_day(k):
    with store.db() as c:
        row = c.execute("select checked_at from place_links where key=?", (k,)).fetchone()
    return bool(row) and (row["checked_at"] or 0) < now_us() - RETRY_BARE


def relink(k, key, seen=None):
    """Look catalogue place k up again (find) and store what is found. CAPPED past the free cap."""
    if not spend("free", 1):
        return CAPPED
    pid = find(k, key, seen)
    with store.db() as c:
        c.execute("insert into place_links(key, google_id, checked_at) values(?,?,?) on conflict(key) "
                  "do update set google_id=excluded.google_id, checked_at=excluded.checked_at", (k, pid, now_us()))
    return pid


def linked(k, key, seen=None):
    """The Google id of catalogue place k: the stored link, or a search when there is none yet (or it
    found nothing over RETRY_NULL ago). None when Google has no match; CAPPED past the free cap."""
    with store.db() as c:
        row = c.execute("select google_id, checked_at from place_links where key=?", (k,)).fetchone()
    if row and (row["google_id"] or (row["checked_at"] or 0) >= now_us() - RETRY_NULL):
        return row["google_id"]
    return relink(k, key, seen)


@router.post("/api/places/picks")
def picks(r: Request, payload: Any = Body(None)):
    """{"items": [{key, name, lat, lon}]} -> {"picks": {key: {id, photo}}}. Keys are catalogue place ids;
    the catalogue's own name and position are used to find them. Only the Google id is kept."""
    key = need_key()
    asked = payload.get("items") if isinstance(payload, dict) else None
    if (not isinstance(asked, list) or len(asked) > MAX_PICKS
            or not all(isinstance(i, dict) and isinstance(i.get("key"), str) and 0 < len(i["key"]) <= 100 for i in asked)):
        fail(f"Send up to {MAX_PICKS} places as items of {{key, name, lat, lon}}.")
    keys = list(dict.fromkeys(i["key"] for i in asked))
    per_person(r, "places_picks")
    ours = [k for k in keys if k in CATALOGUE]
    ids, photos = dict.fromkeys(keys), {}
    if ours:
        with store.db() as c:
            rows = c.execute(f"select key, google_id, checked_at from place_links where key in ({marks(len(ours))})",
                             ours).fetchall()
        links = {row["key"]: row for row in rows}
        ids.update({k: row["google_id"] for k, row in links.items()})
        stale = now_us() - RETRY_NULL
        unknown = [k for k in ours if k not in links or (not links[k]["google_id"] and (links[k]["checked_at"] or 0) < stale)]
        # Past the free cap: what is stored, without photos.
        looked = unknown[:spend("free", len(unknown))] if unknown else []
        seen = {}  # details fetched while matching, reused below; gone when this request ends
        found = together(lambda k: find(k, key, seen), looked)
        if looked:
            with store.db() as c:
                now = now_us()
                for k, pid in zip(looked, found):
                    c.execute("insert into place_links(key, google_id, checked_at) values(?,?,?) on conflict(key) "
                              "do update set google_id=excluded.google_id, checked_at=excluded.checked_at", (k, pid, now))
                    ids[k] = pid
        linked = [k for k in ours if ids[k]]
        fresh = [k for k in linked if ids[k] not in seen]
        room = set(fresh[:spend("free", len(fresh))] if fresh else [])
        shown = [k for k in linked if ids[k] in seen or k in room]
        gone = []
        for k, picture in zip(shown, together(lambda k: first_photo(ids[k], key, seen), shown)):
            if picture is GONE:
                gone.append(k)
                ids[k] = None
            elif picture:
                photos[k] = dict(picture, url=f"/api/places/photo?place={k}&w=800")  # the link that never changes
        if gone:  # look these up again next time
            with store.db() as c:
                c.execute(f"delete from place_links where key in ({marks(len(gone))})", gone)
    return {"picks": {k: {"id": ids[k], "photo": photos.get(k)} for k in keys}}
