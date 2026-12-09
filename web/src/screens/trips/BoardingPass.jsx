import React from "react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { Faces } from "../../app/common.jsx";
import { cityPhoto } from "../../app/photos.js";
import { rangeLabel } from "../../app/format.js";
import { readiness } from "./ready.js";
import { cityCode, barcode, ticketCode } from "./ticket.js";
import { whenLabel } from "./list.js";

// The barcode on the ticket stub, drawn from the trip id so it never changes.
export function Barcode({ seed, faded = false }) {
  const bars = barcode(seed);
  return (
    <svg className={"tt-trips-barcode" + (faded ? " is-faded" : "")} viewBox="0 0 88 26" preserveAspectRatio="none" aria-hidden="true">
      {bars.map((b) => <rect key={b.x} x={b.x} y="0" width={b.w} height="26" rx=".3" />)}
    </svg>
  );
}

// Dashed arc between the two airports with the plane riding on top.
export function RouteArc() {
  return (
    <span className="tt-trips-arc" aria-hidden="true">
      <svg viewBox="0 0 120 44" preserveAspectRatio="none">
        <path d="M4 34 Q60 -6 116 34" vectorEffect="non-scaling-stroke" />
      </svg>
      <i className="tt-trips-arc-from" />
      <i className="tt-trips-arc-to" />
      <span className="tt-trips-arc-plane"><TTIcon name="plane" size={16} /></span>
    </span>
  );
}

// Boarding-pass ticket v2 for the next trip (home.html .tk2, x1.3).
export function BoardingPass({ trip, data, today, onOpen }) {
  const homes = data.home_cities;
  const home = data.home;
  const from = cityCode(home, homes);
  const to = cityCode(trip.city, homes);
  const when = whenLabel(trip, today);
  const ready = readiness(trip);
  const members = Array.isArray(trip.members) ? trip.members : null;
  const dates = rangeLabel(trip.date, trip.duration || 1);
  const label = [trip.title, `${home ? home + " to " : ""}${trip.city}`, dates, when.text, ready != null && `${ready}% ready`]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="tt-trips-pass-wrap">
      <Pressable className="tt-trips-pass" onClick={onOpen} aria-label={label}>
        <span className="tt-trips-pass-win">
          <img src={cityPhoto(trip.city).src} alt="" />
          <span className={"tt-trips-pass-chip" + (when.live ? " is-live" : "")}>
            <i />
            {when.text}
          </span>
        </span>
        <span className="tt-trips-pass-route">
          <span className="tt-trips-pass-end">
            <b>{from}</b>
            <small>{home || "Home"}</small>
          </span>
          <RouteArc />
          <span className="tt-trips-pass-end is-to">
            <b>{to}</b>
            <small>{trip.city}</small>
          </span>
        </span>
        <span className="tt-trips-pass-perf" />
        <span className="tt-trips-pass-stub">
          <span>
            <small>DATES</small>
            <b className={"tt-num" + (dates.length > 11 ? " is-long" : "")}>{dates.replace(" – ", "–")}</b>
          </span>
          {ready != null ? (
            <span>
              <small>PLAN</small>
              <b className="tt-num">{ready}% ready</b>
            </span>
          ) : (
            <span>
              <small>LENGTH</small>
              <b className="tt-num">{trip.duration} {trip.duration === 1 ? "day" : "days"}</b>
            </span>
          )}
          {members && members.length > 0 && (
            <span>
              <small>GOING</small>
              <Faces names={members} max={3} size={26} className="tt-trips-pass-faces" />
            </span>
          )}
        </span>
        <span className="tt-trips-pass-code">
          <Barcode seed={trip.id} />
          <span>{ticketCode(trip, homes)}</span>
        </span>
      </Pressable>
    </div>
  );
}
