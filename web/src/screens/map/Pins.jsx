import React from "react";
import { TTIcon } from "../../kit/icons";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { photoSpot } from "../place/spot.js";
import { Pin } from "./MapCanvas";

const small = (ph) => ph.small || ph.src;
export const spotPhoto = (spot) =>
  spot.place ? placePhoto(spot.place) : spot.source === "city" && spot.catalogue ? cityPhoto(spot.name) : null;

function Name({ children }) {
  return <span className="tt-pin-name">{children}</span>;
}

// A Tribe pick: the place's photo in a white ring, with a spark when it's a hidden gem.
export function PhotoPin({ spot, on, named, onPress }) {
  const ph = spotPhoto(spot);
  return (
    <Pin lat={spot.lat} lon={spot.lon} z={on ? 40 : 8}>
      <button type="button" className={"tt-pin tt-pin-photo" + (on ? " is-on" : "")} aria-pressed={on} data-spot={spot.id}
        aria-label={`${spot.name}${spot.gem ? ", hidden gem" : ""}, Tribe pick`} onClick={onPress}>
        <span className="tt-pin-ph" style={{ backgroundImage: `url(${small(ph)})`, backgroundPosition: photoSpot(spot.place?.id || spot.id) }} />
        {spot.gem && (
          <span className="tt-pin-gem">
            <TTIcon name="spark" size={11} />
          </span>
        )}
        {(on || named) && <Name>{spot.name}</Name>}
      </button>
    </Pin>
  );
}

// A place from OpenStreetMap: a disc in its layer's colour with a white icon.
export function KindPin({ spot, on, named, saved, onPress }) {
  return (
    <Pin lat={spot.lat} lon={spot.lon} z={on ? 40 : spot.notable ? 12 : 10}>
      <button type="button" className={"tt-pin tt-pin-kind" + (on ? " is-on" : "") + (spot.notable ? " is-notable" : "")}
        style={{ "--pin": spot.color }} aria-pressed={on} data-spot={spot.id} aria-label={`${spot.name}, ${spot.label}`} onClick={onPress}>
        <span className="tt-pin-disc">
          <TTIcon name={spot.icon} size={on ? 19 : 16} />
        </span>
        {saved && (
          <span className="tt-pin-saved">
            <TTIcon name="heartf" size={10} />
          </span>
        )}
        {(on || named) && <Name>{spot.name}</Name>}
      </button>
    </Pin>
  );
}

// Several pins close together: how many, in the layer's colour (Tribe picks show a photo).
export function ClusterPin({ c, color, photo, label, onPress }) {
  const ph = photo ? spotPhoto(c.members[0]) : null;
  return (
    <Pin lat={c.lat} lon={c.lon} z={6}>
      <button type="button" className={"tt-pin tt-pin-cluster" + (ph ? " is-photo" : "")} style={{ "--pin": color }}
        aria-label={`${c.count} ${label} here. Zoom in`} onClick={onPress}>
        {ph && <span className="tt-pin-ph" style={{ backgroundImage: `url(${small(ph)})`, backgroundPosition: photoSpot(c.members[0].place?.id || "") }} />}
        <b className="tt-num">{c.count}</b>
      </button>
    </Pin>
  );
}

// A stop on the day, numbered in visit order.
export function StopPin({ stop, on, next, onPress }) {
  const done = stop.status !== "Planned";
  return (
    <Pin lat={stop.place.lat} lon={stop.place.lon} z={on ? 45 : 30}>
      <button type="button" className={"tt-pin tt-pin-stop" + (on ? " is-on" : "") + (done ? " is-done" : "") + (next ? " is-next" : "")}
        aria-pressed={on} aria-label={`Stop ${stop.n}: ${stop.place.name}${done ? `, ${stop.status.toLowerCase()}` : next ? ", next" : ""}`}
        onClick={onPress}>
        <span className="tt-pin-num tt-num">{done && stop.status === "Visited" ? <TTIcon name="check" size={15} /> : stop.n}</span>
        {on && <Name>{stop.place.name}</Name>}
      </button>
    </Pin>
  );
}

// A search result or saved spot that isn't on any layer: a tall pin in its colour.
export function DropPin({ spot, on, onPress }) {
  return (
    <Pin lat={spot.lat} lon={spot.lon} anchor="bottom" z={on ? 50 : 20}>
      <button type="button" className={"tt-pin tt-pin-drop" + (on ? " is-on" : "")} style={{ "--pin": spot.color }}
        aria-pressed={on} data-spot={spot.id} aria-label={spot.name} onClick={onPress}>
        <svg className="tt-pin-drop-shape" width="38" height="48" viewBox="0 0 38 48" aria-hidden="true">
          <path d="M19 46.5C19 46.5 3 30.6 3 19a16 16 0 0 1 32 0c0 11.6-16 27.5-16 27.5Z" />
        </svg>
        <span className="tt-pin-drop-ic">
          <TTIcon name={spot.icon} size={17} />
        </span>
      </button>
    </Pin>
  );
}

// You: a blue dot that breathes.
export function YouDot({ pos }) {
  return (
    <Pin lat={pos.lat} lon={pos.lon} z={25}>
      <span className="tt-you" role="img" aria-label="You are here">
        <span className="tt-you-halo" />
        <span className="tt-you-dot" />
      </span>
    </Pin>
  );
}
