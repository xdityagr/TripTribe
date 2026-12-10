"""Map search and "what's around": thin proxies to free OpenStreetMap services.

GET /api/geo/search?q=&lat=&lon=   places, landmarks, areas, addresses and cities in India,
                                   from komoot's Photon, biased towards the map centre.
GET /api/geo/nearby?bbox=&kind=    one kind of place in the visible area, from Overpass.

Both services are free and ask for fair use, so: input is checked before anything is sent,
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
# Public Overpass servers from the OSM wiki list, tried in order when one is busy, each with how long
# to wait for it. The main server queues requests before running them (40 s and more when busy).
OVERPASS_SERVERS = (("https://overpass-api.de/api/interpreter", 45),
                    ("https://overpass.private.coffee/api/interpreter", 20))
AGENT = "TripTribe/1.0"
TIMEOUT = 10  # seconds: Overpass's own query limit, and about how long we wait for Photon
INDIA = (68.0, 6.0, 98.0, 37.5)  # west, south, east, north
SEARCH_TTL = 86400
NEARBY_TTL = 7 * 86400
MAX_SPAN = 0.4  # degrees, either side of a "what's around" box
MAX_AREA = 0.06  # square degrees: about a city centre
GRID = 0.02  # boxes snap outwards to this grid, so neighbouring views share one cached answer
MAX_RESULTS = 60
MAX_BYTES = 4_000_000
LIMITS.update(geo_search=(120, 600), geo_nearby=(40, 600))

BUSY_SEARCH = "Search is busy right now. Try again in a moment."
BUSY_NEARBY = "Couldn't load what's around just now. Try again in a moment."
NONSENSE = "The map service sent an answer we couldn't read. Try again in a moment."

# Overpass filters for each kind. Everything but essentials must have a name to be useful.
KINDS = {
    "sights": ['["tourism"~"^(attraction|museum|gallery|viewpoint|zoo|aquarium|theme_park)$"]["name"]',
               '["historic"~"^(monument|memorial|fort|castle|palace|ruins|archaeological_site|city_gate|tomb)$"]["name"]',
               '["amenity"="place_of_worship"]["name"]["wikidata"]'],
    "food": ['["amenity"~"^(restaurant|fast_food|food_court|ice_cream)$"]["name"]'],
    "cafes": ['["amenity"="cafe"]["name"]', '["shop"~"^(tea|coffee)$"]["name"]'],
    "stays": ['["tourism"~"^(hotel|hostel|guest_house|motel|apartment|chalet)$"]["name"]'],
    "nature": ['["leisure"~"^(park|garden|nature_reserve)$"]["name"]',
               '["natural"~"^(beach|peak|waterfall|spring|cave_entrance)$"]["name"]',
               '["boundary"="national_park"]["name"]'],
    "shopping": ['["shop"~"^(mall|department_store|books|gift|art|craft|jewelry|clothes|fabric|antiques|souvenir)$"]["name"]',
                 '["amenity"="marketplace"]["name"]'],
    "transit": ['["railway"~"^(station|halt)$"]["name"]', '["station"="subway"]["name"]',
                '["amenity"~"^(bus_station|ferry_terminal)$"]["name"]', '["highway"="bus_stop"]["name"]'],
    "essentials": ['["amenity"~"^(atm|pharmacy|hospital|clinic|fuel|toilets)$"]'],
}
# The tag that says what an OpenStreetMap object is, in order of how specific it is.
PRIMARY = ("station", "railway", "amenity", "tourism", "historic", "leisure", "natural", "shop", "highway", "boundary",
           "place", "building")
LABELS = {
    "atm": "ATM", "fast_food": "Fast food", "food_court": "Food court", "ice_cream": "Ice cream",
    "place_of_worship": "Place of worship", "guest_house": "Guest house", "bus_stop": "Bus stop",
    "bus_station": "Bus station", "ferry_terminal": "Ferry terminal", "subway": "Metro station",
    "station": "Railway station", "halt": "Railway halt", "theme_park": "Theme park", "nature_reserve": "Nature reserve",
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


def upstream(urls, parse, busy, data=None, wait=TIMEOUT + 2):
    """Ask a map service and parse its answer, turning every failure into a friendly error.
    With several servers, a busy one (down, slow, 429, 5xx) passes the question to the next;
    a refusal or a nonsense answer is final."""
    servers = [(urls, wait)] if isinstance(urls, str) else [(u, w) if isinstance(u, str) else (u, wait) for u, w in urls]
    for url, seconds in servers:
        try:
            return parse(ask(url, data, seconds))
        except HTTPError as e:
            if e.code != 429 and e.code < 500:
                fail(NONSENSE, 502)
        except (URLError, OSError):  # unreachable or timed out (socket.timeout is an OSError)
            pass
        except (ValueError, TypeError, KeyError, AttributeError):
            fail(NONSENSE, 502)
    fail(busy, 503)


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
    store.geo_put(key, results, SEARCH_TTL)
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
    key = "nearby:%s:%.2f,%.2f,%.2f,%.2f" % ((kind,) + box)
    cached = store.geo_get(key)
    if cached is not None:
        return {"kind": kind, "results": cached}
    query = overpass_query(kind, box)
    results = upstream(OVERPASS_SERVERS, lambda answer: overpass_results(answer, kind, box), BUSY_NEARBY,
                       data=urlencode({"data": query}).encode())
    store.geo_put(key, results, NEARBY_TTL)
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


def overpass_query(kind, box):
    w, s, e, n = box
    area = f"({s:.2f},{w:.2f},{n:.2f},{e:.2f})"
    notable = "".join(f'nwr{f}[~"^(wikidata|wikipedia)$"~"."]{area};' for f in KINDS[kind])
    every = "".join(f"nwr{f}{area};" for f in KINDS[kind])
    # Notable places first, then the rest (by OpenStreetMap id, which favours long-mapped places).
    return (f"[out:json][timeout:{TIMEOUT}];({notable})->.a;.a out tags center {MAX_RESULTS};"
            f"({every})->.b;.b out tags center {MAX_RESULTS * 4};")


def overpass_results(answer, kind, box):
    if not isinstance(answer, dict) or not isinstance(answer.get("elements"), list):
        raise ValueError("not an Overpass answer")
    w, s, e, n = box
    mid = ((s + n) / 2, (w + e) / 2)
    places, seen = [], set()
    for el in answer["elements"]:
        place = overpass_place(el, kind)
        if place and place["id"] not in seen:
            seen.add(place["id"])
            places.append(place)
    places.sort(key=lambda p: (-p["_score"], (p["lat"] - mid[0]) ** 2 + (p["lon"] - mid[1]) ** 2))
    for p in places:
        p.pop("_score")
    return places[:MAX_RESULTS]


def overpass_place(el, kind):
    if not isinstance(el, dict) or not isinstance(el.get("tags"), dict):
        return None
    tags = el["tags"]
    centre = el.get("center") if isinstance(el.get("center"), dict) else el
    lat, lon = finite(centre.get("lat")), finite(centre.get("lon"))
    if lat is None or lon is None or not in_india(lon, lat):
        return None
    key = next((k for k in PRIMARY if text(tags.get(k), 40) and (k != "station" or tags[k] == "subway")), None)
    value = text(tags.get(key), 40) if key else None
    category = label(key, value)
    name = text(tags.get("name:en")) or text(tags.get("name"))
    if not name and kind == "essentials":
        name = text(tags.get("brand")) or text(tags.get("operator")) or category
    if not name:
        return None
    notable = bool(tags.get("wikidata") or tags.get("wikipedia"))
    score = 4 * notable + 2 * ("tourism" in tags) + ("opening_hours" in tags) + bool(tags.get("website")) + ("name:en" in tags)
    return dict(id=f"{str(el.get('type', 'x'))[:1]}{el.get('id')}", name=name, category=category, kind=kind,
                tag=f"{key}={value}" if key else "", lat=round(lat, 6), lon=round(lon, 6),
                area=text(tags.get("addr:suburb")) or text(tags.get("addr:place")), city=text(tags.get("addr:city")),
                state=text(tags.get("addr:state")), hours=text(tags.get("opening_hours")), notable=notable, _score=score)
