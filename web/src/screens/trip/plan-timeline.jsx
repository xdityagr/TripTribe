import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs, stagger } from "../../kit/motion.js";
import { clock, duration } from "../../app/format.js";
import { placePhoto } from "../../app/photos.js";
import { useApp } from "../../app/context.js";
import { stopBadges } from "./plan-badges.js";
import { photoBg } from "./plan-days.jsx";
import { GapSlot } from "./plan-gap-slot.jsx";
import { distanceLabel } from "./today-rides.js";

const MODE = {
  Walk: { icon: "walk", label: "Walk" },
  Auto: { icon: "auto", label: "Auto" },
  Taxi: { icon: "car", label: "Cab" },
  "Private car": { icon: "car2", label: "Car" },
  "Bus / metro": { icon: "car2", label: "Bus" },
};
// How you get there: the leg's own mode once the engine sets it, else the trip's.
export function legMode(leg, trip) {
  return MODE[leg?.mode] || MODE[trip.mode] || MODE.Auto;
}

export function photoStyle(place, zoom) {
  return photoBg(placePhoto(place), place?.id || "", zoom);
}

// "Walk · 6 min · 450 m", "Auto · 18 min · about ₹120"
export function Leg({ leg, trip, from }) {
  if (!leg) return null;
  const mode = legMode(leg, trip);
  const walk = mode.label === "Walk";
  return (
    <div className="tt-trip-leg">
      <span className="tt-trip-leg-ic" aria-hidden="true"><TTIcon name={mode.icon} size={16} /></span>
      <b>{mode.label}</b>
      <span className="tt-num">
        · {duration(leg.minutes)} · {walk || !leg.cost ? distanceLabel(leg.km || 0) : `about ₹${leg.cost}`}
        {from ? ` · ${from}` : ""}
      </span>
    </div>
  );
}

function Time({ min, pinned }) {
  const t = clock(min);
  return (
    <div className="tt-trip-time tt-num">
      {t.slice(0, -3)}
      <small>{t.slice(-2).toUpperCase()}</small>
      {pinned && <span className="tt-trip-time-pin" aria-label="Pinned"><TTIcon name="pin" size={13} /></span>}
    </div>
  );
}

// One stop: the time, the dot on the line, and the photo card.
// The photo opens the place; tapping or long-pressing the card opens the stop's actions.
export function StopRow({ stop, place, trip, i, sunset, onActions }) {
  const { go } = useApp();
  const badges = stopBadges(place, stop, sunset);
  const votes = trip.votes?.[stop.id]?.length || 0;
  const status = stop.status;
  const open = (e) => {
    e.preventDefault();
    onActions(i);
  };
  return (
    <m.div className={"tt-trip-st" + (status !== "Planned" ? " is-" + status.toLowerCase() : "")}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.26 }}>
      <Time min={stop.arrival} pinned={stop.pinned} />
      <m.div className="tt-trip-card" whileTap={{ scale: 0.97 }} transition={springs.press}>
        <button type="button" className="tt-trip-card-hit" onClick={open} onContextMenu={open}
          aria-label={`${place.name}, ${clock(stop.arrival)}. Stop actions`} />
        <button type="button" className="tt-trip-th" style={photoStyle(place)} aria-label={`About ${place.name}`}
          onClick={() => go("place/" + place.id)} />
        <span className="tt-trip-info" aria-hidden="true">
          <b>{place.name}</b>
          <span className="tt-num">{place.tag} · {duration(place.minutes)} · {place.fee ? `₹${place.fee}` : "free"}</span>
          {(badges.length > 0 || status !== "Planned" || votes > 0) && (
            <span className="tt-trip-badges">
              {status === "Visited" && <em className="is-ok"><TTIcon name="check" size={13} />Visited</em>}
              {status === "Skipped" && <em><TTIcon name="arrow" size={13} />Skipped</em>}
              {status === "Planned" && badges.map((b) => (
                <em key={b.kind} className={b.accent ? "is-accent" : ""}><TTIcon name={b.icon} size={13} />{b.label}</em>
              ))}
              {votes > 0 && <em className="tt-num"><TTIcon name="heart" size={13} />{votes}</em>}
            </span>
          )}
        </span>
      </m.div>
    </m.div>
  );
}

// The whole day: where you set off from, each leg and stop, and the gap slots in between.
export function Timeline({ trip, places, stops, slots, sunset, base, onActions, onAddGap, busy, onAddPlace, day }) {
  const slot = (k) => {
    const s = slots.find((x) => x.index === k);
    return s ? <GapSlot key={"gap" + s.place.id} slot={s} onAdd={onAddGap} busy={busy} className="is-plan" /> : null;
  };
  return (
    <div className={"tt-trip-tl" + (stops.length ? "" : " is-empty")}>
      {base}
      {slot(0)}
      {stops.map((s, i) => {
        const place = places[s.id];
        if (!place) return null;
        return (
          <React.Fragment key={s.id}>
            <Leg leg={s.leg} trip={trip} />
            <StopRow stop={s} place={place} trip={trip} i={i} sunset={sunset} onActions={onActions} />
            {slot(i + 1)}
          </React.Fragment>
        );
      })}
      <Pressable className="tt-trip-add" onClick={onAddPlace}>
        <TTIcon name="plus" size={19} />
        Add a place to Day {day + 1}
      </Pressable>
    </div>
  );
}
