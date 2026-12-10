import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { KINDS, KIND_ORDER } from "./kinds.js";

const CORAL = "#ff6a3d";
const SAVED = "#d6336c";

function LayerChip({ on, color, icon, busy, onPress, children, label }) {
  return (
    <Pressable className={"tt-map-chip" + (on ? " is-on" : "")} style={{ "--chip": color }}
      aria-pressed={on} aria-label={label} onClick={onPress}>
      {busy ? <span className="tt-map-spin is-small" aria-hidden="true" /> : <TTIcon name={icon} size={17} />}
      <span>{children}</span>
    </Pressable>
  );
}

// Fades the row's ends only where there is more to scroll to.
function useEnds(ref) {
  const [ends, setEnds] = useState({ start: true, end: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => {
      const start = el.scrollLeft <= 2;
      const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setEnds((e) => (e.start === start && e.end === end ? e : { start, end }));
    };
    read();
    el.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      el.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);
  return ends;
}

// Tribe picks (on or off), one layer of what's around at a time, and saved spots. Frosted
// pills with ink glyphs; the one that's on fills with its colour. Tap it again to turn it off.
export function LayerChips({ tribe, onTribe, layer, busy, onLayer, savedCount, savedOn, onSaved }) {
  const row = useRef(null);
  const ends = useEnds(row);
  return (
    <div ref={row} className={"tt-map-chips" + (ends.start ? "" : " is-scrolled") + (ends.end ? " is-end" : "")}
      role="toolbar" aria-label="Show on the map">
      <LayerChip on={tribe} color={CORAL} icon="spark" onPress={onTribe}
        label={tribe ? "Tribe picks: shown. Hide them" : "Show Tribe picks"}>Tribe picks</LayerChip>
      {KIND_ORDER.map((k) => (
        <LayerChip key={k} on={layer === k} busy={busy && layer === k} color={KINDS[k].color} icon={KINDS[k].icon}
          label={layer === k ? `${KINDS[k].label}: shown. Hide` : `Show ${KINDS[k].noun} around here`} onPress={() => onLayer(k)}>
          {KINDS[k].label}
        </LayerChip>
      ))}
      {savedCount > 0 && (
        <LayerChip on={savedOn} color={SAVED} icon={savedOn ? "heartf" : "heart"} onPress={onSaved}
          label={savedOn ? "Saved spots: shown. Hide them" : "Show your saved spots"}>Saved</LayerChip>
      )}
    </div>
  );
}

// One line under the chips: loading, a problem, "zoom in", or "Search this area".
export function LayerNote({ note }) {
  const reduce = useReducedMotion();
  return (
    <div className="tt-map-note-row" aria-live="polite">
      <AnimatePresence initial={false}>
        {note && (
          <m.div key={note.key} initial={reduce ? false : { opacity: 0, y: -6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }} transition={springs.press}>
            {note.onPress ? (
              <Pressable className={"tt-map-note is-action" + (note.tone ? " is-" + note.tone : "")} onClick={note.onPress}>
                <TTIcon name={note.icon || "search2"} size={16} />
                {note.text}
              </Pressable>
            ) : (
              <span className={"tt-map-note tt-map-glass" + (note.tone ? " is-" + note.tone : "")} role="status">
                {note.busy ? <span className="tt-map-spin is-small" aria-hidden="true" /> : note.icon && <TTIcon name={note.icon} size={16} />}
                {note.text}
              </span>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
