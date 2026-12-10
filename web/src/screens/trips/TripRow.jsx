import React from "react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { cityPhoto } from "../../app/photos.js";
import { rangeLabel } from "../../app/format.js";
import { readiness } from "./ready.js";
import { untilLabel } from "./list.js";

// A further trip as a slim row (home.html .mini, x1.3). Trips already started show their year.
export function TripRow({ trip, today, onOpen, lazy = false }) {
  const ahead = trip.date > today;
  const ready = ahead ? readiness(trip) : null;
  const dates = rangeLabel(trip.date, trip.duration || 1);
  const meta = `${dates} · ${ahead ? untilLabel(trip, today) : trip.date.slice(0, 4)}`;
  return (
    <Pressable className="tt-trips-row" onClick={onOpen} aria-label={`${trip.title}, ${meta}${ready != null ? `, ${ready}% ready` : ""}`}>
      <img className="tt-trips-row-pic" src={cityPhoto(trip.city).src} alt="" loading={lazy ? "lazy" : undefined} />
      <span className="tt-trips-row-text">
        <b>{trip.title}</b>
        <span className="tt-num">{meta}</span>
      </span>
      {ready != null ? (
        <span className="tt-trips-row-chip tt-num">{ready}%</span>
      ) : (
        <TTIcon name="chev" size={18} className="tt-trips-row-chev" />
      )}
    </Pressable>
  );
}
