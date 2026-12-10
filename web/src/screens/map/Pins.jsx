import React from "react";
import { TTIcon } from "../../kit/icons";
import { Pin } from "./MapCanvas";
import { countLabel, groupLook } from "./pins.js";

// Every pin is the same thing: a disc in its kind's colour with a white glyph, in a ring.
// Tribe picks are a size up; a group is a pin of its most common kind with a count badge;
// the picked pin rises above its spot on a small pointer, larger, with a halo.

function Name({ children }) {
  return <span className="tt-pin-name">{children}</span>;
}

function Disc({ children }) {
  return (
    <>
      <span className="tt-pin-tip" aria-hidden="true" />
      <span className="tt-pin-disc">{children}</span>
    </>
  );
}

// One place: a Tribe pick, a place from OpenStreetMap, a saved spot or a search result.
export function SpotPin({ spot, on = false, named = false, saved = false, onPress }) {
  const tribe = spot.source === "tribe";
  const what = tribe ? `${spot.gem ? "hidden gem, " : ""}Tribe pick` : spot.label || "place";
  return (
    <Pin lat={spot.lat} lon={spot.lon} z={on ? 50 : tribe ? 14 : spot.notable ? 12 : 10}>
      <button type="button" className={"tt-pin" + (tribe ? " is-tribe" : "") + (spot.notable ? " is-notable" : "") + (on ? " is-on" : "")}
        style={{ "--pin": spot.color }} aria-pressed={on} data-spot={spot.id}
        aria-label={`${spot.name}, ${what}${saved ? ", saved" : ""}`} onClick={onPress}>
        <Disc>
          <TTIcon name={spot.icon} size={tribe ? 18 : 16} />
        </Disc>
        {!on && spot.gem && (
          <span className="tt-pin-badge is-gem" aria-hidden="true">
            <TTIcon name="spark" size={10} />
          </span>
        )}
        {!on && saved && !spot.gem && (
          <span className="tt-pin-badge is-saved" aria-hidden="true">
            <TTIcon name="heartf" size={9} />
          </span>
        )}
        {(on || named) && <Name>{spot.name}</Name>}
      </button>
    </Pin>
  );
}

// Several places close together: the disc of their most common kind, and how many.
export function GroupPin({ c, noun, tribe = false, onPress }) {
  const look = groupLook(c.members);
  return (
    <Pin lat={c.lat} lon={c.lon} z={tribe ? 8 : 6}>
      <button type="button" className={"tt-pin is-group" + (tribe ? " is-tribe" : "")} style={{ "--pin": look.color }}
        aria-label={`${c.count} ${noun} here. Zoom in`} onClick={onPress}>
        <Disc>
          <TTIcon name={look.icon} size={tribe ? 18 : 16} />
        </Disc>
        <b className="tt-pin-badge is-count tt-num" aria-hidden="true">{countLabel(c.count)}</b>
      </button>
    </Pin>
  );
}

// A stop on the day, numbered in visit order (a route has an order), in the same disc.
export function StopPin({ stop, on, next, onPress }) {
  const done = stop.status !== "Planned";
  return (
    <Pin lat={stop.place.lat} lon={stop.place.lon} z={on ? 55 : 30}>
      <button type="button" className={"tt-pin is-stop is-tribe" + (on ? " is-on" : "") + (done ? " is-done" : "") + (next ? " is-next" : "")}
        aria-pressed={on} data-spot={stop.spot.id}
        aria-label={`Stop ${stop.n}: ${stop.place.name}${done ? `, ${stop.status.toLowerCase()}` : next ? ", next" : ""}`}
        onClick={onPress}>
        <Disc>
          {done && stop.status === "Visited" ? <TTIcon name="check" size={16} /> : <b className="tt-num">{stop.n}</b>}
        </Disc>
        {on && <Name>{stop.place.name}</Name>}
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
