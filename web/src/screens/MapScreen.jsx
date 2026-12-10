import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { useApp } from "../app/context.js";
import { addDays, shortDate, todayIso } from "../app/format.js";
import { cityPhoto } from "../app/photos.js";
import { Pressable } from "../kit/Pressable";
import { haversineKm } from "./place/near.js";
import { readManual } from "./home/here.js";
import { Attribution, Compass, Locate, Zoom } from "./map/Controls";
import { DaySheet } from "./map/DaySheet";
import { MapFallback } from "./map/Fallback";
import { LayerChips, LayerNote } from "./map/LayerChips";
import { MapCanvas, RouteLayer } from "./map/MapCanvas";
import { OptionsSheet } from "./map/OptionsSheet";
import { ExploreBody, ExploreHeader, TripBody, TripHeader } from "./map/Panels";
import { ClusterPin, DropPin, KindPin, PhotoPin, StopPin, YouDot } from "./map/Pins";
import { PlaceCard } from "./map/PlaceCard";
import { SearchBar } from "./map/SearchBar";
import { MIN_NEARBY_ZOOM, boundsOf, boxAround, capBox, cluster, inIndia, movedFar, zoomBucket } from "./map/geom.js";
import { useDevice, useGeoSearch, useMapSaved, useMapTrip, useNearby } from "./map/hooks.js";
import { KINDS, PLACE_COLOR } from "./map/kinds.js";
import { localMatches, mergeResults, spotFromCity, spotFromOsm, spotFromPlace, withDistance } from "./map/results.js";
import { DEVICE_ZOOM, catchUp, cityPoint, nearestCities, openOn, readLocated } from "./map/start.js";
import { activeTrip, dayFor, dayStops, routeLines } from "./map/trip.js";

// Layout, real px. Panels float above the glass navbar; the search bar and chips sit on top.
const NAV = 108; // navbar height + its bottom inset + a gap
const TOP = 172; // search bar, layer chips and the note under them
const TOP_CARD = 84; // the search bar alone: the chips step aside while a card is open
const PEEK = 164;
const CONTROLS = 64; // the compass and locate row riding on a panel
// How tall a card is before it has been measured (controls included), by what it shows.
const CARD_GUESS = { place: 520, city: 470, other: 400 };
const cardKind = (spot) => (spot.place ? "place" : spot.source === "city" ? "city" : "other");

const viewAround = (p) => ({ zoom: 13, center: { lat: p.lat, lon: p.lon }, box: boxAround(p, 0.12) });
const inBox = (s, [w, so, e, n], grow = 0) => {
  const dx = (e - w) * grow, dy = (n - so) * grow;
  return s.lon >= w - dx && s.lon <= e + dx && s.lat >= so - dy && s.lat <= n + dy;
};
const savedSpot = (s) => ({ ...s, source: "saved", icon: s.icon || "pin", color: KINDS[s.kind]?.color || PLACE_COLOR });

function useWindowSize() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

// The Map tab: a real map of India. Opens on today's trip, else the city Home shows, else
// where you are, else your home city, else Delhi. Search anything, turn on a layer of what's
// around (sights, food, cafés, stays, nature, shopping, transit, essentials), see our Tribe
// picks as photos, and follow a trip day's numbered stops along its route.
export default function MapScreen() {
  const { data, go, notify } = useApp();
  const today = todayIso();
  const size = useWindowSize();
  const device = useDevice();
  const nearby = useNearby();
  const mapSaved = useMapSaved();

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

  const [tribe, setTribe] = useState(true);
  const [layer, setLayer] = useState(null);
  const [savedOn, setSavedOn] = useState(true);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchNear, setSearchNear] = useState(null);
  const [snap, setSnap] = useState("peek");
  const [options, setOptions] = useState(false);

  const centre = view?.center || start;
  const half = Math.max(PEEK + 120, Math.min(Math.round(size.h * 0.5), size.h - NAV - TOP - CONTROLS));

  // ---- camera ----
  // The camera aims at the open part of the map: under the search bar, above the sheet or the
  // card (whose height is measured once it shows). Fits pass this as padding; moves to a point
  // pass it as an offset, because padding given to a move stays on the map and would then be
  // added to every later fit's padding.
  const cardHeights = useRef({ ...CARD_GUESS });
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const pad = (spot = null) => {
    const top = spot ? TOP_CARD : TOP;
    const below = spot ? cardHeights.current[cardKind(spot)] : (snap === "half" ? half : PEEK) + CONTROLS;
    return { top, bottom: Math.min(size.h - top - 70, NAV + below), left: 28, right: 28 };
  };
  const shift = (spot = null) => {
    const p = pad(spot);
    return [0, Math.round((p.top - p.bottom) / 2)];
  };
  const onCardHeight = (h) => {
    const spot = selectedRef.current;
    if (!spot) return;
    const kind = cardKind(spot);
    const before = cardHeights.current[kind];
    cardHeights.current[kind] = h;
    const m = mapRef.current;
    if (m && Math.abs(h - before) > 24 && !m.isMoving()) {
      m.easeTo({ center: [spot.lon, spot.lat], offset: shift(spot), duration: 300 });
    }
  };
  const flyTo = (p, zoom, spot = null) => {
    const m = mapRef.current;
    if (!m) return;
    m.flyTo({ center: [p.lon, p.lat], zoom: zoom ?? m.getZoom(), offset: shift(spot), speed: 1.6, curve: 1.3 });
  };
  const fitTo = (points, maxZoom = 15.5) => {
    const m = mapRef.current;
    const b = boundsOf(points);
    if (!m || !b) return;
    m.fitBounds(b, { padding: pad(), maxZoom, duration: 800 });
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
  const stops = useMemo(
    () => (trip ? dayStops(trip, day, data.places).map((s) => ({ ...s, spot: spotFromPlace(s.place) })) : []),
    [trip, day, data.places],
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
    if (fail) return setView(viewAround(at));
    flyTo(at, 12.5);
  };

  // ---- picking a spot ----
  const select = (spot, { zoom, fly = false } = {}) => {
    setSelected(spot);
    setSearchOpen(false);
    if (fail) return setView(viewAround(spot));
    const m = mapRef.current;
    if (!m) return;
    if (fly) flyTo(spot, zoom, spot);
    else m.easeTo({ center: [spot.lon, spot.lat], offset: shift(spot), duration: 450 });
  };
  const pickResult = (spot) => select(spot, { fly: true, zoom: spot.source === "city" ? 12 : Math.max(16, mapRef.current?.getZoom() || 0) });
  const zoomInto = (c) => {
    const m = mapRef.current;
    if (!m) return;
    m.fitBounds(boundsOf(c.members), { padding: pad(), maxZoom: Math.min(18, m.getZoom() + 3), duration: 600 });
  };

  // ---- layers ----
  const loadHere = () => view && layer && nearby.load(layer, capBox(view.box));
  const onLayer = (k) => {
    setSelected(null);
    if (layer === k) {
      setLayer(null);
      return nearby.clear();
    }
    setLayer(k);
    setSnap("peek");
    if (!fail && view && view.zoom < MIN_NEARBY_ZOOM) mapRef.current?.easeTo({ zoom: 13.5, duration: 700 });
  };
  // A layer loads for the visible area once the map is close enough; after that, only when
  // asked ("Search this area"), to go easy on the free map services.
  useEffect(() => {
    if (!layer || !view || (!fail && view.zoom < MIN_NEARBY_ZOOM)) return;
    if (nearby.kind === layer && nearby.box) return;
    nearby.load(layer, capBox(view.box));
  }, [layer, view]);

  let note = null;
  if (layer) {
    const noun = KINDS[layer].noun;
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
  const tribeAll = useMemo(() => Object.values(data.places || {}).map(spotFromPlace), [data.places]);
  const tribeIn = useMemo(
    () => (view && tribe ? tribeAll.filter((s) => !stopIds.has(s.id) && inBox(s, view.box, 0.5)) : []),
    [view, tribe, tribeAll, stopIds],
  );
  const tribeClusters = useMemo(
    () => cluster(tribeIn.filter((s) => s.id !== selId).sort((a, b) => b.gem - a.gem), zb, 54),
    [tribeIn, selId, zb],
  );
  const layerSpots = useMemo(
    () => (layer && nearby.kind === layer ? nearby.results.map((r) => spotFromOsm(r, layer)) : []),
    [layer, nearby.kind, nearby.results],
  );
  const layerClusters = useMemo(() => cluster(layerSpots.filter((s) => s.id !== selId), zb, 34), [layerSpots, selId, zb]);
  const savedSpots = useMemo(() => {
    if (!savedOn) return [];
    const shown = new Set(layerSpots.map((s) => s.id));
    return mapSaved.list.filter((s) => !shown.has(s.id) && s.id !== selId).map(savedSpot);
  }, [savedOn, mapSaved.list, layerSpots, selId]);

  // ---- the sheet's list ----
  const byCentre = (spots) => spots
    .map((s) => ({ s, d: haversineKm(centre, s) }))
    .sort((a, b) => a.d - b.d)
    .map((x) => x.s);
  // Tribe picks within reach of the middle of the map, in view or not: they are few, and worth
  // knowing about when the map opens on a street with none.
  const tribeNear = view && tribe ? tribeAll.filter((s) => !stopIds.has(s.id) && haversineKm(centre, s) <= 30) : [];
  const listSpots = withDistance(byCentre(layer ? layerSpots : tribeNear).slice(0, 40), device.pos);
  const cityHere = nearestCities(centre, data.cities, 40)[0];
  const upcoming = tripMode ? null : activeTrip(data.trips, today);
  let title, sub = null, empty = null;
  if (!view) {
    title = "Opening the map…";
  } else if (layer) {
    title = `${KINDS[layer].label} around here`;
    sub = nearby.status === "loading" ? "Looking around…" : nearby.status === "error" ? "Couldn't load this layer"
      : `${layerSpots.length} ${layerSpots.length === 1 ? "place" : "places"} · nearest the middle first`;
    empty = nearby.status === "done" ? `No ${KINDS[layer].noun} found here. Try another area.`
      : nearby.status === "error" ? "The free map service is busy right now. Try again in a minute, or search instead." : null;
  } else if (tribe && tribeNear.length) {
    title = cityHere ? `Tribe picks in ${cityHere}` : "Tribe picks nearby";
    sub = `${tribeNear.length} ${tribeNear.length === 1 ? "place" : "places"} our guide loves · nearest first`;
  } else if (tribe) {
    title = cityHere ? `Around ${cityHere}` : "Explore";
    sub = "No Tribe picks near here yet. Pick a layer above, or jump to a city.";
  } else {
    title = "Explore the map";
    sub = "Pick a layer above to see what's around.";
  }
  const cityRail = view && !layer && tribe && !tribeNear.length ? nearestCities(centre, data.cities).slice(0, 8) : null;

  // ---- search ----
  const near = searchNear || centre;
  const geo = useGeoSearch(query, { lat: near.lat, lon: near.lon });
  const local = useMemo(
    () => localMatches(query, { places: data.places, cities: data.cities, homeCities: data.home_cities }),
    [query, data.places, data.cities, data.home_cities],
  );
  const results = withDistance(mergeResults(local, geo.stale ? [] : geo.results), device.pos).slice(0, 14);
  const searching = query.trim().length >= 2 && (geo.loading || geo.stale);
  const quick = useMemo(
    () => nearestCities(centre, data.cities).slice(0, 8).map((n) => spotFromCity(n, data.cities[n], true)),
    [cityHere, data.cities],
  );
  const openSearch = (open) => {
    if (open && !searchOpen) setSearchNear({ lat: centre.lat, lon: centre.lon });
    setSearchOpen(open);
  };

  // ---- the map's own events ----
  const onReady = (m, built) => {
    mapRef.current = m;
    // The device answered after the map was built but before it loaded: go there now.
    const next = catchUp(built, startRef.current);
    if (next) m.jumpTo({ center: [next.lon, next.lat], zoom: next.zoom });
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

  const controls = (
    <div className="tt-map-ctls">
      <Attribution />
      <span className="tt-map-ctls-r">
        <Zoom map={map} />
        <Compass map={map} />
        <Locate status={device.status} showing={!!device.pos} onPress={onLocate} />
      </span>
    </div>
  );

  const lead = upcoming && (
    <Pressable className="tt-map-rcard is-trip" onClick={() => openTrip(upcoming.id)}>
      <span className="tt-map-thumb" style={{ width: 52, height: 52, backgroundImage: `url(${cityPhoto(upcoming.city).small || cityPhoto(upcoming.city).src})` }} />
      <span className="tt-map-rcard-tx">
        <b>Your {upcoming.city} trip</b>
        <small className="tt-num">{upcoming.date <= today ? "Show today's plan" : `Starts ${shortDate(upcoming.date)} · show the plan`}</small>
      </span>
    </Pressable>
  );

  const tripCtx = trip ? { trip, day, act: tripState.act } : null;
  const header = tripMode ? (
    <TripHeader trip={trip} summary={summary} day={day} stops={stops} tripDay={tripDay} onClose={closeTrip}
      onDay={(d) => {
        setSelected(null);
        setDay(d);
      }} />
  ) : (
    <ExploreHeader title={title} sub={sub} onClear={layer ? () => onLayer(layer) : null} />
  );

  return (
    <section className={"tt-map" + (fail ? " is-fallback" : "")} aria-label="Map">
      {fail ? (
        <MapFallback reason={fail} title={tripMode ? `Day ${day + 1} in ${summary.city}` : title}
          sub={tripMode ? `${stops.length} ${stops.length === 1 ? "stop" : "stops"}` : sub}
          spots={tripMode ? stops.map((s) => ({ ...s.spot, n: s.n })) : listSpots} selectedId={selId}
          onSpot={(s) => select(s)} onRetry={retry} loading={!!layer && nearby.status === "loading"} />
      ) : (
        <MapCanvas key={mapKey} startRef={startRef} label="Map of India. Drag to move, pinch or double-tap to zoom."
          beforeStart={beforeStart} onReady={onReady} onFail={onFail} onView={setView}
          onTap={() => {
            setSelected(null);
            setSearchOpen(false);
          }}
          onGesture={() => (touched.current = true)}>
          <RouteLayer data={tripMode ? route : null} />
          {tribeClusters.map((c) => c.count > 1 ? (
            <ClusterPin key={c.id} c={c} color="#ff6a3d" photo label="Tribe picks" onPress={() => zoomInto(c)} />
          ) : (
            <PhotoPin key={c.id} spot={c.members[0]} named={zb >= 14.5} onPress={() => select(c.members[0])} />
          ))}
          {layerClusters.map((c) => c.count > 1 ? (
            <ClusterPin key={c.id} c={c} color={KINDS[layer].color} label={KINDS[layer].noun} onPress={() => zoomInto(c)} />
          ) : (
            <KindPin key={c.id} spot={c.members[0]} named={zb >= 16 && c.members[0].notable} saved={mapSaved.has(c.id)}
              onPress={() => select(c.members[0])} />
          ))}
          {savedSpots.map((s) => <KindPin key={"saved" + s.id} spot={s} saved onPress={() => select(s)} />)}
          {tripMode && stops.map((s, i) => (
            <StopPin key={s.id} stop={s} on={selId === s.spot.id} next={i === nextIdx} onPress={() => select(s.spot)} />
          ))}
          {device.pos && <YouDot pos={device.pos} />}
          {selected && !stopIds.has(selId) && (selected.source === "tribe"
            ? <PhotoPin key={"sel" + selId} spot={selected} on onPress={() => {}} />
            : <DropPin key={"sel" + selId} spot={selected} on onPress={() => {}} />)}
        </MapCanvas>
      )}

      <div className={"tt-map-top" + (selected && !searchOpen ? " has-card" : "")}>
        <SearchBar query={query} onQuery={setQuery} open={searchOpen} onOpen={openSearch} results={results}
          loading={searching} error={geo.stale ? "" : geo.error} quick={quick} onPick={pickResult}
          onOptions={() => setOptions(true)} tripCity={tripMode ? summary.city : null} />
        {!searchOpen && (
          <div className="tt-map-layers" inert={selected ? "" : undefined}>
            <LayerChips tribe={tribe} onTribe={() => setTribe((t) => !t)} layer={layer} busy={nearby.status === "loading"}
              onLayer={onLayer} savedCount={mapSaved.list.length} savedOn={savedOn} onSaved={() => setSavedOn((s) => !s)} />
            <LayerNote note={note} />
          </div>
        )}
      </div>

      <AnimatePresence initial={false}>
        {selected ? (
          <PlaceCard key="card" spot={selected} from={device.pos} tripCtx={tripCtx} onHeight={onCardHeight}
            mapSaved={mapSaved} above={fail ? null : controls} searchOpen={searchOpen} onClose={() => setSelected(null)} />
        ) : !fail ? (
          <DaySheet key="sheet" snap={snap} onSnap={setSnap} peek={PEEK} half={half} grab={header} above={controls}
            label={tripMode ? "The day's stops" : "Places on the map"}>
            {tripMode ? (
              <TripBody key={day} trip={trip} stops={stops} day={day} nextIdx={nextIdx} selectedId={selId}
                onStop={(s) => select(s.spot)} onPlan={() => go("trip/" + summary.id)} />
            ) : (
              <ExploreBody spots={listSpots} selectedId={selId} onSpot={(s) => select(s)} lead={lead} empty={empty}
                cities={cityRail} onCity={goCity} loading={!!layer && nearby.status === "loading"} />
            )}
          </DaySheet>
        ) : null}
      </AnimatePresence>

      <OptionsSheet open={options} onClose={() => setOptions(false)} current={{ trip: tripId }}
        canLocate={device.status !== "unsupported"}
        onPick={(p) => {
          setOptions(false);
          if (p.trip) return openTrip(p.trip);
          closeTrip();
          if (p.city) return goCity(p.city);
          if (p.near) onLocate();
        }} />
    </section>
  );
}
