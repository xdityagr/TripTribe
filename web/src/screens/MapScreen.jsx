import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { useTrip } from "../app/trip.js";
import { addDays, clock, dayLabel, duration, inr, rangeLabel, todayIso } from "../app/format.js";
import { cityPhoto, placePhoto } from "../app/photos.js";
import { Chip } from "../kit/Chip";
import { Button, IconButton } from "../kit/Button";
import { Pressable } from "../kit/Pressable";
import { Sheet } from "../kit/Sheet";
import { TTIcon } from "../kit/icons";
import { stagger } from "../kit/motion.js";
import { Backdrop } from "./map/Backdrop";
import { DaySheet } from "./map/DaySheet";
import { usePanZoom } from "./map/usePanZoom.js";
import { IDENTITY, centreOn, clampView, declutter, edgeMarker, fitProjection, framePoints, spreadMarkers, toScreen } from "./map/project.js";
import { FILTERS, TAG_ICON, activeTrip, dayFor, fallbackCity, legMode, suggestions } from "./map/trip.js";
import { distanceLabel, haversineKm } from "./place/near.js";
import { photoSpot } from "./place/spot.js";
import { planTripTo } from "./place/useCityTrip.js";

// Layout constants, real px. The sheet floats above the glass navbar.
const TOP = 172; // below the search bar and chips
const SHEET_GAP = 108; // navbar height + its bottom inset + a gap
const PEEK = 150;

// Map tab: the active trip's day on a schematic map (photo pins in visit order, the
// walking route, you, edge markers), with a glass search, filter chips and a draggable
// sheet of the day's stops. Without a trip it shows your home city's places.
export default function MapScreen() {
  const { data } = useApp();
  const today = todayIso();
  const [pick, setPick] = useState(null); // { trip } or { city } from the options sheet
  const auto = activeTrip(data.trips, today);
  const summary = pick?.city ? null : (pick?.trip && (data.trips || []).find((t) => t.id === pick.trip)) || auto;
  const city = summary?.city || pick?.city || fallbackCity(data.cities, data.home);
  if (summary) return <TripMap key={summary.id} summary={summary} onPick={setPick} />;
  if (!city) return null;
  return <MapView key={city} city={city} onPick={setPick} />;
}

function TripMap({ summary, onPick }) {
  const { trip, act, error } = useTrip(summary.id);
  const [day, setDay] = useState(() => dayFor(summary, todayIso()));
  if (error) return <MapView city={summary.city} onPick={onPick} notice="Couldn't open your trip, so here are the city's places." />;
  return <MapView city={summary.city} summary={summary} trip={trip} day={day} onDay={setDay} act={act} onPick={onPick} />;
}

function MapView({ city, summary, trip, day = 0, onDay, act, onPick, notice }) {
  const { data, go, notify } = useApp();
  const reduce = useReducedMotion();
  const stageRef = useRef(null);
  const inputRef = useRef(null);
  const cardRefs = useRef({});
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [geo, setGeo] = useState(null);
  const [filters, setFilters] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [snap, setSnap] = useState("peek");
  const [options, setOptions] = useState(false);
  const [adding, setAdding] = useState(null);

  useLayoutEffect(() => {
    const el = stageRef.current;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const tripMode = !!summary;
  const c = data.cities[city] || [];
  const centre = { lat: c[2], lon: c[3] };
  const places = useMemo(() => Object.values(data.places).filter((p) => p.city === city), [city]);
  const stops = trip ? (trip.days[day] || []).filter((s) => data.places[s.id]).map((s) => ({ ...s, place: data.places[s.id] })) : [];
  const stopIds = stops.map((s) => s.id);
  const base = tripMode ? (trip?.origin_id && data.places[trip.origin_id]) || centre : null;
  const you = geo || base;
  const tripDay = trip ? addDays(trip.date, day) : null;
  const isToday = tripDay === todayIso();
  const nextIdx = isToday ? stops.findIndex((s) => s.status === "Planned") : -1;
  const done = stops.filter((s) => s.status !== "Planned").length;

  const shown = tripMode ? [] : filters.length ? places.filter((p) => FILTERS.some((f) => filters.includes(f.key) && f.match(p))) : places;
  const sugg = tripMode ? suggestions(data.places, city, filters, stopIds) : [];
  const extra = selected && tripMode && !stopIds.includes(selected) && !sugg.some((p) => p.id === selected) ? data.places[selected] : null;

  // Geometry: the half sheet takes about half the screen.
  const half = Math.max(PEEK + 120, Math.min(Math.round(size.h * 0.5), size.h - SHEET_GAP - 210));
  const sheetTop = size.h - SHEET_GAP - (snap === "half" ? half : PEEK);
  const peekTop = size.h - SHEET_GAP - PEEK;
  const visible = { left: 14, top: TOP, right: size.w - 14, bottom: sheetTop - 16 };

  const framed = tripMode ? (stops.length ? [...stops.map((s) => s.place), base] : places) : places;
  const frameKey = tripMode ? `${trip ? "t" : "-"}:${day}:${stops.length ? stops[0].id : ""}` : city;
  const proj = useMemo(
    () => fitProjection(framePoints(framed.filter(Boolean)), {
      width: size.w, height: size.h, pad: { top: TOP + 30, right: 48, bottom: size.h - peekTop + 44, left: 48 },
    }),
    [frameKey, size.w, size.h],
  );
  const box = useMemo(() => {
    const pts = [...places, ...(base ? [base] : [])].map(proj.project);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }, [proj, places]);
  const limit = useCallback((v) => clampView(v, box, size.w, size.h, 90), [box, size.w, size.h]);
  const { view, viewRef, animateTo, setView, wasDrag, handlers } = usePanZoom(stageRef, limit, reduce);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return setView(IDENTITY);
    }
    animateTo(IDENTITY);
  }, [proj]);
  // When the sheet rises or falls, slide the map with it so the stops stay in the open part.
  const lastSnap = useRef(snap);
  useEffect(() => {
    if (lastSnap.current === snap) return;
    lastSnap.current = snap;
    const v = viewRef.current;
    animateTo(limit({ ...v, y: v.y + ((half - PEEK) / 2) * (snap === "half" ? -1 : 1) }));
  }, [snap]);

  const scr = (p) => toScreen(proj.project(p), view);
  const centreOnPlace = (p) => {
    const k = Math.max(view.k, 1.15);
    animateTo(limit(centreOn(view, proj.project(p), size.w / 2, (visible.top + visible.bottom) / 2, k)));
  };

  // Where you are: only asked for when you tap locate, or silently if already allowed.
  const take = (pos, loud) => {
    const p = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    const km = haversineKm(p, centre);
    if (km <= 40) {
      setGeo(p);
      if (loud) centreOnPlace(p);
    } else if (loud) {
      notify(`You're about ${distanceLabel(km)} from ${city}${tripMode ? ", so the dot shows your base" : ""}.`);
      if (base) centreOnPlace(base);
    }
  };
  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" }).then((s) => {
      if (s.state === "granted") navigator.geolocation.getCurrentPosition((pos) => take(pos, false), () => {});
    }).catch(() => {});
  }, [city]);
  const locate = () => {
    if (!navigator.geolocation) return notify("Location isn't available in this browser.");
    navigator.geolocation.getCurrentPosition((pos) => take(pos, true), () => {
      notify(tripMode ? "Location is off, so the dot shows your base." : "Location is off. Allow it to see yourself on the map.");
      if (base) centreOnPlace(base);
    }, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
  };

  const select = (p, { centre = false } = {}) => {
    setSelected(p.id);
    if (centre) centreOnPlace(p);
    requestAnimationFrame(() =>
      cardRefs.current[p.id]?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", inline: "center", block: "nearest" }),
    );
  };
  const tapCard = (p) => (selected === p.id ? go("place/" + p.id) : select(p, { centre: true }));
  const tapPin = (p) => !wasDrag() && select(p);

  const addToDay = async (p) => {
    if (!act || adding) return;
    setAdding(p.id);
    try {
      const t = await act("add", { day, place: p.id });
      const stop = t?.days?.[day]?.find((s) => s.id === p.id);
      notify(`${p.name} added to Day ${day + 1}${stop ? " · " + clock(stop.arrival) : ""}`, { label: "View day", onPress: () => go("trip/" + summary.id) });
    } catch (e) {
      notify(e.message);
    } finally {
      setAdding(null);
    }
  };

  const results = query.trim()
    ? places.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6)
    : [];
  const choose = (p) => {
    setQuery("");
    setSearching(false);
    inputRef.current?.blur();
    select(p, { centre: true });
  };

  // Pins, lowest first: suggestions, then the day's stops (or the city's places).
  const pins = [
    ...sugg.map((p) => ({ place: p, kind: "sug" })),
    ...(extra ? [{ place: extra, kind: "sug" }] : []),
    ...(tripMode
      ? stops.map((s, i) => ({ place: s.place, kind: "stop", n: i + 1, done: s.status !== "Planned", next: i === nextIdx }))
      : shown.map((p) => ({ place: p, kind: "place" }))),
  ];
  // Screen positions, nudged apart where places sit across the street from each other.
  const pos = declutter(pins.map((pin) => ({ id: pin.kind + pin.place.id, ...scr(pin.place) })), 42);
  const at = (kind, place) => pos[kind + place.id] || scr(place);

  const pillW = (m) => 62 + m.place.name.length * 7.6 + (you ? 64 : 0);
  const edges = tripMode
    ? spreadMarkers(
        stops.map((s, i) => {
          const m = edgeMarker(scr(s.place), visible);
          return m && { ...m, n: i + 1, place: s.place };
        }).filter((m) => m && !(snap === "half" && m.side === "bottom")), // the half sheet lists those
        42,
        pillW,
      )
    : [];

  // The walking route: walked legs solid, ridden legs dashed.
  const legs = stops.slice(1).map((s, i) => {
    const a = at("stop", stops[i].place), b = at("stop", s.place);
    const mode = legMode(s, trip?.mode);
    if (mode === "Walk") return { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, walk: true, key: s.id };
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
    return { d: `M${a.x} ${a.y}Q${mx - dy * 0.14} ${my + dx * 0.14} ${b.x} ${b.y}`, walk: false, key: s.id };
  });
  const youAt = you && scr(you);

  const dayChips = tripMode && trip ? trip.days.map((_, i) => i) : [];
  const header = !tripMode ? (
    <>
      <b>Places in {city}</b>
      <span className="tt-num">{shown.length} {shown.length === 1 ? "place" : "places"}</span>
    </>
  ) : !trip ? (
    <b>Opening your day…</b>
  ) : (
    <>
      <b>Day {day + 1} · {dayLabel(tripDay)}</b>
      <span className="tt-num">
        {!stops.length ? "Nothing planned" : done ? `${done} of ${stops.length} done` : `${stops.length} stops · ${distanceLabel(stops.reduce((a, s) => a + (s.leg?.km || 0), 0))}`}
      </span>
    </>
  );

  const cards = tripMode
    ? stops.map((s, i) => ({ place: s.place, n: i + 1, done: s.status !== "Planned", meta: clock(s.arrival) + (i === nextIdx ? " · next" : s.status === "Visited" ? " · done" : s.status === "Skipped" ? " · skipped" : "") }))
    : shown.map((p) => ({ place: p, meta: `${p.tag} · ${p.fee ? inr(p.fee) : "free"}` }));

  return (
    <section className="tt-map" aria-label={`Map of ${city}`}>
      <div ref={stageRef} className="tt-map-stage" tabIndex={0} role="application"
        aria-label={`Schematic map of ${city}. Drag to pan, pinch or use plus and minus to zoom.`} {...handlers}>
        <Backdrop view={view} width={size.w} height={size.h} seed={city} box={box} />
        <svg className="tt-map-route" width={size.w} height={size.h} aria-hidden="true">
          {legs.map((l) => (
            <path key={l.key} d={l.d} fill="none" stroke="#121317" strokeLinecap="round" strokeLinejoin="round"
              strokeWidth={l.walk ? 3.2 : 2.6} strokeDasharray={l.walk ? undefined : "4 7"} opacity={l.walk ? 1 : 0.8} />
          ))}
        </svg>
        {youAt && (
          <span className={"tt-map-you" + (geo ? " is-live" : "")} style={{ transform: `translate(${youAt.x}px, ${youAt.y}px)` }}
            role="img" aria-label={geo ? "You are here" : "Your base"} />
        )}
        {pins.map((pin, i) => {
          const s = at(pin.kind, pin.place);
          if (s.x < -60 || s.y < -60 || s.x > size.w + 60 || s.y > size.h + 60) return null;
          const on = selected === pin.place.id;
          const ph = placePhoto(pin.place);
          const cls = ["tt-map-pin", "is-" + pin.kind, pin.done && "is-done", pin.next && "is-next", on && "is-on"].filter(Boolean).join(" ");
          return (
            <button key={pin.kind + pin.place.id} type="button" className={cls}
              style={{ transform: `translate(${s.x}px, ${s.y}px)`, zIndex: on ? 9 : pin.kind === "sug" ? 3 : 4 }}
              aria-label={(pin.n ? `Stop ${pin.n}: ` : "") + pin.place.name} aria-pressed={on}
              onClick={() => tapPin(pin.place)}>
              <span className="tt-map-pin-in" style={{ animationDelay: stagger(i) + "s" }}>
                {pin.kind === "sug" ? (
                  <TTIcon name={pin.place.gem ? "spark" : TAG_ICON[pin.place.tag] || "pin"} size={18} />
                ) : (
                  <span className="tt-map-pin-ph" style={{ backgroundImage: `url(${ph.src})`, backgroundPosition: photoSpot(pin.place.id) }} />
                )}
                {pin.n && <b className="tt-num">{pin.n}</b>}
              </span>
            </button>
          );
        })}
      </div>

      {edges.map((e) => {
        const anchor = { left: "0, -50%", right: "-100%, -50%", top: "-50%, 0", bottom: "-50%, -100%" }[e.side];
        const half = pillW(e) / 2;
        const x = e.side === "top" || e.side === "bottom" ? Math.min(Math.max(e.x, visible.left + half), visible.right - half) : e.x;
        return (
          <Pressable key={"edge" + e.place.id} className="tt-map-edge"
            style={{ left: x, top: e.y, translate: anchor.replace(",", "") }}
            aria-label={`Stop ${e.n}, ${e.place.name}, off screen. Show it.`} onClick={() => select(e.place, { centre: true })}>
            <i className="tt-num">{e.n}</i>
            {e.place.name}
            {you && <span className="tt-num"> · {distanceLabel(haversineKm(you, e.place))}</span>}
          </Pressable>
        );
      })}

      <div className="tt-map-top">
        <div className="tt-map-search">
          <TTIcon name="search" size={21} />
          <input ref={inputRef} className="tt-map-search-in" value={query} placeholder={`Search places in ${city}`}
            aria-label={`Search places in ${city}`} onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setSearching(true)} onBlur={() => setTimeout(() => setSearching(false), 150)}
            onKeyDown={(e) => e.key === "Enter" && results[0] && choose(results[0])} />
          <Pressable className="tt-map-opts" aria-label="Choose a trip or city" onClick={() => setOptions(true)}>
            <TTIcon name="sliders" size={20} />
          </Pressable>
        </div>
        {searching && query.trim() && (
          <div className="tt-map-results" role="listbox" aria-label="Places">
            {results.length ? results.map((p) => (
              <Pressable key={p.id} role="option" className="tt-map-result" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p)}>
                <span className="tt-map-result-th" style={{ backgroundImage: `url(${placePhoto(p).src})`, backgroundPosition: photoSpot(p.id) }} />
                <span><b>{p.name}</b><small>{p.tag}{stopIds.includes(p.id) ? ` · on Day ${day + 1}` : ""}</small></span>
              </Pressable>
            )) : <p className="tt-map-noresult">No place called “{query.trim()}” in {city} yet.</p>}
          </div>
        )}
        <div className="tt-map-chips" role="toolbar" aria-label="Filters">
          {dayChips.map((i) => (
            <Chip key={"d" + i} className="tt-map-chip" selected={i === day} onToggle={() => { setSelected(null); onDay(i); }}>
              Day {i + 1}
            </Chip>
          ))}
          {FILTERS.filter((f) => places.some(f.match)).map((f) => (
            <Chip key={f.key} className="tt-map-chip" icon={f.icon} selected={filters.includes(f.key)}
              onToggle={() => setFilters((xs) => (xs.includes(f.key) ? xs.filter((x) => x !== f.key) : [...xs, f.key]))}>
              {f.label}
            </Chip>
          ))}
        </div>
        {notice && <p className="tt-map-notice">{notice}</p>}
      </div>

      <DaySheet snap={snap} onSnap={setSnap} peek={PEEK} half={half} label={tripMode ? "The day's stops" : `Places in ${city}`}
        grab={<div className="tt-map-sheet-hd">{header}</div>}
        above={
          <div className="tt-map-above">
            <span className="tt-map-schem">Schematic map · streets illustrative</span>
            <Pressable className="tt-map-locate" aria-label="Show where you are" onClick={locate}>
              <TTIcon name="locate" size={22} />
            </Pressable>
          </div>
        }>
        <div className="tt-map-rail">
          {extra && (
            <div className="tt-map-card is-sug is-on" ref={(el) => (cardRefs.current[extra.id] = el)}>
              <Pressable className="tt-map-card-open" onClick={() => go("place/" + extra.id)}>
                <span className="tt-map-card-th" style={{ backgroundImage: `url(${placePhoto(extra).src})`, backgroundPosition: photoSpot(extra.id) }} />
                <span className="tt-map-card-tx"><b>{extra.name}</b><small>{extra.tag} · not planned</small></span>
              </Pressable>
              <Pressable className="tt-map-card-add" aria-label={`Add ${extra.name} to Day ${day + 1}`} disabled={!!adding}
                onClick={() => addToDay(extra)}>
                <TTIcon name="plus" size={18} />
              </Pressable>
            </div>
          )}
          {sugg.filter((p) => p.id === selected).map((p) => (
            <div key={"s" + p.id} className="tt-map-card is-sug is-on" ref={(el) => (cardRefs.current[p.id] = el)}>
              <Pressable className="tt-map-card-open" onClick={() => go("place/" + p.id)}>
                <span className="tt-map-card-th" style={{ backgroundImage: `url(${placePhoto(p).src})`, backgroundPosition: photoSpot(p.id) }} />
                <span className="tt-map-card-tx"><b>{p.name}</b><small>{p.gem ? "Hidden gem" : p.tag} · not planned</small></span>
              </Pressable>
              <Pressable className="tt-map-card-add" aria-label={`Add ${p.name} to Day ${day + 1}`} disabled={!!adding}
                onClick={() => addToDay(p)}>
                <TTIcon name="plus" size={18} />
              </Pressable>
            </div>
          ))}
          {cards.map((cd) => (
            <Pressable key={cd.place.id} ref={(el) => (cardRefs.current[cd.place.id] = el)}
              className={"tt-map-card" + (cd.done ? " is-done" : "") + (selected === cd.place.id ? " is-on" : "")}
              aria-pressed={selected === cd.place.id} onClick={() => tapCard(cd.place)}
              aria-label={`${cd.place.name}, ${cd.meta}. ${selected === cd.place.id ? "Tap again to open." : "Show on the map."}`}>
              <span className="tt-map-card-th" style={{ backgroundImage: `url(${placePhoto(cd.place).src})`, backgroundPosition: photoSpot(cd.place.id) }}>
                {cd.n && <b className="tt-num">{cd.n}</b>}
              </span>
              <span className="tt-map-card-tx">
                <b>{cd.place.name}</b>
                <small className="tt-num">{cd.meta}</small>
              </span>
              {selected === cd.place.id && <TTIcon name="chev" size={16} className="tt-map-card-go" />}
            </Pressable>
          ))}
          {tripMode && trip && !stops.length && (
            <Pressable className="tt-map-card is-empty" onClick={() => go("trip/" + summary.id)}>
              <TTIcon name="plus" size={20} />
              <span className="tt-map-card-tx"><b>Add a place to Day {day + 1}</b><small>Or pick a filter above</small></span>
            </Pressable>
          )}
          {!tripMode && !shown.length && <p className="tt-map-noresult">Nothing in {city} matches those filters.</p>}
        </div>
        {tripMode && trip ? (
          <DayList trip={trip} stops={stops} day={day} onOpen={(p) => go("place/" + p.id)} onPlan={() => go("trip/" + summary.id)} />
        ) : !tripMode ? (
          <CityList city={city} places={shown} onOpen={(p) => go("place/" + p.id)} onPlan={() => planTripTo(city, go)} />
        ) : null}
      </DaySheet>

      <OptionsSheet open={options} onClose={() => setOptions(false)} current={tripMode ? { trip: summary.id } : { city }}
        onPick={(p) => { setOptions(false); onPick(p); }} />
    </section>
  );
}

// Half-height content: the day in order, with how you get between stops.
function DayList({ trip, stops, day, onOpen, onPlan }) {
  return (
    <div className="tt-map-list">
      <ol>
        {stops.map((s, i) => {
          const mode = legMode(s, trip.mode);
          return (
            <li key={s.id}>
              {i > 0 && (
                <div className="tt-map-leg tt-num">
                  <TTIcon name={mode === "Walk" ? "walk" : "auto"} size={15} />
                  {mode} · {duration(s.leg.minutes)}{s.leg.km ? ` · ${distanceLabel(s.leg.km)}` : ""}
                  {mode !== "Walk" && s.leg.cost ? ` · about ${inr(s.leg.cost)}` : ""}
                </div>
              )}
              <div className={"tt-map-row" + (s.status !== "Planned" ? " is-done" : "")}>
                <span className="tt-map-row-t tt-num">{clock(s.arrival)}</span>
                <span className="tt-map-row-tx">
                  <b>{s.place.name}</b>
                  <small className="tt-num">{s.place.tag} · {duration(s.place.minutes)}{s.place.fee ? ` · ${inr(s.place.fee)}` : ""}</small>
                </span>
                <IconButton icon="chev" label={`Open ${s.place.name}`} variant="soft" size={18} onClick={() => onOpen(s.place)} />
              </div>
            </li>
          );
        })}
      </ol>
      <Button variant="secondary" icon="cal" className="tt-map-list-btn" onClick={onPlan}>Open the Day {day + 1} plan</Button>
    </div>
  );
}

function CityList({ city, places, onOpen, onPlan }) {
  return (
    <div className="tt-map-list">
      <ol>
        {places.map((p) => (
          <li key={p.id}>
            <div className="tt-map-row">
              <span className="tt-map-row-th" style={{ backgroundImage: `url(${placePhoto(p).src})`, backgroundPosition: photoSpot(p.id) }} />
              <span className="tt-map-row-tx">
                <b>{p.name}</b>
                <small className="tt-num">{p.tag} · {duration(p.minutes)} · {p.fee ? inr(p.fee) : "free"}</small>
              </span>
              <IconButton icon="chev" label={`Open ${p.name}`} variant="soft" size={18} onClick={() => onOpen(p)} />
            </div>
          </li>
        ))}
      </ol>
      <Button variant="primary" icon="plane" className="tt-map-list-btn" onClick={onPlan}>Plan a trip to {city}</Button>
    </div>
  );
}

// Pick which trip, or which city, the map shows.
function OptionsSheet({ open, onClose, current, onPick }) {
  const { data } = useApp();
  const today = todayIso();
  const trips = (data.trips || []).filter((t) => t.date && addDays(t.date, (t.duration || 1) - 1) >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <Sheet open={open} onClose={onClose} title="Show on the map">
      {trips.length > 0 && (
        <>
          <h3 className="tt-map-opt-h">Your trips</h3>
          <div className="tt-map-opt-trips">
            {trips.map((t) => (
              <Pressable key={t.id} className={"tt-map-opt-trip" + (current.trip === t.id ? " is-on" : "")} aria-pressed={current.trip === t.id}
                onClick={() => onPick({ trip: t.id })}>
                <span className="tt-map-opt-th" style={{ backgroundImage: `url(${cityPhoto(t.city).src})` }} />
                <span className="tt-map-opt-tx"><b>{t.city}</b><small className="tt-num">{rangeLabel(t.date, t.duration || 1)}</small></span>
                {current.trip === t.id && <TTIcon name="check" size={20} />}
              </Pressable>
            ))}
          </div>
        </>
      )}
      <h3 className="tt-map-opt-h">Explore a city</h3>
      <div className="tt-map-opt-cities">
        {Object.keys(data.cities).map((name) => (
          <Pressable key={name} className={"tt-map-opt-city" + (current.city === name ? " is-on" : "")} aria-pressed={current.city === name}
            onClick={() => onPick({ city: name })}>
            <span className="tt-map-opt-city-ph" style={{ backgroundImage: `url(${cityPhoto(name).src})` }} />
            <b>{name}</b>
          </Pressable>
        ))}
      </div>
    </Sheet>
  );
}
