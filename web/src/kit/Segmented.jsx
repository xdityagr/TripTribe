import React, { useId, useRef } from "react";
import { m } from "motion/react";
import { springs } from "./motion.js";

// A row of options with one selected. The selected option sits under a lens
// that slides between options. Radio-group semantics: arrow keys move and select.
export function Segmented({ options, value, onChange, variant = "glass", layoutId, label }) {
  const autoId = useId();
  const lensId = layoutId || "tt-seg-" + autoId;
  const refs = useRef([]);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const move = (delta) => {
    const next = (index + delta + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };
  const onKeyDown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    }
  };
  return (
    <div role="radiogroup" aria-label={label} className={`tt-seg tt-seg-${variant}`} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const on = i === index;
        return (
          <button
            key={o.value}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={"tt-seg-opt" + (on ? " is-on" : "")}
            onClick={() => onChange(o.value)}
          >
            {on && <m.span layoutId={lensId} className="tt-seg-lens" transition={springs.lens} />}
            <span className="tt-seg-label">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
