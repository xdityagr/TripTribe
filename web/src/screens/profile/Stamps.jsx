import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { memoryRoute, untilLabel } from "../trips/list.js";
import { passportStamps, nextStampSlot, tilt } from "./stamps.js";
import { Stamp } from "./TravelStyle";

// A round postmark with the month and year, and the wavy cancellation lines.
function Postmark({ month, year }) {
  return (
    <svg className="tt-profile-postmark" viewBox="0 0 84 40" aria-hidden="true">
      <circle cx="19" cy="20" r="16" />
      <text x="19" y="18.5" textAnchor="middle">{month}</text>
      <text x="19" y="26.5" textAnchor="middle">{year}</text>
      <path d="M40 12 q5 -3.5 10 0 t10 0 t10 0 t10 0" />
      <path d="M40 19 q5 -3.5 10 0 t10 0 t10 0 t10 0" />
      <path d="M40 26 q5 -3.5 10 0 t10 0 t10 0 t10 0" />
    </svg>
  );
}

// Stamps: one per city you have travelled to, and the next trip as an empty slot.
export function Stamps({ trips, today, go }) {
  const stamps = passportStamps(trips, today);
  const next = nextStampSlot(trips, today);
  if (!stamps.length)
    return (
      <div className="tt-profile-page is-empty">
        <div className="tt-profile-stamp-row">
          {[0, 1, 2].map((i) => (
            <span key={i} className="tt-profile-stamp-empty" style={{ "--tilt": tilt(i) + "deg" }}>
              {i === 0 && next ? (
                <>
                  <TTIcon name="plane" size={18} />
                  <b>{next.city.toUpperCase()}</b>
                  <small>{untilLabel(next, today)}</small>
                </>
              ) : (
                <TTIcon name="plus" size={18} />
              )}
            </span>
          ))}
        </div>
        <p className="tt-profile-page-note">
          {next ? `Your first stamp lands when you get back from ${next.city}.` : "Your first stamp lands when you get back from your first trip."}
        </p>
        {!next && (
          <Button variant="secondary" icon="plus" className="tt-profile-page-btn" onClick={() => go("plan")}>
            Plan a trip
          </Button>
        )}
      </div>
    );
  return (
    <div className="tt-profile-page">
      <ul className="tt-profile-stamp-row" role="list">
        {stamps.map((s, i) => (
          <m.li key={s.city} initial={{ opacity: 0, scale: 0.85, rotate: tilt(i) * 2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 24, delay: 0.05 + stagger(i) }}>
            <Pressable className="tt-profile-stamp-btn" onClick={() => go(memoryRoute(s.trip))}
              aria-label={`${s.city}, ${s.month.toLowerCase()} ${s.year}${s.count > 1 ? `, ${s.count} trips` : ""}. ${s.trip.story ? "Replay the story" : "Open the journal"}`}>
              <Stamp city={s.city} label={s.city.toUpperCase()} corner={s.count > 1 ? `×${s.count}` : null} tilt={tilt(i)} lazy>
                <Postmark month={s.month} year={s.year} />
              </Stamp>
            </Pressable>
          </m.li>
        ))}
        {next && (
          <li>
            <Pressable className="tt-profile-stamp-btn" onClick={() => go(`trip/${next.id}`)} aria-label={`${next.city}, ${untilLabel(next, today)}. Open the trip`}>
              <span className="tt-profile-stamp-empty" style={{ "--tilt": tilt(stamps.length) + "deg" }}>
                <TTIcon name="plane" size={18} />
                <b>{next.city.toUpperCase()}</b>
                <small>{untilLabel(next, today)}</small>
              </span>
            </Pressable>
          </li>
        )}
      </ul>
      <p className="tt-profile-page-note">
        {stamps.length} {stamps.length === 1 ? "city" : "cities"} so far. Tap a stamp to look back.
      </p>
    </div>
  );
}
