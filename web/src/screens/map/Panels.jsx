import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { clock, dayLabel, duration, inr } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { distanceLabel } from "../place/near.js";
import { spotLine } from "./SearchBar";
import { CityThumb, KindTile, SpotThumb } from "./Thumb";
import { legMode } from "./trip.js";

// A spot in the sheet's sideways rail: photo or icon, name, what and how far.
function RailCard({ spot, n, done, on, meta, onPress, refFor }) {
  return (
    <Pressable ref={refFor} className={"tt-map-rcard" + (on ? " is-on" : "") + (done ? " is-done" : "")} aria-pressed={on}
      onClick={onPress} aria-label={`${n ? `Stop ${n}: ` : ""}${spot.name}, ${meta}`}>
      <span className="tt-map-rcard-th">
        <SpotThumb spot={spot} size={52} />
        {n && <b className="tt-map-rcard-n tt-num">{n}</b>}
      </span>
      <span className="tt-map-rcard-tx">
        <b>{spot.name}</b>
        <small className="tt-num">{meta}</small>
      </span>
    </Pressable>
  );
}

// Scrolls the rail sideways to the picked card. (Not scrollIntoView, which would also scroll
// the map's clipped containers when the card sits below the fold.)
function useRailFocus(selectedId) {
  const refs = useRef({});
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = selectedId && refs.current[selectedId];
    const rail = el?.parentElement;
    if (!rail) return;
    rail.scrollTo({ left: el.offsetLeft - (rail.clientWidth - el.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  }, [selectedId]);
  return (id) => (el) => (refs.current[id] = el);
}

// The peek's sideways rail. When the sheet rises, the list under it shows the same places, so
// a rail with a list under it folds away (see map.css) rather than show each place twice.
function Rail({ folds, children }) {
  return (
    <div className={"tt-map-rail-fold" + (folds ? " is-folding" : "")}>
      <div>
        <div className="tt-map-rail">{children}</div>
      </div>
    </div>
  );
}

const metaFor = (spot) => [spotLine(spot), spot.km !== undefined ? distanceLabel(spot.km) : null].filter(Boolean).join(" · ");

// Explore: what's on the map here, nearest first. Peek shows a rail; half shows the list.
export function ExploreHeader({ title, sub, onClear }) {
  return (
    <div className="tt-map-sheet-hd">
      <span className="tt-map-sheet-hd-tx">
        <b>{title}</b>
        {sub && <small className="tt-num">{sub}</small>}
      </span>
      {onClear && (
        <Pressable className="tt-map-hd-btn" aria-label="Hide this layer" onClick={onClear}>
          <TTIcon name="x" size={17} />
        </Pressable>
      )}
    </div>
  );
}

export function ExploreBody({ spots, selectedId, onSpot, lead, empty, cities, onCity, loading }) {
  const refFor = useRailFocus(selectedId);
  if (loading && !spots.length) {
    return (
      <div className="tt-map-rail is-loading" aria-hidden="true">
        <span className="tt-map-skel" />
        <span className="tt-map-skel" />
      </div>
    );
  }
  return (
    <>
      <Rail folds={spots.length > 0}>
        {lead}
        {spots.map((s) => (
          <RailCard key={s.id} spot={s} on={selectedId === s.id} meta={metaFor(s)} onPress={() => onSpot(s)} refFor={refFor(s.id)} />
        ))}
        {!spots.length && cities?.map((c) => (
          <Pressable key={c} className="tt-map-rcard is-city" onClick={() => onCity(c)}>
            <CityThumb name={c} size={52} />
            <span className="tt-map-rcard-tx">
              <b>{c}</b>
              <small>Tribe picks</small>
            </span>
          </Pressable>
        ))}
        {!spots.length && !cities?.length && empty && <p className="tt-map-empty">{empty}</p>}
      </Rail>
      {spots.length > 0 && lead && <div className="tt-map-lead">{lead}</div>}
      {spots.length > 0 && (
        <ol className="tt-map-list">
          {spots.map((s) => (
            <li key={s.id}>
              <Pressable className={"tt-map-row" + (selectedId === s.id ? " is-on" : "")} onClick={() => onSpot(s)}>
                <SpotThumb spot={s} size={46} />
                <span className="tt-map-row-tx">
                  <b>{s.name}</b>
                  <small>{spotLine(s)}</small>
                </span>
                {s.km !== undefined && <span className="tt-map-row-km tt-num">{distanceLabel(s.km)}</span>}
              </Pressable>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

// Trip: "Day 2 · Sat 26 Dec", a stepper between days, how much is done.
export function TripHeader({ trip, summary, day, onDay, stops, tripDay, onClose }) {
  const done = stops.filter((s) => s.status !== "Planned").length;
  const km = stops.reduce((a, s, i) => a + (i ? s.leg?.km || 0 : 0), 0);
  const days = trip?.days?.length || summary.duration || 1;
  return (
    <div className="tt-map-sheet-hd">
      <span className="tt-map-sheet-hd-tx">
        <b>{trip ? `Day ${day + 1} · ${dayLabel(tripDay)}` : `${summary.city} trip`}</b>
        <small className="tt-num">
          {!trip ? "Opening your day…" : !stops.length ? "Nothing planned yet" : done ? `${done} of ${stops.length} done`
            : `${stops.length} ${stops.length === 1 ? "stop" : "stops"}${km ? ` · ${distanceLabel(km)}` : ""} · ${summary.city}`}
        </small>
      </span>
      {days > 1 && (
        <span className="tt-map-days" role="group" aria-label="Day">
          <Pressable className="tt-map-hd-btn" aria-label="Previous day" disabled={day === 0} onClick={() => onDay(day - 1)}>
            <TTIcon name="chevl" size={18} />
          </Pressable>
          <span className="tt-map-days-n tt-num" aria-live="polite">{day + 1}/{days}</span>
          <Pressable className="tt-map-hd-btn" aria-label="Next day" disabled={day >= days - 1} onClick={() => onDay(day + 1)}>
            <TTIcon name="chev" size={18} />
          </Pressable>
        </span>
      )}
      <Pressable className="tt-map-hd-btn" aria-label="Hide the trip and explore" onClick={onClose}>
        <TTIcon name="x" size={17} />
      </Pressable>
    </div>
  );
}

export function TripBody({ trip, stops, day, nextIdx, selectedId, onStop, onPlan }) {
  const refFor = useRailFocus(selectedId);
  if (!trip) return <div className="tt-map-rail is-loading"><span className="tt-map-skel" /><span className="tt-map-skel" /></div>;
  return (
    <>
      <Rail folds={stops.length > 0}>
        {stops.map((s, i) => {
          const meta = clock(s.arrival) + (i === nextIdx ? " · next" : s.status === "Visited" ? " · done" : s.status === "Skipped" ? " · skipped" : "");
          return (
            <RailCard key={s.id} spot={s.spot} n={s.n} done={s.status !== "Planned"} on={selectedId === s.spot.id} meta={meta}
              onPress={() => onStop(s)} refFor={refFor(s.spot.id)} />
          );
        })}
        {!stops.length && (
          <Pressable className="tt-map-rcard is-empty" onClick={onPlan}>
            <KindTile color="#ff6a3d" icon="plus" size={52} />
            <span className="tt-map-rcard-tx">
              <b>Add a place to Day {day + 1}</b>
              <small>Tap a Tribe pick on the map, or open the plan</small>
            </span>
          </Pressable>
        )}
      </Rail>
      {stops.length > 0 && (
        <ol className="tt-map-list is-day">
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
                <Pressable className={"tt-map-row" + (s.status !== "Planned" ? " is-done" : "") + (selectedId === s.spot.id ? " is-on" : "")}
                  onClick={() => onStop(s)}>
                  <span className="tt-map-row-t tt-num">{clock(s.arrival)}</span>
                  <span className="tt-map-row-tx">
                    <b>{s.place.name}</b>
                    <small className="tt-num">{s.place.tag} · {duration(s.place.minutes)}{s.place.fee ? ` · ${inr(s.place.fee)}` : ""}</small>
                  </span>
                  <span className="tt-map-row-n tt-num">{s.n}</span>
                </Pressable>
              </li>
            );
          })}
        </ol>
      )}
      <Pressable className="tt-map-btn is-soft is-wide tt-map-list-btn" onClick={onPlan}>
        <TTIcon name="cal" size={18} />
        Open the Day {day + 1} plan
      </Pressable>
    </>
  );
}
