import React, { useEffect, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "motion/react";
import { clock, dayLabel, duration, inr } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { distanceLabel } from "../place/near.js";
import { ListCard, PickPoster, Poster } from "./Cards";
import { ownCityPhoto } from "./photo.js";
import { KindTile, SpotThumb } from "./Thumb";
import { legMode } from "./trip.js";

// The list sheet's header: a coral kicker, a serif title, and one action (see all, or close).
export function ExploreHeader({ kicker, title, sub, action, onClose, closeLabel = "Close", below }) {
  return (
    <>
      <div className="tt-map-sheet-hd">
        <span className="tt-map-sheet-hd-tx">
          {kicker && <span className="tt-kicker">{kicker}</span>}
          <h2 className="tt-map-sheet-title">{title}</h2>
          {sub && <small className="tt-num">{sub}</small>}
        </span>
        {action}
        {onClose && (
          <Pressable className="tt-round" aria-label={closeLabel} onClick={onClose}>
            <TTIcon name="x" size={18} />
          </Pressable>
        )}
      </div>
      {below}
    </>
  );
}

// "All 6 ›": the sheet rises to show every pick as a card.
export function SeeAll({ count, onPress }) {
  return (
    <Pressable className="tt-map-all tt-num" onClick={onPress} aria-label={`See all ${count}`}>
      All {count}
      <TTIcon name="chev" size={15} />
    </Pressable>
  );
}

// The peek's sideways carousel. When the sheet rises, the cards under it show the same places,
// so a carousel with cards under it folds away (see map.css) rather than show each place twice.
// When the cards change order (picks gaining their photos move first), the row goes back to its
// start; left alone, scroll snapping would follow the card it was resting on.
function Rail({ folds, label, order, children }) {
  const row = useRef(null);
  useLayoutEffect(() => {
    if (row.current?.scrollLeft) row.current.scrollTo({ left: 0 });
  }, [order]);
  return (
    <div className={"tt-map-rail-fold" + (folds ? " is-folding" : "")}>
      <div>
        <div ref={row} className="tt-map-rail is-posters" role="group" aria-label={label}>{children}</div>
      </div>
    </div>
  );
}

// Your upcoming trip, first in the carousel and above the cards.
function TripLead({ lead, as = "poster" }) {
  const ph = ownCityPhoto(lead.city);
  if (as === "poster") {
    return (
      <Poster title={`Your ${lead.city} trip`} line={lead.text} url={ph ? ph.small || ph.src : null} kicker="Trip"
        spot={{ kind: null, icon: "trips" }} onPress={lead.onPress} label={`Your ${lead.city} trip. ${lead.text}`} />
    );
  }
  return (
    <Pressable className="tt-map-lead" onClick={lead.onPress}>
      <span className="tt-map-lead-ic" aria-hidden="true">
        <TTIcon name="trips" size={20} />
      </span>
      <span className="tt-map-lead-tx">
        <b>Your {lead.city} trip</b>
        <small className="tt-num">{lead.text}</small>
      </span>
      <TTIcon name="chev" size={18} />
    </Pressable>
  );
}

// Tribe picks: a carousel of photo cards at peek, the same places as full cards above it.
export function PicksBody({ spots, onSpot, save, now, lead, cities, onCity, empty }) {
  return (
    <>
      <Rail folds={spots.length > 0} label="Tribe picks" order={spots.map((s) => s.id).join("|")}>
        {lead && <TripLead lead={lead} />}
        {spots.map((s, i) => (
          <PickPoster key={s.id} spot={s} save={save} delay={Math.min(i, 5) * 70} onPress={() => onSpot(s)} />
        ))}
        {!spots.length && cities?.map((c, i) => {
          const ph = ownCityPhoto(c);
          return (
            <Poster key={c} title={c} line="Tribe picks" url={ph ? ph.small || ph.src : null} spot={{ kind: null, icon: "city" }}
              delay={Math.min(i, 5) * 70} onPress={() => onCity(c)} label={`${c}, see Tribe picks`} />
          );
        })}
        {!spots.length && !cities?.length && empty && <p className="tt-map-empty">{empty}</p>}
      </Rail>
      {spots.length > 0 && (
        <div className="tt-map-cards">
          {lead && <TripLead lead={lead} as="row" />}
          {spots.map((s, i) => (
            <ListCard key={s.id} spot={s} save={save} now={now} delay={Math.min(i, 5) * 60} onPress={() => onSpot(s)} />
          ))}
        </div>
      )}
    </>
  );
}

// A layer (and saved places): full-width photo cards, best first.
export function LayerBody({ spots, onSpot, save, now, loading, empty, filtered, onClearFilters, google }) {
  if (loading && !spots.length) {
    return (
      <div className="tt-map-cards is-loading" aria-hidden="true">
        <span className="tt-map-skel is-card" />
        <span className="tt-map-skel is-card" />
      </div>
    );
  }
  return (
    <div className="tt-map-cards">
      {spots.map((s, i) => (
        <ListCard key={s.id} spot={s} save={save} now={now} delay={Math.min(i, 5) * 60} onPress={() => onSpot(s)} />
      ))}
      {!spots.length && filtered && (
        <div className="tt-map-empty is-action">
          <p>Nothing here matches those filters.</p>
          <Pressable className="tt-pill" onClick={onClearFilters}>Clear filters</Pressable>
        </div>
      )}
      {!spots.length && !filtered && empty && <p className="tt-map-empty">{empty}</p>}
      {google && spots.length > 0 && <p className="tt-google">Google Maps</p>}
    </div>
  );
}

// ---- trip mode: a day's stops, in order ----

// A stop in the sheet's sideways rail: photo or tile, its number, name and time.
function RailCard({ spot, n, done, on, meta, onPress, refFor }) {
  return (
    <Pressable ref={refFor} className={"tt-map-rcard" + (on ? " is-on" : "") + (done ? " is-done" : "")} aria-pressed={on}
      onClick={onPress} aria-label={`${n ? `Stop ${n}: ` : ""}${spot.name}, ${meta}`}>
      <span className="tt-map-rcard-th">
        <SpotThumb spot={spot} size={52} radius={16} />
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

// Trip: "Day 2 · Sat 26 Dec", a stepper between days, how much is done.
export function TripHeader({ trip, summary, day, onDay, stops, tripDay, onClose }) {
  const done = stops.filter((s) => s.status !== "Planned").length;
  const km = stops.reduce((a, s, i) => a + (i ? s.leg?.km || 0 : 0), 0);
  const days = trip?.days?.length || summary.duration || 1;
  return (
    <div className="tt-map-sheet-hd">
      <span className="tt-map-sheet-hd-tx">
        <span className="tt-kicker">{summary.city} trip</span>
        <h2 className="tt-map-sheet-title is-small">{trip ? `Day ${day + 1} · ${dayLabel(tripDay)}` : "Your day"}</h2>
        <small className="tt-num">
          {!trip ? "Opening your day…" : !stops.length ? "Nothing planned yet" : done ? `${done} of ${stops.length} done`
            : `${stops.length} ${stops.length === 1 ? "stop" : "stops"}${km ? ` · ${distanceLabel(km)}` : ""}`}
        </small>
      </span>
      {days > 1 && (
        <span className="tt-map-days" role="group" aria-label="Day">
          <Pressable className="tt-round is-small" aria-label="Previous day" disabled={day === 0} onClick={() => onDay(day - 1)}>
            <TTIcon name="chevl" size={18} />
          </Pressable>
          <span className="tt-map-days-n tt-num" aria-live="polite">{day + 1}/{days}</span>
          <Pressable className="tt-round is-small" aria-label="Next day" disabled={day >= days - 1} onClick={() => onDay(day + 1)}>
            <TTIcon name="chev" size={18} />
          </Pressable>
        </span>
      )}
      <Pressable className="tt-round" aria-label="Hide the trip and explore" onClick={onClose}>
        <TTIcon name="x" size={18} />
      </Pressable>
    </div>
  );
}

function StopsRail({ folds, children }) {
  return (
    <div className={"tt-map-rail-fold" + (folds ? " is-folding" : "")}>
      <div>
        <div className="tt-map-rail">{children}</div>
      </div>
    </div>
  );
}

export function TripBody({ trip, stops, day, nextIdx, selectedId, onStop, onPlan }) {
  const refFor = useRailFocus(selectedId);
  if (!trip) return <div className="tt-map-rail is-loading"><span className="tt-map-skel" /><span className="tt-map-skel" /></div>;
  return (
    <>
      <StopsRail folds={stops.length > 0}>
        {stops.map((s, i) => {
          const meta = clock(s.arrival) + (i === nextIdx ? " · next" : s.status === "Visited" ? " · done" : s.status === "Skipped" ? " · skipped" : "");
          return (
            <RailCard key={s.id} spot={s.spot} n={s.n} done={s.status !== "Planned"} on={selectedId === s.spot.id} meta={meta}
              onPress={() => onStop(s)} refFor={refFor(s.spot.id)} />
          );
        })}
        {!stops.length && (
          <Pressable className="tt-map-rcard is-empty" onClick={onPlan}>
            <KindTile palette="picks" icon="plus" size={52} />
            <span className="tt-map-rcard-tx">
              <b>Add a place to Day {day + 1}</b>
              <small>Tap a Tribe pick on the map, or open the plan</small>
            </span>
          </Pressable>
        )}
      </StopsRail>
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
