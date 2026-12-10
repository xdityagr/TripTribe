import React from "react";
import { TTIcon } from "../../kit/icons";
import { Chip } from "../../kit/Chip";
import { Segmented } from "../../kit/Segmented";
import { INTERESTS } from "./draft.js";

const ICONS = { Heritage: "fort", Food: "bowl", Nature: "leaf2", History: "scroll", Craft: "pot", Shopping: "bag" };
const PACES = ["Easy", "Balanced", "Packed"].map((p) => ({ value: p, label: p }));
const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

function paceNote(pace, group, count) {
  if (pace === "Packed") return "As much as each day allows, with short breaks. Best with an early start.";
  if (pace === "Balanced") return "A full day with time to wander between stops and a proper lunch.";
  const fit =
    group === "Family" ? " Good with kids." :
    group === "Couple" ? " Good for two." :
    count > 2 ? ` Good for a group of ${WORDS[count] || count}.` : "";
  return "A few stops a day, long lunches and a quiet evening." + fit;
}

export function Vibe({ draft, update }) {
  const toggle = (x) => {
    const on = draft.interests.includes(x);
    update({ interests: INTERESTS.filter((y) => (y === x ? !on : draft.interests.includes(y))) });
  };
  return (
    <>
      <div className="tt-plan-ichips">
        {INTERESTS.map((x) => (
          <Chip key={x} className="tt-plan-ichip" icon={ICONS[x]} selected={draft.interests.includes(x)} onToggle={() => toggle(x)}>
            {x}
          </Chip>
        ))}
      </div>
      <p className="tt-plan-lab tt-plan-lab-pace">
        <span>Pace</span>
      </p>
      <div className="tt-plan-pace">
        <Segmented variant="light" label="Pace" options={PACES} value={draft.pace} onChange={(pace) => update({ pace })} />
      </div>
      <p className="tt-plan-pdesc" aria-live="polite">
        <TTIcon name="info" size={18} />
        {paceNote(draft.pace, draft.group, draft.count)}
      </p>
    </>
  );
}
