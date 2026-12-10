import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { CHIP_ORDER, KINDS, kindVars } from "./kinds.js";

// The chips: a row of separate floating white pills, each with its icon in a disc of its colour.
// One is on at a time: Tribe picks (layer null), a layer of what's around, or your saved places.
// The one that's on is the navbar's raised pill, ringed and labelled in its colour, its disc filled
// with it, and it springs; tapping it again goes back to Tribe picks. The row scrolls sideways.

function Chip({ id, on, pop, palette, icon, busy, label, onPress, children }) {
  return (
    <Pressable className={"tt-map-chip tt-k" + (on ? " is-on" : "") + (pop ? " is-pop" : "")} data-chip={id}
      style={kindVars(palette)} aria-pressed={on} aria-label={label} onClick={onPress}>
      <span className="tt-map-chip-disc" aria-hidden="true">
        {busy ? <span className="tt-map-spin is-small" /> : <TTIcon name={icon} size={17} />}
      </span>
      <span>{children}</span>
    </Pressable>
  );
}

// Whether the row has more to its right, for the fade.
function useEnd(ref) {
  const [end, setEnd] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => setEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
    read();
    el.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      el.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, []);
  return end;
}

export function LayerChips({ layer, busy, onLayer, savedCount }) {
  const reduce = useReducedMotion();
  const row = useRef(null);
  const end = useEnd(row);
  const on = layer || "picks";
  // The chip that just came on springs; the one on when the map opens does not.
  const [pop, setPop] = useState(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else setPop(on);
  }, [on]);
  // Keep the chip that's on in view, gliding to it (jumping, when the map opens).
  const placed = useRef(false);
  useLayoutEffect(() => {
    const el = row.current;
    const chip = el?.querySelector(`[data-chip="${on}"]`);
    const smooth = placed.current && !reduce;
    placed.current = true;
    if (!chip) return;
    const start = chip.offsetLeft, stop = start + chip.offsetWidth, view = el.clientWidth, at = el.scrollLeft;
    let to = at;
    if (stop > at + view - 36) to = stop - view + 44;
    else if (start < at + 8) to = start - 14;
    if (Math.abs(to - at) > 1) el.scrollTo({ left: Math.max(0, to), behavior: smooth ? "smooth" : "auto" });
  }, [on]);

  const tap = (k) => onLayer(k === "picks" || k === on ? null : k);
  return (
    <div ref={row} className={"tt-map-chips" + (end ? " is-end" : "")} role="toolbar" aria-label="Show on the map">
      <Chip id="picks" on={on === "picks"} pop={pop === "picks"} palette="picks" icon="spark" onPress={() => tap("picks")}
        label="Tribe picks">Tribe picks</Chip>
      {CHIP_ORDER.map((k) => (
        <Chip key={k} id={k} on={on === k} pop={pop === k} palette={k} icon={KINDS[k].icon} busy={busy && on === k}
          label={on === k ? `${KINDS[k].label}: shown. Back to Tribe picks` : `Show ${KINDS[k].noun} around here`} onPress={() => tap(k)}>
          {KINDS[k].label}
        </Chip>
      ))}
      {savedCount > 0 && (
        <Chip id="saved" on={on === "saved"} pop={pop === "saved"} palette="saved" icon={on === "saved" ? "heartf" : "heart"}
          label={on === "saved" ? "Saved: shown. Back to Tribe picks" : "Show your saved places"} onPress={() => tap("saved")}>
          Saved
        </Chip>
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
