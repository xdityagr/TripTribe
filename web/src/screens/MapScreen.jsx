import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { useApp } from "../app/context.js";
import { addDays, shortDate, todayIso } from "../app/format.js";
import { haversineKm } from "./place/near.js";
import { readManual } from "./home/here.js";
import { useSpotSave } from "./map/Cards";
import { MapControls, MapCredit } from "./map/Controls";
import { usePlaceDetails } from "./map/details.js";
import { MapFallback } from "./map/Fallback";
import { LayerChips, LayerNote } from "./map/LayerChips";
import { MapCanvas, RouteLayer } from "./map/MapCanvas";
import { MapSheet } from "./map/MapSheet";
import { ExploreHeader, LayerBody, PicksBody, SeeAll, TripBody, TripHeader } from "./map/Panels";
import { GroupPin, IconPin, PhotoPin, StopPin, YouDot } from "./map/Pins";
import { PlaceCard } from "./map/PlaceCard";
import { FilterPills, SearchBar, SearchScreen } from "./map/SearchBar";
import { MIN_NEARBY_ZOOM, boundsOf, boxAround, capBox, clearOf, cluster, inIndia, movedFar, zoomBucket } from "./map/geom.js";
import { askCompass, pickFor, useDevice, useGeoSearch, useHeading, useMapSaved, useMapTrip, useNearby, usePicks } from "./map/hooks.js";
import { KINDS } from "./map/kinds.js";
import { spotPhotoUrl } from "./map/photo-url.js";
import { localMatches, mergeResults, spotFromCity, spotFromOsm, spotFromPlace, withDistance } from "./map/results.js";
import { FILTERS, applyFilters, groupFaces, isPick, photoPinIds, rankSpots, toggleFilter } from "./map/showcase.js";
import { cameraPad, centreShift, fitPad } from "./map/sheet.js";
import { DEVICE_ZOOM, catchUp, cityPoint, nearestCities, openOn, readLocated } from "./map/start.js";
import { activeTrip, dayFor, dayStops, routeLines } from "./map/trip.js";

// Layout, real px. The list sheet runs to the bottom edge under the floating navbar, so it keeps
// the navbar's room (--tt-nav-h + --tt-nav-bottom, measured) and a gap clear under its content.
const NAV_GAP = 14;
const RAIL = 86; // what a trip's peek shows under its header: a row of stops
const POSTERS = 252; // what the picks' peek shows: the carousel of photo cards
const CARDS = 206; // what a layer's peek shows: its first photo card
const PEEK_MAX = 0.56; // no list peek covers more of the screen than this
const CARD_CLEAR = 18; // under the place card (the navbar steps aside while it is open)
const CARD_PEEK = 0.46; // the place card's lowest rest: its photo and name
const CARD_HALF = 0.72;
const CARD_GAP = 44; // the map left showing above the place card at full height
const SIDE = 68; // the control column down the right edge (44 + its margin), kept clear by fits
const PHOTO_PINS = 6; // at most this many places other than Tribe picks are drawn as photos

const viewAround = (p) => ({ zoom: 13, center: { lat: p.lat, lon: p.lon }, box: boxAround(p, 0.12) });
const inBox = (s, [w, so, e, n], grow = 0) => {
  const dx = (e - w) * grow, dy = (n - so) * grow;
  return s.lon >= w - dx && s.lon <= e + dx && s.lat >= so - dy && s.lat <= n + dy;
};
const savedSpot = (s) => ({ ...s, source: s.source === "osm" || !s.source ? "saved" : s.source });
const pinPhoto = (s) => spotPhotoUrl(s, 160);
const pop = (i) => Math.min(i * 35, 420);
const PLACE_TILT = 30; // degrees: enough for the buildings to stand up, not so much the map tips over

// The screen's size, where the layer chips end and the safe areas (a phone's notch and home bar),
// measured from the page so the sheets' rests and the camera agree with the CSS.
function useLayout(root) {
  const [lay, setLay] = useState(() => ({ w: window.innerWidth, h: window.innerHeight, chips: 116, top: 0, bottom: 0, nav: 82 }));
  useLayoutEffect(() => {
    const read = () => {
      const el = root.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const chip = el.querySelector(".tt-map-chip");
      const probe = getComputedStyle(el.querySelector(".tt-map-insets"));
      const next = {
        w: Math.round(box.width), h: Math.round(box.height),
        chips: chip ? Math.round(chip.getBoundingClientRect().bottom - box.top) : 116,
        top: parseFloat(probe.paddingTop) || 0, bottom: parseFloat(probe.paddingBottom) || 0,
        nav: parseFloat(probe.marginBottom) || 82,
      };
      setLay((l) => (Object.keys(next).every((k) => l[k] === next[k]) ? l : next));
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return lay;
}

// The time, a minute at a time, for "open now".
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// The Map tab: a real map of India. Opens on today's trip, else the city Home shows, else
// where you are, else your home city, else Delhi. Our Tribe picks show as photos of the places;
// a chip swaps them for a layer of what's around (cafés, food, sights, nature, stays, shopping,
// transit, essentials) or your saved places. Search anything, and follow a trip day's numbered
// stops along its route.
export default function MapScreen() {
  const { data, go, notify } = useApp();
  const today = todayIso();
  const now = useNow();
  const root = useRef(null);
  const lay = useLayout(root);
  const device = useDevice();
  const heading = useHeading(!!device.pos);
  const nearby = useNearby();
  const mapSaved = useMapSaved();
  const save = useSpotSave(mapSaved);

  const [start] = useState(() => openOn({
    trips: data.trips, today, manual: readManual(), located: readLocated(), device: null,
    home: data.home, cities: data.cities, homeCities: data.home_cities,
  }));
  const startRef = useRef(start);
  const [map, setMap] = useState(null);
  const mapRef = useRef(null);
  const [mapKey, setMapKey] = useState(0);
  const [fail, setFail] = useState(null); // null | "webgl" | "offline"
  const [view, setView] = useState(null); // { zoom, box, center }
  const touched = useRef(false);

  const [tripId, setTripId] = useState(start.source === "trip" ? start.trip.id : null);
  const summary = tripId ? (data.trips || []).find((t) => t.id === tripId) || null : null;
  const [day, setDay] = useState(() => (summary ? dayFor(summary, today) : 0));
  const tripState = useMapTrip(summary?.id || null);
  const trip = summary ? tripState.trip : null;

  const [layer, setLayer] = useState(null); // null: Tribe picks; a kind; or "saved"
  const [filters, setFilters] = useState(() => new Set());
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchNear, setSearchNear] = useState(null);
  const [snap, setSnap] = useState("peek");
  const [cardSnap, setCardSnap] = useState("full");
  const info = usePlaceDetails(selected);
  const kind = layer && layer !== "saved" ? layer : null;

  const centre = view?.center || start;

  // ---- sheets and camera ----
  // The list reaches up to just under the chips and keeps the navbar clear; the place card
  // reaches nearly to the top (the navbar steps aside) and keeps the home bar clear. They
  // report where they rest, and the camera aims at the open map between the chips and that
  // rest. Fits pass it as padding; moves to a point pass it as an offset, because padding given
  // to a move stays on the map and would then be added to every later fit's padding.
  const sheetTop = lay.chips + 32; // at its top rest the list keeps Google's logo in sight under the chips
  const cardTop = CARD_GAP + lay.top;
  const listClear = lay.nav + NAV_GAP;
  const listHead = summary ? 0 : kind ? 150 : 104; // about what the header (and its pills) takes
  const listRest = summary ? RAIL : Math.max(RAIL, Math.min(kind ? CARDS : POSTERS, Math.round(lay.h * PEEK_MAX) - listClear - listHead));
  const listGeo = { screen: lay.h, top: sheetTop, rest: listRest, clear: listClear, half: 0.6 };
  const cardClear = CARD_CLEAR + lay.bottom;
  const cardGeo = { screen: lay.h, top: cardTop, rest: Math.round(lay.h * CARD_PEEK) - cardClear - 20, clear: cardClear, half: CARD_HALF };
  const listAt = useRef(null);
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const pad = (spot = null) => cameraPad({
    screen: lay.h,
    top: spot ? lay.chips + 16 : lay.chips + 56, // room for the note under the chips
    bottom: spot ? Math.round(lay.h * CARD_PEEK) : Math.min(listAt.current ?? 300, lay.h * PEEK_MAX),
    right: SIDE, // the control column
  });
  const shift = (spot = null) => centreShift(pad(spot));
  // The card settled lower. If it now covers its own place, bring the place up.
  const onCardRest = (h) => {
    const spot = selectedRef.current;
    const m = mapRef.current;
    if (!spot || !m || m.isMoving() || h >= lay.h - cardTop - 80) return;
    const y = m.project([spot.lon, spot.lat]).y;
    if (y > lay.h - h - 28 || y < lay.chips + 8) m.easeTo({ center: [spot.lon, spot.lat], offset: centreShift(cameraPad({ screen: lay.h, top: lay.chips + 16, bottom: h, right: SIDE })), duration: 320 });
  };
  const flyTo = (p, zoom, spot = null, extra = {}) => {
    const m = mapRef.current;
    if (!m) return;
    m.flyTo({ center: [p.lon, p.lat], zoom: zoom ?? m.getZoom(), offset: shift(spot), speed: 1.6, curve: 1.3, ...extra });
  };
  // Opening a place tilts Google's vector map (a Map ID) so the buildings round it stand up;
  // closing it levels the map again. The flat maps never tilt.
  const tiltFor = (m) => (m?.canTilt?.() ? { pitch: PLACE_TILT } : {});
  const fitTo = (points, maxZoom = 15.5) => {
    const m = mapRef.current;
    const b = boundsOf(points);
    if (!m || !b) return;
    m.fitBounds(b, { padding: fitPad(pad(), lay.h), maxZoom, duration: 800 });
  };

  // ---- where you are ----
  // Opened on the home city or Delhi, and the device answered later: go there, unless the
  // person has already moved the map.
  useEffect(() => {
    const pos = device.pos;
    if (!pos || touched.current || !["home", "default"].includes(start.source) || !inIndia(pos)) return;
    touched.current = true;
    if (mapRef.current) flyTo(pos, DEVICE_ZOOM);
    else startRef.current = { ...startRef.current, lat: pos.lat, lon: pos.lon, zoom: DEVICE_ZOOM };
    if (fail) setView(viewAround(pos));
  }, [device.pos]);
  // The map waits a moment for that quiet answer (when location is already allowed), so it
  // opens where you are instead of opening on your home city and then flying away.
  const deviceRead = useRef(null);
  if (!deviceRead.current) {
    let done;
    const promise = new Promise((resolve) => (done = resolve));
    setTimeout(done, 1500);
    deviceRead.current = { promise, done };
  }
  useEffect(() => {
    if (device.status !== "checking") deviceRead.current.done();
  }, [device.status]);
  const beforeStart = () => (["home", "default"].includes(start.source) ? deviceRead.current.promise : null);

  const onLocate = async () => {
    askCompass(); // iOS shares the compass only when asked from a tap
    const r = await device.locate();
    if (r.pos) {
      if (!inIndia(r.pos)) return notify("You seem to be outside India. The map covers India.");
      touched.current = true;
      if (fail) return setView(viewAround(r.pos));
      return flyTo(r.pos, Math.max(mapRef.current?.getZoom() || 0, 15));
    }
    notify(r.error === "denied" ? "Location is off for TripTribe. Allow it in your browser's site settings to see where you are."
      : r.error === "unsupported" ? "This browser can't share your location."
      : "Couldn't find you just now. Try again in a moment.");
  };

  // ---- trip mode ----
  const tripMode = !!summary;
  const bareStops = useMemo(
    () => (trip ? dayStops(trip, day, data.places).map((s) => ({ ...s, spot: spotFromPlace(s.place) })) : []),
    [trip, day, data.places],
  );
  // The day's stops are catalogue places: each gets its Google photo, as the Tribe picks do.
  const stopSpots = usePicks(useMemo(() => bareStops.map((s) => s.spot), [bareStops]));
  const stops = useMemo(
    () => bareStops.map((s, i) => (stopSpots[i] && stopSpots[i] !== s.spot ? { ...s, spot: stopSpots[i] } : s)),
    [bareStops, stopSpots],
  );
  const route = useMemo(() => routeLines(stops, trip?.mode), [stops, trip?.mode]);
  const tripDay = trip ? addDays(trip.date, day) : null;
  const nextIdx = tripDay === today ? stops.findIndex((s) => s.status === "Planned") : -1;
  const stopIds = useMemo(() => new Set(stops.map((s) => s.spot.id)), [stops]);
  const framed = useRef("");

  useEffect(() => {
    if (!tripState.error || !summary) return;
    notify("Couldn't open your trip just now, so here is the map.");
    setTripId(null);
  }, [tripState.error]);
  // Frame the day once per trip and day: all its stops, or the city when it has none.
  useEffect(() => {
    if (!map || !trip) return;
    const key = trip.id + ":" + day;
    if (framed.current === key) return;
    framed.current = key;
    if (stops.length) fitTo(stops.map((s) => s.place));
    else {
      const at = cityPoint(trip.city, data.cities, data.home_cities);
      if (at) flyTo(at, 12.5);
    }
  }, [map, trip, day]);

  const openTrip = (id) => {
    const t = (data.trips || []).find((x) => x.id === id);
    if (!t) return;
    framed.current = "";
    setTripId(id);
    setDay(dayFor(t, today));
    setSelected(null);
    setSearchOpen(false);
    setSnap("peek");
    if (fail) {
      const at = cityPoint(t.city, data.cities, data.home_cities);
      if (at) setView(viewAround(at));
    }
  };
  const closeTrip = () => {
    framed.current = "";
    setTripId(null);
    setSelected(null);
  };
  const goCity = (name) => {
    const at = cityPoint(name, data.cities, data.home_cities);
    if (!at) return;
    setSelected(null);
    setSearchOpen(false);
    if (fail) return setView(viewAround(at));
    flyTo(at, 12.5);
  };

  // ---- picking a spot ----
  const select = (spot, { zoom, fly = false } = {}) => {
    setSelected(spot);
    setCardSnap("full");
    setSearchOpen(false);
    if (fail) return setView(viewAround(spot));
    const m = mapRef.current;
    if (!m) return;
    if (fly) flyTo(spot, zoom, spot, tiltFor(m));
    else m.easeTo({ center: [spot.lon, spot.lat], offset: shift(spot), duration: 450, ...tiltFor(m) });
  };
  useEffect(() => {
    const m = mapRef.current;
    if (!selected && m?.canTilt?.() && m.getPitch() > 0) m.easeTo({ pitch: 0, duration: 500 });
  }, [selected]);
  const pickResult = (spot) => select(spot, { fly: true, zoom: spot.source === "city" ? 12 : Math.max(16, mapRef.current?.getZoom() || 0) });
  const zoomInto = (c) => {
    const m = mapRef.current;
    if (!m) return;
    m.fitBounds(boundsOf(c.members), { padding: fitPad(pad(), lay.h), maxZoom: Math.min(18, m.getZoom() + 3), duration: 600 });
  };

  // ---- Tribe picks: our guide's places, with Google's id and photo once matched ----
  // Only those in reach (in view, or within 30 km of the middle) are asked about.
  const tribeAll = useMemo(() => Object.values(data.places || {}).map(spotFromPlace), [data.places]);
  const tribeReach = useMemo(
    () => (view ? tribeAll.filter((s) => inBox(s, view.box, 0.5) || haversineKm(view.center, s) <= 30) : []),
    [view, tribeAll],
  );
  const tribeHere = usePicks(tribeReach);
  const withGoogle = (s) => {
    const pk = pickFor(s);
    return pk ? { ...s, googleId: pk.id, photo: pk.photo } : s;
  };

  // ---- saved places: our catalogue's you saved, and the ones saved from the map ----
  // (A saved Google place keeps only its id and name: it is drawn with its type's glyph.)
  const savedAll = useMemo(() => {
    const own = save.places.map((id) => data.places?.[id]).filter(Boolean).map((p) => withGoogle(spotFromPlace(p)));
    const seen = new Set(own.map((s) => s.id));
    return [...own, ...mapSaved.list.filter((s) => !seen.has(s.id)).map(savedSpot)].filter((s) => Number.isFinite(s.lat));
  }, [save.places, data.places, mapSaved.list, tribeHere]);
  const savedIds = useMemo(() => new Set(savedAll.map((s) => s.id)), [savedAll]);

  // ---- layers: one at a time ----
  const loadHere = () => view && kind && nearby.load(kind, capBox(view.box));
  const onLayer = (k) => {
    setSelected(null);
    setSearchOpen(false);
    setFilters(new Set());
    setSnap("peek");
    setLayer(k);
    if (!k || k === "saved") nearby.clear();
    if (k === "saved") {
      const inView = view && savedAll.some((s) => inBox(s, view.box));
      if (!inView && savedAll.length && !fail) fitTo(savedAll, 15);
      return;
    }
    if (k && !fail && view && view.zoom < MIN_NEARBY_ZOOM) mapRef.current?.easeTo({ zoom: 13.5, duration: 700 });
  };
  useEffect(() => {
    if (layer === "saved" && !savedAll.length) setLayer(null);
  }, [layer, savedAll.length]);
  // A layer loads for the visible area once the map is close enough; after that, only when
  // asked ("Search this area"), to go easy on the map services.
  useEffect(() => {
    if (!kind || !view || (!fail && view.zoom < MIN_NEARBY_ZOOM)) return;
    if (nearby.kind === kind && nearby.box) return;
    nearby.load(kind, capBox(view.box));
  }, [kind, view]);

  let note = null;
  if (kind) {
    const noun = KINDS[kind].noun;
    if (!fail && view && view.zoom < MIN_NEARBY_ZOOM) {
      note = { key: "zoom", text: `Zoom in to see ${noun}`, icon: "plus", onPress: () => mapRef.current?.easeTo({ zoom: 13.5, duration: 700 }) };
    } else if (nearby.status === "loading") note = { key: "loading", busy: true, text: `Finding ${noun}…` };
    else if (nearby.status === "error") note = { key: "error", tone: "error", icon: "retry", text: `Couldn't load ${noun}. Try again`, onPress: loadHere };
    else if (nearby.status === "done" && view && movedFar(nearby.box, capBox(view.box))) {
      note = { key: "area", text: "Search this area", onPress: loadHere };
    } else if (nearby.status === "done" && !nearby.results.length) note = { key: "none", text: `No ${noun} found in this area` };
  }

  // ---- what's on the map ----
  const zb = zoomBucket(view?.zoom ?? start.zoom);
  const selId = selected?.id;
  const layerSpots = useMemo(
    () => (kind && nearby.kind === kind ? nearby.results.map((r) => spotFromOsm(r, kind)) : []),
    [kind, nearby.kind, nearby.results],
  );
  const layerShown = useMemo(() => applyFilters(layerSpots, filters, now), [layerSpots, filters, now]);
  // The places drawn: Tribe picks, the layer's (filtered), or your saved ones. A trip's stops
  // and the picked place are drawn on their own, on top.
  const pinSpots = useMemo(() => {
    if (!view) return [];
    const all = layer === "saved" ? savedAll : kind ? layerShown : tribeHere;
    return all.filter((s) => s.id !== selId && !stopIds.has(s.id) && inBox(s, view.box, 0.5));
  }, [view, layer, kind, savedAll, layerShown, tribeHere, selId, stopIds]);
  const clusters = useMemo(() => {
    const ordered = [...pinSpots].sort((a, b) => Number(isPick(b) && !!pinPhoto(b)) - Number(isPick(a) && !!pinPhoto(a)) || b.gem - a.gem);
    const groups = cluster(ordered, zb, kind ? 40 : 52);
    return clearOf(groups, [...stops.map((s) => s.spot), ...(selected ? [selected] : [])], zb, 30);
  }, [pinSpots, zb, kind, stops, selected]);
  const photoIds = useMemo(
    () => photoPinIds(clusters.filter((c) => c.count === 1).map((c) => c.members[0]), { max: PHOTO_PINS, photo: pinPhoto }),
    [clusters],
  );

  // ---- the sheet's list ----
  const byCentre = (spots) => spots
    .map((s) => ({ s, d: haversineKm(centre, s) }))
    .sort((a, b) => a.d - b.d)
    .map((x) => x.s);
  // Tribe picks within reach of the middle of the map, in view or not: they are few, and worth
  // knowing about when the map opens on a street with none.
  const tribeNear = view ? tribeHere.filter((s) => !stopIds.has(s.id) && haversineKm(centre, s) <= 30) : [];
  const listSpots = withDistance(
    layer === "saved" ? byCentre(savedAll) : kind ? rankSpots(layerShown, centre).slice(0, 40)
      : byCentre(tribeNear).sort((a, b) => Number(!!pinPhoto(b)) - Number(!!pinPhoto(a))).slice(0, 24), // photos lead the carousel
    device.pos || centre,
  );
  const cityHere = nearestCities(centre, data.cities, 40)[0];
  const upcoming = tripMode ? null : activeTrip(data.trips, today);
  const google = listSpots.some((s) => s.source === "google");
  let kicker = null, title, sub = null, empty = null;
  if (!view) {
    title = "Opening the map…";
  } else if (layer === "saved") {
    kicker = "Yours";
    title = "Saved places";
    sub = `${savedAll.length} ${savedAll.length === 1 ? "place" : "places"} · nearest first`;
  } else if (kind) {
    kicker = (filters.has("open") ? "Open now · " : "") + KINDS[kind].kicker;
    title = `${KINDS[kind].label} nearby`;
    empty = nearby.status === "done" ? `No ${KINDS[kind].noun} found here. Try another area.`
      : nearby.status === "error" ? "The map service is busy right now. Try again in a minute, or search instead."
      : !fail && view.zoom < MIN_NEARBY_ZOOM ? `Zoom in to see ${KINDS[kind].noun}.` : null;
  } else if (tribeNear.length) {
    kicker = "Your tribe's favourites";
    title = cityHere ? `Tribe picks in ${cityHere}` : "Tribe picks nearby";
  } else {
    kicker = "Explore";
    title = cityHere ? `Around ${cityHere}` : "Explore";
    sub = "No Tribe picks near here yet. Pick a chip above, or jump to a city.";
  }
  const cityRail = view && !layer && !tribeNear.length ? nearestCities(centre, data.cities).slice(0, 8) : null;

  // ---- search ----
  const near = searchNear || centre;
  const geo = useGeoSearch(query, { lat: near.lat, lon: near.lon });
  const local = useMemo(
    () => localMatches(query, { places: data.places, cities: data.cities, homeCities: data.home_cities }).map(withGoogle),
    [query, data.places, data.cities, data.home_cities, tribeHere],
  );
  const results = withDistance(mergeResults(local, geo.stale ? [] : geo.results), device.pos).slice(0, 14);
  const searching = query.trim().length >= 2 && (geo.loading || geo.stale);
  const searchCities = useMemo(() => nearestCities(centre, data.cities).slice(0, 8), [cityHere, data.cities]);
  const openSearch = () => {
    if (!searchOpen) setSearchNear({ lat: centre.lat, lon: centre.lon });
    setSelected(null);
    setSearchOpen(true);
  };

  // ---- the map's own events ----
  const onReady = (m, built) => {
    mapRef.current = m;
    // The device answered after the map was built but before it loaded: go there now.
    const next = catchUp(built, startRef.current);
    if (next) m.jumpTo({ center: [next.lon, next.lat], zoom: next.zoom });
    // Opened on a city: show its Tribe picks in the open map above the sheet, not under it.
    else if (!touched.current && ["picked", "located", "home", "default"].includes(start.source)) {
      const picks = tribeAll.filter((s) => haversineKm(start, s) <= 30);
      if (picks.length > 1) m.fitBounds(boundsOf(picks), { padding: fitPad(pad(), lay.h), maxZoom: 14.5, duration: 0 });
      else m.easeTo({ center: [start.lon, start.lat], offset: shift(), duration: 0 });
    }
    setMap(m);
  };
  const onFail = (reason) => {
    setFail(reason);
    setView((v) => v || viewAround(startRef.current));
  };
  const retry = () => {
    if (view) startRef.current = { ...startRef.current, lat: view.center.lat, lon: view.center.lon };
    framed.current = "";
    mapRef.current = null;
    setMap(null);
    setFail(null);
    setMapKey((k) => k + 1);
  };

  const lead = upcoming && {
    city: upcoming.city,
    text: upcoming.date <= today ? "Show today's plan" : `Starts ${shortDate(upcoming.date)} · show the plan`,
    onPress: () => openTrip(upcoming.id),
  };
  const tripCtx = trip ? { trip, day, act: tripState.act } : null;
  const header = tripMode ? (
    <TripHeader trip={trip} summary={summary} day={day} stops={stops} tripDay={tripDay} onClose={closeTrip}
      onDay={(d) => {
        setSelected(null);
        setDay(d);
      }} />
  ) : (
    <ExploreHeader kicker={kicker} title={title} sub={sub}
      action={!layer && tribeNear.length > 1 && snap !== "full" ? <SeeAll count={tribeNear.length} onPress={() => setSnap("full")} /> : null}
      onClose={layer ? () => onLayer(null) : null} closeLabel="Back to Tribe picks"
      below={kind ? <FilterPills items={FILTERS} on={filters} onToggle={(k) => setFilters((f) => toggleFilter(f, k))} /> : null} />
  );

  // ---- the pins ----
  const pinFor = (s, i, { on = false } = {}) => {
    const pick = isPick(s);
    const url = pinPhoto(s);
    const props = { spot: s, pick, on, saved: savedIds.has(s.id), delay: on ? 0 : pop(i), onPress: on ? () => {} : () => select(s) };
    return url && (on || photoIds.has(s.id)) ? <PhotoPin key={(on ? "sel" : "") + s.id} url={url} {...props} />
      : <IconPin key={(on ? "sel" : "") + s.id} named={!kind && zb >= 15} {...props} />;
  };
  const groupNoun = layer === "saved" ? "saved places" : kind ? KINDS[kind].noun : "Tribe picks";
  const cardUp = !!selected && cardSnap === "full";

  return (
    <section ref={root} aria-label="Map"
      className={"tt-map" + (fail ? " is-fallback" : "") + (selected ? " has-card" : "") + (cardUp ? " has-card-full" : "")
        + (!selected && snap === "full" ? " has-list-full" : "") + (searchOpen ? " has-search" : "")}>
      <span className="tt-map-insets" aria-hidden="true" />
      {fail ? (
        <MapFallback reason={fail} title={tripMode ? `Day ${day + 1} in ${summary.city}` : title}
          sub={tripMode ? `${stops.length} ${stops.length === 1 ? "stop" : "stops"}` : sub}
          spots={tripMode ? stops.map((s) => ({ ...s.spot, n: s.n })) : listSpots} selectedId={selId}
          onSpot={(s) => select(s)} onRetry={retry} loading={!!kind && nearby.status === "loading"} />
      ) : (
        <MapCanvas key={mapKey} startRef={startRef} label="Map of India. Drag to move, pinch or double-tap to zoom."
          beforeStart={beforeStart} onReady={onReady} onFail={onFail} onView={setView}
          onTap={() => {
            setSelected(null);
            setSearchOpen(false);
          }}
          onGesture={() => (touched.current = true)}>
          <RouteLayer data={tripMode ? route : null} />
          {clusters.map((c, i) => c.count > 1 ? (
            <GroupPin key={c.id} c={c} noun={groupNoun} delay={pop(i)} faces={groupFaces(c.members, pinPhoto).map((s) => spotPhotoUrl(s, 120))}
              onPress={() => zoomInto(c)} />
          ) : pinFor(c.members[0], i))}
          {tripMode && stops.map((s, i) => (
            <StopPin key={s.id} stop={s} url={pinPhoto(s.spot)} on={selId === s.spot.id} next={i === nextIdx} onPress={() => select(s.spot)} />
          ))}
          {device.pos && <YouDot pos={device.pos} heading={heading} />}
          {selected && !stopIds.has(selId) && pinFor(selected, 0, { on: true })}
        </MapCanvas>
      )}

      <div className="tt-map-top">
        <SearchBar onOpen={openSearch} />
        <div className="tt-map-layers">
          <LayerChips layer={layer} busy={nearby.status === "loading"} onLayer={onLayer} savedCount={savedAll.length} />
        </div>
      </div>

      {/* Under the chips, beneath the sheets: a sheet pulled up over them covers them. */}
      <div className="tt-map-mid" style={{ top: lay.chips + 8 }}>
        <LayerNote note={searchOpen ? null : note} />
        {!fail && (
          <div className="tt-map-side">
            <MapControls map={map} locating={device.status === "asking"} showing={!!device.pos} onLocate={onLocate} />
            <MapCredit />
          </div>
        )}
      </div>

      <span className="tt-map-scrim" aria-hidden="true" />

      <AnimatePresence initial={false}>
        {selected ? (
          <PlaceCard key="card" spot={selected} info={info} from={device.pos} tripCtx={tripCtx} save={save}
            geometry={cardGeo} onRest={onCardRest} onSnapChange={setCardSnap} searchOpen={searchOpen} onClose={() => setSelected(null)} />
        ) : !fail ? (
          <MapSheet key="list" className="tt-map-list-sheet" geometry={listGeo}
            snap={snap} onSnap={setSnap} onRest={(h) => (listAt.current = h)} grab={header}
            aria-label={tripMode ? "The day's stops" : "Places on the map"}
            onKeyDown={(e) => {
              if (e.key === "Escape" && snap !== "peek") {
                e.preventDefault();
                setSnap("peek");
              }
            }}>
            {tripMode ? (
              <TripBody key={day} trip={trip} stops={stops} day={day} nextIdx={nextIdx} selectedId={selId}
                onStop={(s) => select(s.spot)} onPlan={() => go("trip/" + summary.id)} />
            ) : layer ? (
              <LayerBody key={layer} spots={listSpots} save={save} now={now} onSpot={(s) => select(s)} google={google}
                loading={!!kind && nearby.status === "loading"} empty={layer === "saved" ? null : empty}
                filtered={filters.size > 0 && layerSpots.length > 0} onClearFilters={() => setFilters(new Set())} />
            ) : (
              <PicksBody spots={listSpots} save={save} now={now} onSpot={(s) => select(s)} lead={lead}
                cities={cityRail} onCity={goCity} empty={empty} />
            )}
          </MapSheet>
        ) : null}
      </AnimatePresence>

      <SearchScreen open={searchOpen} query={query} onQuery={setQuery} onClose={() => setSearchOpen(false)} results={results}
        loading={searching} error={geo.stale ? "" : geo.error} onPick={pickResult} near={device.pos || near} now={now} save={save}
        trips={data.trips} currentTrip={tripId} onTrip={openTrip} cities={searchCities} onCity={goCity}
        canLocate={device.status !== "unsupported"}
        onLocate={() => {
          setSearchOpen(false);
          closeTrip();
          onLocate();
        }} />
    </section>
  );
}
