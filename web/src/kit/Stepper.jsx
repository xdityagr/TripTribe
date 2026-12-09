import React, { useRef } from "react";
import { AnimatePresence, m } from "motion/react";
import { IconButton } from "./Button";

export function Stepper({ value, min = 1, max = 15, onChange, label }) {
  const last = useRef(value);
  const dir = value >= last.current ? 1 : -1;
  last.current = value;
  return (
    <div className="tt-stepper" role="group" aria-label={label}>
      <IconButton icon="minus" label="Fewer" variant="soft" size={18} disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))} />
      <span className="tt-stepper-val tt-num" aria-live="polite">
        <AnimatePresence mode="popLayout" initial={false}>
          <m.b key={value} initial={{ y: 12 * dir, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12 * dir, opacity: 0 }} transition={{ duration: 0.18 }}>
            {value}
          </m.b>
        </AnimatePresence>
      </span>
      <IconButton icon="plus" label="More" variant="soft" size={18} disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))} />
    </div>
  );
}
