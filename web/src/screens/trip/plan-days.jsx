import React, { useEffect, useRef } from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { stagger } from "../../kit/motion.js";
import { addDays, dayLabel } from "../../app/format.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { dayCost } from "./plan-budget.js";

// Until every place has its own photo, fallbacks repeat the city photo. They are zoomed in
// and cropped by key, so each card shows a different part of it.
const CROPS = ["22% 30%", "78% 22%", "50% 64%", "12% 74%", "88% 78%", "38% 14%", "64% 46%"];
export const cropFor = (key) => CROPS[[...String(key)].reduce((a, c) => a + c.charCodeAt(0), 0) % CROPS.length];
export function photoBg(photo, key, zoom = "240%") {
  return photo.fallback
    ? { backgroundImage: `url(${photo.src})`, backgroundSize: zoom, backgroundPosition: cropFor(key) }
    : { backgroundImage: `url(${photo.src})`, backgroundPosition: "center" };
}

// Photo day cards: DAY 1 · Fri 25 · 5 stops · ₹863 (per person).
export function DayRail({ trip, places, day, setDay }) {
  const rail = useRef(null);
  useEffect(() => {
    const el = rail.current?.children[day];
    if (el && rail.current) rail.current.scrollTo({ left: el.offsetLeft - 20, behavior: "smooth" });
  }, [day]);
  return (
    <div className="tt-trip-days" ref={rail} role="tablist" aria-label="Days of the trip">
      {trip.days.map((stops, i) => {
        const first = stops[0] && places[stops[0].id];
        const photo = first ? placePhoto(first) : cityPhoto(trip.city);
        const each = dayCost(stops, places, trip.members.length).each;
        const on = i === day;
        return (
          <m.div key={i} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: stagger(i), duration: 0.25 }}>
            <Pressable
              role="tab"
              aria-selected={on}
              className={"tt-trip-day" + (on ? " is-on" : "")}
              style={photoBg(photo, (first?.id || "") + i, "175%")}
              onClick={() => setDay(i)}
            >
              <span className="tt-trip-day-tx">
                <small>Day {i + 1}</small>
                <b className="tt-num">{dayLabel(addDays(trip.date, i)).replace(/ \S+$/, "")}</b>
                <span className="tt-num">
                  {stops.length ? `${stops.length} ${stops.length === 1 ? "stop" : "stops"} · ₹${each.toLocaleString("en-IN")}` : "Free day"}
                </span>
              </span>
            </Pressable>
          </m.div>
        );
      })}
    </div>
  );
}

// The ring: share of the daily budget this day costs each person.
export function BudgetRing({ value, over }) {
  const r = 19.5, c = 2 * Math.PI * r;
  return (
    <svg className="tt-trip-ring" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r={r} className="tt-trip-ring-track" />
      <m.circle
        cx="22" cy="22" r={r}
        className={"tt-trip-ring-val" + (over ? " is-over" : "")}
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - Math.max(0.02, value)) }}
        transition={{ type: "spring", stiffness: 120, damping: 22 }}
        transform="rotate(-90 22 22)"
      />
    </svg>
  );
}
