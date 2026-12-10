import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { currentEngine, onEngine } from "./load.js";
import { ATTRIBUTION } from "./style.js";

// "google" | "maplibre": which map is drawing.
function useEngine() {
  const [engine, setEngine] = useState(currentEngine);
  useEffect(() => {
    setEngine(currentEngine());
    return onEngine(setEngine);
  }, []);
  return engine;
}

function useBearing(map) {
  const [bearing, setBearing] = useState(() => map?.getBearing() || 0);
  useEffect(() => {
    if (!map) return undefined;
    const on = () => setBearing(map.getBearing());
    on();
    map.on("rotate", on);
    return () => map.off("rotate", on);
  }, [map]);
  return bearing;
}

// The map's controls, one glass column on the right under the chips (as Apple Maps keeps
// them): zoom in and out for a mouse (pinch and double-tap do it on a phone), where you are,
// and a compass that shows only while the map is turned. Tap it to face north again.
export function MapControls({ map, locating, showing, onLocate }) {
  const reduce = useReducedMotion();
  const bearing = useBearing(map);
  const turned = Math.abs(bearing) > 0.5 && Math.abs(bearing) < 359.5;
  return (
    <div className="tt-map-ctls tt-map-glass" role="group" aria-label="Map controls">
      <span className="tt-map-ctls-zoom">
        <Pressable className="tt-map-ctl" aria-label="Zoom in" disabled={!map} onClick={() => map?.zoomIn()}>
          <TTIcon name="plus" size={20} />
        </Pressable>
        <Pressable className="tt-map-ctl" aria-label="Zoom out" disabled={!map} onClick={() => map?.zoomOut()}>
          <TTIcon name="minus" size={20} />
        </Pressable>
      </span>
      <Pressable className={"tt-map-ctl" + (showing ? " is-on" : "")} aria-label="Show where you are" aria-busy={locating}
        onClick={onLocate}>
        {locating ? <span className="tt-map-spin is-small" aria-hidden="true" /> : <TTIcon name="locate" size={21} />}
      </Pressable>
      <AnimatePresence initial={false}>
        {turned && (
          <m.span key="compass" className="tt-map-ctls-more" initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: 44, opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={springs.press}>
            <Pressable className="tt-map-ctl tt-map-compass" aria-label="Turn the map to face north"
              onClick={() => map?.easeTo({ bearing: 0, pitch: 0, duration: reduce ? 0 : 450 })}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{ transform: `rotate(${-bearing}deg)` }}>
                <path className="tt-map-needle-n" d="M12 3.2 14.9 12H9.1z" />
                <path className="tt-map-needle-s" d="M9.1 12h5.8L12 20.8z" />
                <circle className="tt-map-needle-dot" cx="12" cy="12" r="1.25" />
              </svg>
            </Pressable>
          </m.span>
        )}
      </AnimatePresence>
    </div>
  );
}

// The credit OpenFreeMap and OpenStreetMap ask for, as a small "i" that opens to the full line.
// It sits under the controls, where no sheet or card reaches while the map shows. Google's map
// carries its own logo and credits (gmaps.js keeps them above the sheet), so it shows none.
export function MapCredit() {
  return useEngine() === "google" ? null : <FreeMapCredit />;
}

function FreeMapCredit() {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  return (
    <div ref={box} className={"tt-map-credit" + (open ? " is-open" : "")}>
      <AnimatePresence initial={false}>
        {open && (
          <m.p key="credit" className="tt-map-credit-tx" initial={reduce ? { opacity: 0 } : { opacity: 0, x: 8, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, x: 8, scale: 0.96 }}
            transition={springs.press}>
            {ATTRIBUTION.map((a, i) => (
              <React.Fragment key={a.href}>
                {i > 0 && <span aria-hidden="true"> · </span>}
                <a href={a.href} target="_blank" rel="noopener noreferrer">{a.label}</a>
              </React.Fragment>
            ))}
          </m.p>
        )}
      </AnimatePresence>
      <button type="button" className="tt-map-credit-btn" aria-expanded={open}
        aria-label={open ? "Hide map credits" : "Map credits: OpenFreeMap, OpenMapTiles, OpenStreetMap"} onClick={() => setOpen((o) => !o)}>
        <TTIcon name="info" size={16} />
      </button>
    </div>
  );
}
