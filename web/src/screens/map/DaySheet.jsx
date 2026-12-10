import React, { useEffect, useRef } from "react";
import { animateValue, m, useMotionValue, useReducedMotion } from "motion/react";
import { springs } from "../../kit/motion.js";
import { snapSheet } from "./trip.js";

// A non-modal glass sheet that floats above the navbar and rests at a peek or at half height.
// Drag the top strip (or tap the handle) to move it; the map stays usable behind it. Not the
// kit's Sheet, which is modal. `above` rides on its top edge (the map controls).
export function DaySheet({ snap, onSnap, peek, half, grab, above, children, label }) {
  const reduce = useReducedMotion();
  const height = useMotionValue(snap === "half" ? half : peek);
  const anim = useRef(null);
  const drag = useRef(null);

  const settle = (target, velocity = 0) => {
    anim.current?.stop();
    if (reduce) return height.set(target);
    anim.current = animateValue({
      keyframes: [height.get(), target],
      velocity: -velocity,
      ...springs.sheet,
      onUpdate: (v) => height.set(v),
    });
  };
  useEffect(() => settle(snap === "half" ? half : peek), [snap, peek, half]);
  useEffect(() => () => anim.current?.stop(), []);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button:not(.tt-map-sheet-hdl), a")) return; // the header's own buttons
    anim.current?.stop();
    drag.current = { y0: e.clientY, h0: height.get(), moved: false, id: e.pointerId, track: [{ y: e.clientY, t: performance.now() }] };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y0;
    if (!d.moved) {
      if (Math.abs(dy) < 5) return;
      d.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    let h = d.h0 - dy;
    if (h > half) h = half + (h - half) * 0.2; // rubber band past the ends
    if (h < peek) h = peek - (peek - h) * 0.2;
    height.set(h);
    d.track.push({ y: e.clientY, t: performance.now() });
    if (d.track.length > 5) d.track.shift();
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return;
    const a = d.track[0], b = d.track[d.track.length - 1];
    const v = ((b.y - a.y) / Math.max(1, b.t - a.t)) * 1000; // px/s, + is down
    const next = snapSheet(half - height.get(), v, half - peek);
    if (next === snap) settle(next === "half" ? half : peek, v);
    onSnap(next);
  };

  return (
    <m.section className="tt-map-float tt-map-sheet" aria-label={label}
      initial={reduce ? { opacity: 0 } : { y: "115%" }} animate={reduce ? { opacity: 1 } : { y: 0 }}
      exit={reduce ? { opacity: 0 } : { y: "115%" }} transition={springs.sheet}>
      <div className="tt-map-above">{above}</div>
      <m.div className="tt-map-sheet-panel" style={{ height }}>
        <div className="tt-map-sheet-grab" onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <button type="button" className="tt-map-sheet-hdl" aria-expanded={snap === "half"}
            aria-label={snap === "half" ? "Show less" : "Show the whole list"}
            onClick={() => onSnap(snap === "half" ? "peek" : "half")}>
            <span />
          </button>
          {grab}
        </div>
        <div className="tt-map-sheet-body">{children}</div>
      </m.div>
    </m.section>
  );
}
