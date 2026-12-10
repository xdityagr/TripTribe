import React, { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { ATTRIBUTION } from "./style.js";

// Points north as the map turns; tap to face north again.
export function Compass({ map }) {
  const reduce = useReducedMotion();
  const [bearing, setBearing] = useState(() => map?.getBearing() || 0);
  useEffect(() => {
    if (!map) return undefined;
    const on = () => setBearing(map.getBearing());
    map.on("rotate", on);
    return () => map.off("rotate", on);
  }, [map]);
  const turned = Math.abs(bearing) > 0.5;
  return (
    <Pressable className={"tt-map-ctl tt-map-glass tt-map-compass" + (turned ? " is-turned" : "")} disabled={!map}
      aria-label={turned ? "Turn the map to face north" : "The map faces north"}
      onClick={() => map?.easeTo({ bearing: 0, pitch: 0, duration: reduce ? 0 : 450 })}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" style={{ transform: `rotate(${-bearing}deg)` }}>
        <path className="tt-map-needle-n" d="M12 3.2 14.9 12H9.1z" />
        <path className="tt-map-needle-s" d="M9.1 12h5.8L12 20.8z" />
        <circle className="tt-map-needle-dot" cx="12" cy="12" r="1.25" />
      </svg>
    </Pressable>
  );
}

// Fly to where you are. Spins while the browser finds you.
export function Locate({ status, showing, onPress }) {
  const asking = status === "asking";
  return (
    <Pressable className={"tt-map-ctl tt-map-glass" + (showing ? " is-on" : "")} aria-label="Show where you are"
      aria-busy={asking} onClick={onPress}>
      {asking ? <span className="tt-map-spin" aria-hidden="true" /> : <TTIcon name="locate" size={22} />}
    </Pressable>
  );
}

// Plus and minus, for a mouse (pinch and double-tap do this on a phone).
export function Zoom({ map }) {
  return (
    <div className="tt-map-zoom tt-map-glass">
      <Pressable className="tt-map-zoom-btn" aria-label="Zoom in" disabled={!map} onClick={() => map?.zoomIn()}>
        <TTIcon name="plus" size={20} />
      </Pressable>
      <span className="tt-map-zoom-rule" />
      <Pressable className="tt-map-zoom-btn" aria-label="Zoom out" disabled={!map} onClick={() => map?.zoomOut()}>
        <TTIcon name="minus" size={20} />
      </Pressable>
    </div>
  );
}

// The credit OpenFreeMap and OpenStreetMap ask for: short, and opens to the full line.
export function Attribution() {
  const [open, setOpen] = useState(false);
  return (
    <div className={"tt-map-attr tt-map-glass" + (open ? " is-open" : "")}>
      <button type="button" className="tt-map-attr-btn" aria-expanded={open}
        aria-label={open ? "Hide map credits" : "Show map credits"} onClick={() => setOpen((o) => !o)}>
        <TTIcon name="info" size={15} />
      </button>
      {open ? (
        <span className="tt-map-attr-tx">
          {ATTRIBUTION.map((a, i) => (
            <React.Fragment key={a.href}>
              {i > 0 && <span aria-hidden="true"> · </span>}
              <a href={a.href} target="_blank" rel="noopener noreferrer">{a.label}</a>
            </React.Fragment>
          ))}
        </span>
      ) : (
        <span className="tt-map-attr-tx">© OpenStreetMap</span>
      )}
    </div>
  );
}
