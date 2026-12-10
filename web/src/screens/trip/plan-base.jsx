import React, { useEffect, useState } from "react";
import { m } from "motion/react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { IconButton, Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { clock } from "../../app/format.js";
import { cityPhoto } from "../../app/photos.js";
import { areaOf, areasFor, baseLabel, stepEnd, stepStart, WINDOW } from "./plan-areas.js";
import { photoStyle } from "./plan-timeline.jsx";

// The first node of the timeline: where each day starts and ends.
export function BaseRow({ trip, places, onOpen }) {
  const label = baseLabel(trip, places);
  return (
    <Pressable className={"tt-trip-base" + (label ? "" : " is-unset")} onClick={onOpen}>
      <span className="tt-trip-base-ic" aria-hidden="true"><TTIcon name="bed" size={17} /></span>
      <span className="tt-trip-base-tx">
        <small>Where you're staying</small>
        <b>{label || "Set your area"}</b>
        <span className="tt-num">
          {label ? "" : "City centre for now · "}out {clock(trip.start)} · back {clock(trip.end)}
        </span>
      </span>
      <TTIcon name="chev" size={18} className="tt-trip-base-chev" />
    </Pressable>
  );
}

function TimeStep({ label, value, onStep, canDown, canUp }) {
  return (
    <div className="tt-trip-ts" role="group" aria-label={label}>
      <span className="tt-trip-ts-l"><TTIcon name="clock" size={17} />{label}</span>
      <IconButton icon="minus" label={`Earlier ${label.toLowerCase()}`} variant="soft" size={18} disabled={!canDown} onClick={() => onStep(-1)} />
      <b className="tt-trip-ts-v tt-num" aria-live="polite">{clock(value)}</b>
      <IconButton icon="plus" label={`Later ${label.toLowerCase()}`} variant="soft" size={18} disabled={!canUp} onClick={() => onStep(1)} />
    </div>
  );
}

// Pick the area (or the exact place) you're based at, and the day's window.
export function BaseSheet({ open, onClose, trip, places, run }) {
  const areas = areasFor(trip.city, places);
  const [origin, setOrigin] = useState(trip.origin_id || null);
  const [win, setWin] = useState({ start: trip.start, end: trip.end });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    setError("");
    setOrigin(trip.origin_id || null);
    setWin({ start: trip.start, end: trip.end });
  }, [open]);
  const area = areaOf(origin, trip.city, places);
  const centre = { backgroundImage: `url(${cityPhoto(trip.city).src})`, backgroundPosition: "50% 40%" };
  const changed = origin !== (trip.origin_id || null) || win.start !== trip.start || win.end !== trip.end;

  const save = async () => {
    setBusy(true);
    setError("");
    const r = await run("base", { origin_id: origin, start: win.start, end: win.end }, { onError: setError });
    setBusy(false);
    if (r) onClose();
  };

  const tile = (key, name, sub, style, on, pick, i) => (
    <m.div key={key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.24 }}>
      <Pressable className={"tt-trip-area" + (on ? " is-on" : "")} aria-pressed={on} onClick={pick}
        style={style}>
        <span className="tt-trip-area-tx"><b>{name}</b><span>{sub}</span></span>
        {on && <span className="tt-trip-area-tick" aria-hidden="true"><TTIcon name="check" size={15} /></span>}
      </Pressable>
    </m.div>
  );

  return (
    <Sheet open={open} onClose={onClose} title="Where you're staying">
      <p className="tt-trip-sheet-lead">Each day starts and ends here, so the times between stops are right.</p>
      <div className="tt-trip-areas">
        {tile("centre", "City centre", "The default", centre, !origin, () => setOrigin(null), 0)}
        {areas.map((a, i) =>
          tile(a.name, a.name, a.places.map((p) => p.name).slice(0, 2).join(" · "), photoStyle(a.places[0]), area?.name === a.name,
            () => setOrigin(a.anchor), i + 1))}
      </div>
      {area && area.places.length > 1 && (
        <>
          <h3 className="tt-trip-sheet-h">Closest to</h3>
          <div className="tt-trip-chips">
            {area.places.map((p) => (
              <Chip key={p.id} selected={origin === p.id} onToggle={() => setOrigin(p.id)}>{p.name}</Chip>
            ))}
          </div>
        </>
      )}
      <h3 className="tt-trip-sheet-h">Your day</h3>
      <div className="tt-trip-tsw">
        <TimeStep label="Head out" value={win.start} canDown={win.start > WINDOW.first} canUp={win.start < WINDOW.last}
          onStep={(d) => setWin(stepStart(win.start, win.end, d))} />
        <TimeStep label="Back by" value={win.end} canDown={win.end > win.start + WINDOW.gap} canUp={win.end < WINDOW.latest}
          onStep={(d) => setWin(stepEnd(win.start, win.end, d))} />
      </div>
      {error && <p className="tt-trip-sheet-err" role="alert">{error}</p>}
      <div className="tt-trip-sheet-cta">
        <Button variant="cta" icon="check" disabled={!changed || busy} onClick={save}>
          {busy ? "Re-planning…" : "Save and re-time the days"}
        </Button>
      </div>
    </Sheet>
  );
}
