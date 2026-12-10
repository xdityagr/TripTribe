import React, { useRef, useState } from "react";
import { TTIcon } from "../../kit/icons";
import { ratingText } from "./card.js";
import { kindVars, typeLook } from "./kinds.js";
import { Pin } from "./MapCanvas";
import { turnTo } from "./heading.js";
import { countLabel, groupLook, opensNow } from "./pins.js";

// The map's pins. The best places in view are round photos of the place itself (a coral ring
// and sparkle for Tribe picks, a white ring and the type's glyph otherwise), with their name
// under them. Everything else is a white disc with its type's glyph in its type's colour.
// Groups are two small faces and a count, or a disc and a count. No numbers anywhere else,
// except a trip day's stops. Pins pop in, one after another (`delay`, in ms).

const what = (spot, pick) => {
  if (pick) return `${spot.gem ? "hidden gem, " : ""}Tribe pick`;
  const r = ratingText(spot.rating);
  return [spot.type || spot.label || "place", r ? `rated ${r}` : null, opensNow(spot) ? "open now" : null].filter(Boolean).join(", ");
};

// A small green dot: open right now (cafés and food).
const OpenDot = ({ spot }) => (opensNow(spot) ? <span className="tt-pin-open" aria-hidden="true" /> : null);

function Name({ children }) {
  return <span className="tt-pin-name">{children}</span>;
}

// One place drawn as its own photo, 50 px, ring and badge.
export function PhotoPin({ spot, url, pick = false, on = false, saved = false, delay = 0, onPress }) {
  const [broken, setBroken] = useState(false);
  if (broken) return <IconPin spot={spot} pick={pick} on={on} saved={saved} delay={delay} named onPress={onPress} />;
  const look = typeLook(spot);
  return (
    <Pin lat={spot.lat} lon={spot.lon} z={on ? 50 : pick ? 16 : 14}>
      <button type="button" className={"tt-pin is-photo tt-k" + (pick ? " is-pick" : "") + (on ? " is-on" : "")}
        style={{ ...kindVars(look.palette), "--d": `${delay}ms` }} aria-pressed={on} data-spot={spot.id}
        aria-label={`${spot.name}, ${what(spot, pick)}${saved ? ", saved" : ""}`} onClick={onPress}>
        <span className="tt-pin-ph">
          <img src={url} alt="" draggable={false} decoding="async" onError={() => setBroken(true)} />
        </span>
        <span className="tt-pin-badge" aria-hidden="true">
          <TTIcon name={pick ? "spark" : look.icon} size={13} />
        </span>
        <OpenDot spot={spot} />
        <Name>{spot.name}</Name>
      </button>
    </Pin>
  );
}

// One place as a disc with its type's glyph. Picked, it fills with its colour and says its name.
export function IconPin({ spot, pick = false, on = false, saved = false, named = false, delay = 0, onPress }) {
  const look = typeLook(spot);
  return (
    <Pin lat={spot.lat} lon={spot.lon} z={on ? 50 : pick ? 13 : 10}>
      <button type="button" className={"tt-pin is-icon tt-k" + (pick ? " is-pick" : "") + (on ? " is-on" : "")}
        style={{ ...kindVars(look.palette), "--d": `${delay}ms` }} aria-pressed={on} data-spot={spot.id}
        aria-label={`${spot.name}, ${what(spot, pick)}${saved ? ", saved" : ""}`} onClick={onPress}>
        <span className="tt-pin-disc">
          <TTIcon name={look.icon} size={18} />
        </span>
        {pick && !on && (
          <span className="tt-pin-mark is-pick" aria-hidden="true">
            <TTIcon name="spark" size={10} />
          </span>
        )}
        {saved && !pick && !on && (
          <span className="tt-pin-mark is-saved" aria-hidden="true">
            <TTIcon name="heartf" size={9} />
          </span>
        )}
        <OpenDot spot={spot} />
        {(on || named) && <Name>{spot.name}</Name>}
      </button>
    </Pin>
  );
}

// Several places close together: two of their faces and how many more, or, with no photos,
// the disc of their most common type and how many.
export function GroupPin({ c, faces = [], noun, delay = 0, onPress }) {
  const look = typeLook(groupLook(c.members));
  const label = `${c.count} ${noun} here. Zoom in`;
  if (faces.length) {
    const more = c.count - faces.length;
    return (
      <Pin lat={c.lat} lon={c.lon} z={8}>
        <button type="button" className={"tt-pin is-group is-faces" + (faces.length > 1 ? " is-two" : "")} style={{ "--d": `${delay}ms` }}
          aria-label={label} onClick={onPress}>
          {faces.map((url, i) => (
            <span key={url} className={"tt-pin-face" + (i ? " is-back" : "")}>
              <img src={url} alt="" draggable={false} decoding="async" />
            </span>
          ))}
          {more > 0 && <b className="tt-pin-count tt-num" aria-hidden="true">+{countLabel(more)}</b>}
        </button>
      </Pin>
    );
  }
  return (
    <Pin lat={c.lat} lon={c.lon} z={6}>
      <button type="button" className="tt-pin is-icon is-group tt-k" style={{ ...kindVars(look.palette), "--d": `${delay}ms` }}
        aria-label={label} onClick={onPress}>
        <span className="tt-pin-disc">
          <TTIcon name={look.icon} size={18} />
        </span>
        <b className="tt-pin-count tt-num" aria-hidden="true">{countLabel(c.count)}</b>
      </button>
    </Pin>
  );
}

// A stop on the day, numbered in visit order (a route has an order): the only numbers on the map.
// With a photo it is the place's own photo in a coral ring, its number in a badge; without one, a
// coral disc with the number.
export function StopPin({ stop, url, on, next, onPress }) {
  const [broken, setBroken] = useState(false);
  const done = stop.status !== "Planned";
  const mark = done && stop.status === "Visited" ? <TTIcon name="check" size={url && !broken ? 12 : 16} /> : stop.n;
  const photo = url && !broken;
  return (
    <Pin lat={stop.place.lat} lon={stop.place.lon} z={on ? 55 : 30}>
      <button type="button" className={"tt-pin is-stop" + (photo ? " has-photo" : "") + (on ? " is-on" : "") + (done ? " is-done" : "") + (next ? " is-next" : "")}
        aria-pressed={on} data-spot={stop.spot.id}
        aria-label={`Stop ${stop.n}: ${stop.place.name}${done ? `, ${stop.status.toLowerCase()}` : next ? ", next" : ""}`}
        onClick={onPress}>
        {photo ? (
          <>
            <span className="tt-pin-ph">
              <img src={url} alt="" draggable={false} decoding="async" onError={() => setBroken(true)} />
            </span>
            <b className="tt-pin-stopn tt-num" aria-hidden="true">{mark}</b>
          </>
        ) : (
          <span className="tt-pin-disc">
            {typeof mark === "number" ? <b className="tt-num">{mark}</b> : mark}
          </span>
        )}
        {on && <Name>{stop.place.name}</Name>}
      </button>
    </Pin>
  );
}

// You: a blue dot that breathes, with a soft cone the way the phone faces (heading, degrees from
// north) when the phone has a compass. The map never turns, so the cone turns by the heading alone,
// the short way round.
export function YouDot({ pos, heading = null }) {
  const turn = useRef(null);
  if (Number.isFinite(heading)) turn.current = turnTo(turn.current, heading);
  return (
    <Pin lat={pos.lat} lon={pos.lon} z={25}>
      <span className="tt-you" role="img" aria-label="You are here">
        {Number.isFinite(heading) && <span className="tt-you-cone" style={{ transform: `rotate(${turn.current}deg)` }} />}
        <span className="tt-you-halo" />
        <span className="tt-you-dot" />
      </span>
    </Pin>
  );
}
