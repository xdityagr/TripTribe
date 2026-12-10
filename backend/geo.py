"""Map search and "what's around": thin proxies to komoot's Photon, a free OpenStreetMap service.

GET /api/geo/search?q=&lat=&lon=   places, landmarks, areas, addresses and cities in India,
                                   biased towards the map centre.
GET /api/geo/nearby?bbox=&kind=    the nearest places of one kind around the middle of the visible
                                   area, from Photon's reverse lookup (a couple of seconds, where
                                   Overpass took the best part of a minute).

Photon is free and asks for fair use, so: input is checked before anything is sent,
answers are cached in the database for every server instance (a day for search, a week for
nearby), each person is throttled, and requests carry a generic User-Agent.
"""
import json
import math
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request as Outbound, urlopen
from fastapi import APIRouter, Request
from . import store
from .util import LIMITS, fail, throttle

router = APIRouter()

PHOTON = "https://photon.komoot.io/api/"
PHOTON_AROUND = "https://photon.komoot.io/reverse"
AGENT = "TripTribe/1.0"
TIMEOUT = 10  # seconds: about how long we wait for Photon
INDIA = (68.0, 6.0, 98.0, 37.5)  # west, south, east, north
SEARCH_TTL = 86400
NEARBY_TTL = 7 * 86400
EMPTY_TTL = 3600  # "nothing here" may be a hiccup upstream: ask again within the hour
MAX_SPAN = 0.4  # degrees, either side of a "what's around" box
MAX_AREA = 0.06  # square degrees: about a city centre
GRID = 0.02  # boxes snap outwards to this grid, so neighbouring views share one cached answer
MAX_RADIUS = 15  # km around the middle of the view
MAX_RESULTS = 50  # Photon's own cap
MAX_BYTES = 4_000_000
# Per person, and one ceiling for everyone together on the questions that reach Photon (cache misses):
# per-person limits can be dodged by throwing guest cookies away, and Photon is a shared free service.
LIMITS.update(geo_search=(120, 600), geo_nearby=(40, 600), geo_upstream=(1500, 3600))
EVERYONE = "*map"

BUSY_SEARCH = "Search is busy right now. Try again in a moment."
BUSY_NEARBY = "Couldn't load what's around just now. Try again in a moment."
NONSENSE = "The map service sent an answer we couldn't read. Try again in a moment."
MAP_BUSY = "The map is busy right now. Try again in a few minutes."

# The OpenStreetMap tags (key:value) Photon looks for, for each kind. Bus stops are left out of
# transport: there are so many that they crowd the metro and railway stations out of the nearest 50.
KINDS = {
    "sights": ["tourism:attraction", "tourism:museum", "tourism:gallery", "tourism:viewpoint", "tourism:zoo",
               "tourism:aquarium", "tourism:theme_park", "historic:monument", "historic:memorial", "historic:fort",
               "historic:castle", "historic:palace", "historic:ruins", "historic:archaeological_site",
               "historic:city_gate", "historic:tomb"],
    "food": ["amenity:restaurant", "amenity:fast_food", "amenity:food_court", "amenity:ice_cream"],
    "cafes": ["amenity:cafe", "shop:tea", "shop:coffee"],
    "stays": ["tourism:hotel", "tourism:hostel", "tourism:guest_house", "tourism:motel", "tourism:apartment",
              "tourism:chalet"],
    "nature": ["leisure:park", "leisure:garden", "leisure:nature_reserve", "natural:beach", "natural:peak",
               "natural:waterfall", "natural:spring", "natural:cave_entrance", "boundary:national_park"],
    "shopping": ["shop:mall", "shop:department_store", "shop:books", "shop:gift", "shop:art", "shop:craft",
                 "shop:jewelry", "shop:clothes", "shop:fabric", "shop:antiques", "shop:souvenir",
                 "amenity:marketplace"],
    "transit": ["railway:station", "railway:halt", "public_transport:station", "amenity:bus_station",
                "amenity:ferry_terminal"],
    "essentials": ["amenity:atm", "amenity:pharmacy", "amenity:hospital", "amenity:clinic", "amenity:fuel",
                   "amenity:toilets"],
}
# The tag that says what an OpenStreetMap object is, in order of how specific it is.
PRIMARY = ("station", "railway", "amenity", "tourism", "historic", "leisure", "natural", "shop", "highway", "boundary",
           "place", "building")
LABELS = {
    "atm": "ATM", "fast_food": "Fast food", "food_court": "Food court", "ice_cream": "Ice cream",
    "place_of_worship": "Place of worship", "guest_house": "Guest house", "bus_stop": "Bus stop",
    "bus_station": "Bus station", "ferry_terminal": "Ferry terminal", "subway": "Metro station",
    "station": "Station", "halt": "Railway halt", "theme_park": "Theme park", "nature_reserve": "Nature reserve",
    "national_park": "National park", "department_store": "Department store", "marketplace": "Market",
    "archaeological_site": "Archaeological site", "city_gate": "City gate", "cave_entrance": "Cave",
    "suburb": "Area", "neighbourhood": "Neighbourhood", "quarter": "Area", "locality": "Area", "jewelry": "Jewellery",
}


def label(key, value, kind=None):
    """A few plain words for what an OpenStreetMap tag describes: "Cafe", "Metro station"."""
    if key == "place" and value in ("city", "town", "village", "hamlet", "state", "district", "county"):
        return value.capitalize()
    if key == "highway" and value != "bus_stop":
        return "Street"
    if key == "building" or (kind == "house" and not value):
        return "Address" if value in (None, "", "yes", "house", "residential") else "Building"
    if not value or value == "yes":
        return (key or "Place").replace("_", " ").capitalize()
    return LABELS.get(value) or value.replace("_", " ").capitalize()


def number(value, lo, hi, what):
    try:
        x = float(value)
    except (TypeError, ValueError):
        fail(f"Choose a real {what}.")
    if not math.isfinite(x) or not lo <= x <= hi:
        fail(f"Choose a real {what}.")
    return x


def in_india(lon, lat, margin=0.0):
    w, s, e, n = INDIA
    return w - margin <= lon <= e + margin and s - margin <= lat <= n + margin


def finite(value):
    return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else None


def text(value, limit=120):
    return value.strip()[:limit] if isinstance(value, str) and value.strip() else None


class NotData(OSError):
    """The service answered with something other than JSON, such as an HTML error page."""


def ask(url, data=None, wait=TIMEOUT + 2):
    """One request to a map service. Raises OSError (down, slow, refused, an error page)."""
    request = Outbound(url, data=data, headers={"User-Agent": AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=wait) as response:
        try:
            return json.loads(response.read(MAX_BYTES).decode("utf-8"))
        except (UnicodeDecodeError, ValueError) as e:
            raise NotData(str(e)[:80]) from e


def upstream(url, parse, busy):
    """Ask Photon and parse its answer, turning every failure into a friendly error: busy (down,
    slow, 429, 5xx, an error page) is a 503, a refusal or a nonsense answer a 502. Every question
    counts against the shared ceiling first."""
    with store.db() as c:
        throttle(c, EVERYONE, "geo_upstream", MAP_BUSY, 503)
    try:
        return parse(ask(url))
    except HTTPError as e:
        fail(busy if e.code == 429 or e.code >= 500 else NONSENSE, 503 if e.code == 429 or e.code >= 500 else 502)
    except (URLError, OSError):  # unreachable, timed out (socket.timeout is an OSError) or an error page
        fail(busy, 503)
    except (ValueError, TypeError, KeyError, AttributeError):
        fail(NONSENSE, 502)


# ---- Search ------------------------------------------------------------------------------------

@router.get("/api/geo/search")
def search(r: Request, q: str | None = None, lat: str | None = None, lon: str | None = None):
    if q is None or len(q) > 100 or len(" ".join(q.split())) < 2:
        fail("Type 2 to 100 characters to search.")
    words = " ".join(q.split())
    if (lat is None) != (lon is None):
        fail("Send both lat and lon, or neither.")
    bias = None
    if lat is not None:
        y, x = number(lat, -90, 90, "latitude"), number(lon, -180, 180, "longitude")
        if in_india(x, y, margin=2):
            bias = (round(y, 1), round(x, 1))  # about 11 km: neighbours share the cached answer
    with store.db() as c:
        throttle(c, r.state.user, "geo_search")
    key = "search:" + words.lower() + (":%.1f,%.1f" % bias if bias else "")
    cached = store.geo_get(key)
    if cached is not None:
        return {"results": cached}
    params = [("q", words), ("limit", 15), ("lang", "en"), ("bbox", ",".join(f"{v:g}" for v in INDIA))]
    if bias:
        params += [("lat", f"{bias[0]:.1f}"), ("lon", f"{bias[1]:.1f}"), ("zoom", 12)]
    results = upstream(PHOTON + "?" + urlencode(params), photon_results, BUSY_SEARCH)
    store.geo_put(key, results, SEARCH_TTL if results else EMPTY_TTL)
    return {"results": results}


def photon_results(answer):
    if not isinstance(answer, dict) or not isinstance(answer.get("features"), list):
        raise ValueError("not a feature collection")
    out, seen = [], set()
    for f in answer["features"]:
        place = photon_place(f)
        if not place:
            continue
        same = (place["name"].lower(), round(place["lat"], 3), round(place["lon"], 3))
        if place["id"] in seen or same in seen:
            continue
        seen.update((place["id"], same))
        out.append(place)
    return out[:12]


def photon_place(f):
    if not isinstance(f, dict):
        return None
    p = f.get("properties") or {}
    coords = (f.get("geometry") or {}).get("coordinates") or []
    if not isinstance(p, dict) or p.get("countrycode", "IN") != "IN" or len(coords) < 2:
        return None
    lon, lat = finite(coords[0]), finite(coords[1])
    if lon is None or lat is None or not in_india(lon, lat):
        return None
    street = " ".join(x for x in (text(p.get("housenumber"), 20), text(p.get("street"))) if x)
    name = text(p.get("name")) or street
    if not name:
        return None
    key, value, kind = text(p.get("osm_key"), 40), text(p.get("osm_value"), 40), text(p.get("type"), 20)
    first = lambda *names: next((text(p.get(n)) for n in names if text(p.get(n)) and text(p.get(n)) != name), None)
    return dict(id=f"{(text(p.get('osm_type'), 1) or 'X').upper()}{p.get('osm_id')}", name=name,
                category=label(key, value, kind), tag=f"{key}={value}" if key and value else "", type=kind,
                lat=round(lat, 6), lon=round(lon, 6), area=first("locality", "district", "suburb"),
                city=first("city", "county"), state=text(p.get("state")))


# ---- What's around -----------------------------------------------------------------------------

@router.get("/api/geo/nearby")
def nearby(r: Request, bbox: str | None = None, kind: str | None = None):
    if kind not in KINDS:
        fail("Choose what to look for: " + ", ".join(KINDS) + ".")
    box = parse_box(bbox)
    with store.db() as c:
        throttle(c, r.state.user, "geo_nearby")
    w, s, e, n = box
    lat, lon, radius = (s + n) / 2, (w + e) / 2, reach(box)
    key = "around:%s:%.2f,%.2f:%d" % (kind, lat, lon, radius)  # not "nearby:": those were Overpass's answers
    cached = store.geo_get(key)
    if cached is not None:
        return {"kind": kind, "results": cached}
    params = [("lat", f"{lat:.2f}"), ("lon", f"{lon:.2f}"), ("radius", radius), ("limit", MAX_RESULTS),
              ("lang", "en")] + [("osm_tag", tag) for tag in KINDS[kind]]
    results = upstream(PHOTON_AROUND + "?" + urlencode(params), lambda answer: around_results(answer, kind),
                       BUSY_NEARBY)
    store.geo_put(key, results, NEARBY_TTL if results else EMPTY_TTL)
    return {"kind": kind, "results": results}


def parse_box(raw):
    """west,south,east,north: checked, kept to India, and snapped outwards to the cache grid."""
    if not isinstance(raw, str) or len(raw) > 100 or raw.count(",") != 3:
        fail("Send the visible area as west,south,east,north.")
    w, s, e, n = (number(v, -180, 180, "map area") for v in raw.split(","))
    if not (-90 <= s < n <= 90 and w < e):
        fail("Send the visible area as west,south,east,north.")
    if e - w > MAX_SPAN or n - s > MAX_SPAN or (e - w) * (n - s) > MAX_AREA:
        fail("Zoom in a little to see what's around.")
    west, south, east, north = INDIA
    w, s, e, n = max(w, west), max(s, south), min(e, east), min(n, north)
    if w >= e or s >= n:
        fail("Move the map over India to see what's around.")
    down = lambda v: round(math.floor(v / GRID + 1e-6) * GRID, 2)
    up = lambda v: round(math.ceil(v / GRID - 1e-6) * GRID, 2)
    return down(w), down(s), up(e), up(n)


def reach(box):
    """The radius in whole km of a circle around the box's middle that covers it, up to MAX_RADIUS."""
    w, s, e, n = box
    across = (e - w) * 111.32 * math.cos(math.radians((s + n) / 2))
    up = (n - s) * 110.57
    return max(1, min(MAX_RADIUS, math.ceil(math.hypot(across, up) / 2 - 1e-9)))


def around_results(answer, kind):
    """Photon's nearest-first answer, normalised: named places only (essentials may go by what they
    are), each place once, in India."""
    if not isinstance(answer, dict) or not isinstance(answer.get("features"), list):
        raise ValueError("not a feature collection")
    out, seen = [], set()
    for f in answer["features"]:
        place = around_place(f, kind)
        if not place:
            continue
        same = (place["name"].lower(), round(place["lat"], 3), round(place["lon"], 3))
        if place["id"] in seen or same in seen:
            continue
        seen.update((place["id"], same))
        out.append(place)
    return out[:MAX_RESULTS]


def around_place(f, kind):
    p = f.get("properties") if isinstance(f, dict) else None
    if not isinstance(p, dict):
        return None
    if not text(p.get("name")):
        if kind != "essentials":
            return None  # an unnamed cafe is no use on a map, and its street is not its name
        f = dict(f, properties=dict(p, name=label(text(p.get("osm_key"), 40), text(p.get("osm_value"), 40))))
    place = photon_place(f)
    if not place:
        return None
    place.pop("type", None)
    return dict(place, kind=kind, hours=None, notable=False)
