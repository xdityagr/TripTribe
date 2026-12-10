import React, { forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { addDays, rangeLabel, todayIso } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { haversineKm } from "../place/near.js";
import { ListCard, SpotRow } from "./Cards";
import { spotPhotoUrl } from "./photo-url.js";
import { applyFilters } from "./showcase.js";
import { CityThumb } from "./Thumb";

// What a result is and where, without repeating its own name: "Monument · Pandara Park, New Delhi".
export function spotLine(spot) {
  const where = [spot.area, spot.city !== spot.name ? spot.city : null, spot.source === "city" ? spot.state : null]
    .filter((x, i, all) => x && x !== spot.name && all.indexOf(x) === i);
  return [spot.gem ? "Hidden gem" : spot.type || spot.label, where.slice(0, 2).join(", ")].filter(Boolean).join(" · ");
}

// The map's search: one line of glass. Tapping it opens the search screen.
export const SearchBar = forwardRef(function SearchBar({ onOpen }, ref) {
  return (
    <Pressable ref={ref} className="tt-map-search tt-map-glass" onClick={onOpen} aria-haspopup="dialog">
      <TTIcon name="search2" size={20} className="tt-map-search-ic" />
      <span className="tt-map-search-tx">Search cafés, food, anything</span>
    </Pressable>
  );
});

const SEARCH_FILTERS = [
  { key: "near", label: "Near you", icon: "nav2" },
  { key: "open", label: "Open now" },
  { key: "top", label: "Rated 4.5+" },
  { key: "cheap", label: "₹–₹₹" },
];

export function FilterPills({ items, on, onToggle, label = "Filter places" }) {
  return (
    <div className="tt-pills" role="group" aria-label={label}>
      {items.map((f) => {
        const pressed = on.has(f.key);
        return (
          <Pressable key={f.key} className={"tt-pill" + (pressed ? " is-on" : "")} aria-pressed={pressed} onClick={() => onToggle(f.key)}>
            {pressed ? <TTIcon name="check" size={15} /> : f.icon ? <TTIcon name={f.icon} size={15} /> : null}
            {f.label}
          </Pressable>
        );
      })}
    </div>
  );
}

// Search anything: a full screen over the map. One soft field with one way out (the round back
// button inside it), filter pills, then the top match as a photo card and the rest as rows.
// Typed nothing yet: your trips, where you are, and our cities.
export function SearchScreen({ open, ...props }) {
  return <AnimatePresence>{open && <Search key="search" {...props} />}</AnimatePresence>;
}

function Search({ query, onQuery, onClose, results, loading, error, onPick, near, now, save, trips, currentTrip, onTrip,
  cities, onCity, canLocate, onLocate }) {
  const reduce = useReducedMotion();
  const input = useRef(null);
  const list = useId();
  const [active, setActive] = useState(0);
  const [on, setOn] = useState(() => new Set(["near"]));
  const q = query.trim();
  useEffect(() => setActive(0), [query, on]);
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  const rows = useMemo(() => {
    let out = applyFilters(results, [...on].filter((k) => k !== "near"), now);
    if (on.has("near") && near) {
      const d = (s) => (s.source === "city" ? -1 : Number.isFinite(s.lat) ? haversineKm(near, s) : Infinity);
      out = [...out].sort((a, b) => (d(a) < 0 && d(b) < 0 ? 0 : d(a) - d(b) || 0)); // cities first, as they came
    }
    return out;
  }, [results, on, near, now]);
  const top = rows[0] && rows[0].source !== "city" && spotPhotoUrl(rows[0], 900) ? rows[0] : null;
  const rest = top ? rows.slice(1) : rows;
  const google = rows.some((s) => s.source === "google");

  const pick = (spot) => onPick(spot);
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      return onClose();
    }
    if (!rows.length || q.length < 2) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(rows[Math.min(active, rows.length - 1)]);
    }
  };
  const toggle = (k) => setOn((s) => {
    const next = new Set(s);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    return next;
  });
  const optionProps = (i) => ({
    id: `${list}-${i}`, role: "option", "aria-selected": i === active, onPointerEnter: () => setActive(i),
  });

  return (
    <m.div className="tt-search" role="dialog" aria-modal="true" aria-label="Search" onKeyDown={onKey}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }} transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
      <div className="tt-search-top">
        <div className="tt-search-field" role="search">
          <Pressable className="tt-search-back" aria-label="Back to the map" onClick={onClose}>
            <TTIcon name="chevl" size={20} />
          </Pressable>
          <input ref={input} className="tt-search-in" type="search" enterKeyHint="search" maxLength={100}
            value={query} placeholder="Search cafés, food, anything" role="combobox" aria-expanded={q.length >= 2}
            aria-controls={list} aria-autocomplete="list" aria-activedescendant={q.length >= 2 && rows.length ? `${list}-${active}` : undefined}
            aria-label="Search places in India" autoComplete="off" spellCheck={false} onChange={(e) => onQuery(e.target.value)} />
        </div>
        {q.length >= 2 && <FilterPills items={SEARCH_FILTERS} on={on} onToggle={toggle} label="Filter results" />}
      </div>

      <div className="tt-search-body">
        {q.length < 2 ? (
          <Quick trips={trips} currentTrip={currentTrip} onTrip={onTrip} cities={cities} onCity={onCity} canLocate={canLocate} onLocate={onLocate} />
        ) : (
          <div id={list} role="listbox" aria-label="Search results">
            {top && (
              <>
                <p className="tt-search-h" aria-hidden="true">Top match</p>
                <ListCard spot={top} save={save} now={now} tall quietHeart onPress={() => pick(top)} {...optionProps(0)} />
              </>
            )}
            {rest.length > 0 && <p className="tt-search-h" aria-hidden="true">{top ? "More places" : "Places"}</p>}
            {rest.map((spot, i) => {
              const at = i + (top ? 1 : 0);
              return (
                <SpotRow key={spot.id} spot={spot} now={now} active={at === active} delay={Math.min(i, 6) * 40}
                  line={spot.source === "city" ? spotLine(spot) : undefined} onClick={() => pick(spot)} {...optionProps(at)} />
              );
            })}
            {loading && (
              <div className="tt-search-note" role="status">
                <span className="tt-map-spin" aria-hidden="true" />
                Searching across India…
              </div>
            )}
            {!loading && error && <p className="tt-search-note" role="status">{error}</p>}
            {!loading && !error && !rows.length && (
              <p className="tt-search-note" role="status">
                {results.length ? "Nothing matches those filters. Turn one off to see more." : `Nothing found for “${q}”. Try a landmark, area or city.`}
              </p>
            )}
            {google && <p className="tt-google">Google Maps</p>}
          </div>
        )}
      </div>
    </m.div>
  );
}

// Before anything is typed: your trips (shown on the map), where you are, and our cities.
function Quick({ trips, currentTrip, onTrip, cities, onCity, canLocate, onLocate }) {
  const today = todayIso();
  const live = (trips || []).filter((t) => t.date && addDays(t.date, (t.duration || 1) - 1) >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <>
      {live.length > 0 && (
        <>
          <p className="tt-search-h">Your trips</p>
          {live.map((t) => (
            <Pressable key={t.id} className={"tt-srow is-trip" + (currentTrip === t.id ? " is-on" : "")} aria-pressed={currentTrip === t.id}
              onClick={() => onTrip(t.id)}>
              <CityThumb name={t.city} size={66} radius={18} icon="trips" />
              <span className="tt-srow-tx">
                <b>{t.title || `${t.city} trip`}</b>
                <small className="tt-num">{t.city} · {rangeLabel(t.date, t.duration || 1)}</small>
                <span className="tt-status is-plain">{currentTrip === t.id ? "On the map now" : "Show the plan on the map"}</span>
              </span>
            </Pressable>
          ))}
        </>
      )}
      {canLocate && (
        <Pressable className="tt-srow is-here" onClick={onLocate}>
          <span className="tt-srow-ic" aria-hidden="true">
            <TTIcon name="nav2" size={24} />
          </span>
          <span className="tt-srow-tx">
            <b>Around you</b>
            <small>Where you are right now</small>
          </span>
        </Pressable>
      )}
      <p className="tt-search-h">Jump to a city</p>
      <div className="tt-search-cities">
        {(cities || []).map((name) => (
          <Pressable key={name} className="tt-search-city" onClick={() => onCity(name)}>
            <CityThumb name={name} size={96} radius={22} />
            <b>{name}</b>
          </Pressable>
        ))}
      </div>
      <p className="tt-search-hint">Or type a café, landmark, area or address anywhere in India.</p>
    </>
  );
}
