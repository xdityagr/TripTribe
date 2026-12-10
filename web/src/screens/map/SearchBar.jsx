import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { distanceLabel } from "../place/near.js";
import { photoSpot } from "../place/spot.js";
import { spotPhoto } from "./Pins";

// What a result is and where, without repeating its own name: "Monument · Pandara Park, New Delhi".
export function spotLine(spot) {
  const where = [spot.area, spot.city !== spot.name ? spot.city : null, spot.source === "city" ? spot.state : null]
    .filter((x, i, all) => x && x !== spot.name && all.indexOf(x) === i);
  return [spot.gem ? "Hidden gem" : spot.label, where.slice(0, 2).join(", ")].filter(Boolean).join(" · ");
}

export function SpotThumb({ spot, size = 44 }) {
  const ph = spotPhoto(spot);
  if (ph) {
    return (
      <span className="tt-map-thumb" style={{ width: size, height: size, backgroundImage: `url(${ph.small || ph.src})`,
        backgroundPosition: spot.place ? photoSpot(spot.place.id) : ph.position }} />
    );
  }
  return (
    <span className="tt-map-thumb is-icon" style={{ width: size, height: size, "--pin": spot.color }}>
      <TTIcon name={spot.icon} size={Math.round(size * 0.45)} />
    </span>
  );
}

// The glass search bar and its results. Our own places and cities come first, with photos.
export function SearchBar({ query, onQuery, open, onOpen, results, loading, error, quick, onPick, onOptions, tripCity }) {
  const reduce = useReducedMotion();
  const input = useRef(null);
  const list = useId();
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [query]);
  const q = query.trim();

  const close = () => {
    onOpen(false);
    input.current?.blur();
  };
  const pick = (spot) => {
    close();
    onPick(spot);
  };
  const onKey = (e) => {
    if (e.key === "Escape") return close();
    if (!results.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(results[Math.min(active, results.length - 1)]);
    }
  };

  return (
    <div className={"tt-map-search-wrap" + (open ? " is-open" : "")}>
      <div className="tt-map-search tt-map-glass">
        <TTIcon name="search2" size={21} className="tt-map-search-ic" />
        <input ref={input} className="tt-map-search-in" type="search" enterKeyHint="search" maxLength={100}
          value={query} placeholder={tripCity ? `Search ${tripCity} or anywhere in India` : "Search places, areas, addresses"}
          role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list"
          aria-activedescendant={open && results.length ? `${list}-${active}` : undefined}
          aria-label="Search places in India" autoComplete="off" spellCheck={false}
          onChange={(e) => onQuery(e.target.value)} onFocus={() => onOpen(true)} onKeyDown={onKey} />
        {query ? (
          <Pressable className="tt-map-search-btn" aria-label="Clear the search" onClick={() => { onQuery(""); input.current?.focus(); }}>
            <TTIcon name="x" size={19} />
          </Pressable>
        ) : null}
        {open ? (
          <Pressable className="tt-map-search-btn is-text" onClick={close}>Close</Pressable>
        ) : (
          <Pressable className="tt-map-search-btn" aria-label="Show a trip or a city" onClick={onOptions}>
            <TTIcon name="trips" size={21} />
          </Pressable>
        )}
      </div>

      <AnimatePresence>
        {open && (
          <m.div key="results" className="tt-map-results tt-map-glass" id={list} role="listbox" aria-label="Search results"
            initial={reduce ? false : { opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }} transition={springs.sheet}
            onMouseDown={(e) => e.preventDefault()}>
            {q.length < 2 ? (
              <div className="tt-map-quick">
                <p className="tt-map-kicker">Jump to a city</p>
                <div className="tt-map-quick-grid">
                  {quick.map((spot) => (
                    <Pressable key={spot.id} className="tt-map-quick-city" onClick={() => pick(spot)}>
                      <SpotThumb spot={spot} size={56} />
                      <b>{spot.name}</b>
                    </Pressable>
                  ))}
                </div>
                <p className="tt-map-hint">Or type a landmark, café, area or address anywhere in India.</p>
              </div>
            ) : (
              <>
                {results.map((spot, i) => (
                  <Pressable key={spot.id} id={`${list}-${i}`} role="option" aria-selected={i === active}
                    className={"tt-map-result" + (i === active ? " is-active" : "")} onClick={() => pick(spot)}
                    onPointerEnter={() => setActive(i)}>
                    <SpotThumb spot={spot} />
                    <span className="tt-map-result-tx">
                      <b>{spot.name}</b>
                      <small>{spotLine(spot)}</small>
                    </span>
                    {spot.km !== undefined && <span className="tt-map-result-km tt-num">{distanceLabel(spot.km)}</span>}
                  </Pressable>
                ))}
                {loading && (
                  <div className="tt-map-searching" role="status">
                    <span className="tt-map-spin" aria-hidden="true" />
                    Searching across India…
                  </div>
                )}
                {!loading && error && <p className="tt-map-noresult" role="status">{error}</p>}
                {!loading && !error && !results.length && (
                  <p className="tt-map-noresult" role="status">Nothing found for “{q}”. Try a landmark, area or city.</p>
                )}
              </>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
