import React from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { KINDS, KIND_ORDER } from "./kinds.js";

function LayerChip({ on, color, icon, busy, onPress, children, label }) {
  return (
    <Pressable className={"tt-map-chip tt-map-glass" + (on ? " is-on" : "")} style={{ "--chip": color }}
      aria-pressed={on} aria-label={label} onClick={onPress}>
      {busy ? <span className="tt-map-spin is-small" aria-hidden="true" /> : <TTIcon name={icon} size={17} />}
      <span>{children}</span>
    </Pressable>
  );
}

// Tribe picks (on or off), one layer of what's around at a time, and saved spots.
export function LayerChips({ tribe, onTribe, layer, busy, onLayer, savedCount, savedOn, onSaved }) {
  return (
    <div className="tt-map-chips" role="toolbar" aria-label="Show on the map">
      <LayerChip on={tribe} color="#ff6a3d" icon="spark" onPress={onTribe}
        label={tribe ? "Tribe picks: shown. Hide them" : "Show Tribe picks"}>Tribe picks</LayerChip>
      {KIND_ORDER.map((k) => (
        <LayerChip key={k} on={layer === k} busy={busy && layer === k} color={KINDS[k].color} icon={KINDS[k].icon}
          label={layer === k ? `${KINDS[k].label}: shown. Hide` : `Show ${KINDS[k].noun} around here`} onPress={() => onLayer(k)}>
          {KINDS[k].label}
        </LayerChip>
      ))}
      {savedCount > 0 && (
        <LayerChip on={savedOn} color="#d6336c" icon={savedOn ? "heartf" : "heart"} onPress={onSaved}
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
              <Pressable className={"tt-map-note tt-map-glass is-action" + (note.tone ? " is-" + note.tone : "")} onClick={note.onPress}>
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
