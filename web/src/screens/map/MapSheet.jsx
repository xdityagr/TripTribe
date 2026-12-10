import React, { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animateValue, m, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { springs } from "../../kit/motion.js";
import { nextDetent, sheetDetents, snapDetent } from "./sheet.js";

const HANDLE_LABEL = { peek: "Show more", half: "Show all", full: "Show less" };

// A bottom sheet on the map that leaves the map usable: full width, rounded on top, running to
// the bottom edge of the screen. It rests at peek, half or full height, follows a drag on its
// top strip (the handle and `grab`, the header) and springs to the rest the release points at.
// On a touch screen the content drags it too, as on iOS: until the sheet is at its top rest a
// vertical drag moves the sheet, and after that a pull down from the top of the scrolled
// content brings it back down. The handle steps through the rests for a tap or a key.
// (Not the kit's Sheet, which is modal.)
//   geometry: { screen, top, rest, clear, half }, see sheet.js sheetDetents; `clear` is also
//             the room kept under the content (the navbar floats there, or the safe area)
//   fit:      grow no taller than the content (the place card)
//   overlay:  the handle strip floats over the content instead of above it (a photo header)
//   snap / onSnap: the rest it shows (controlled). onClose: lets a drag fling it away.
//   onRest(height): the height it rests at, so the camera can aim above it
export const MapSheet = forwardRef(function MapSheet(
  { geometry, fit = false, overlay = false, snap, onSnap, onClose, onRest, grab, children, className = "", style, ...rest },
  ref,
) {
  const reduce = useReducedMotion();
  const grabRef = useRef(null);
  const inner = useRef(null);
  const body = useRef(null);
  const [size, setSize] = useState({ grab: 0, content: null });

  // The drag strip and the content, measured before paint and whenever they change.
  useLayoutEffect(() => {
    const measure = () => {
      const g = grabRef.current?.offsetHeight || 0;
      let content = null;
      if (fit && inner.current && body.current) {
        const cs = getComputedStyle(body.current);
        content = (overlay ? 0 : g) + inner.current.offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      }
      setSize((s) => (s.grab === g && s.content === content ? s : { grab: g, content }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    if (grabRef.current) ro.observe(grabRef.current);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, [fit, overlay]);

  const detents = sheetDetents({ ...geometry, grab: size.grab, content: fit ? size.content : null });
  const target = detents[snap] ?? detents.peek;
  const height = useMotionValue(target);
  const anim = useRef(null);
  const fling = useRef(0);
  const drag = useRef(null);
  const placed = useRef(false);
  // A sheet whose peek shows only its header (the card) fades its body in as it rises.
  const peekOnly = (geometry.rest || 0) < 24;
  const peekAt = useRef(detents.peek);
  peekAt.current = detents.peek;
  const bodyOpacity = useTransform(height, (h) => (peekOnly ? Math.min(1, Math.max(0, (h - peekAt.current - 8) / 48)) : 1));

  const settle = (to, velocity = 0) => {
    anim.current?.stop();
    if (reduce || !placed.current) return height.set(to);
    anim.current = animateValue({ keyframes: [height.get(), to], velocity: -velocity, ...springs.sheet, onUpdate: (v) => height.set(v) });
  };
  // Opens straight at its rest (it slides up as a whole); after that, springs between rests.
  useLayoutEffect(() => {
    if (drag.current?.moved) return;
    settle(target, fling.current);
    fling.current = 0;
    if (size.grab || overlay) placed.current = true;
  }, [target, size.grab]);
  useEffect(() => () => anim.current?.stop(), []);
  const report = useRef(onRest);
  report.current = onRest;
  useEffect(() => {
    report.current?.(target);
  }, [target]);

  // The latest rests and callbacks, for the drag handlers (the touch ones are bound once).
  const live = useRef(null);
  live.current = { detents, snap, target, onSnap, onClose };

  // A drag, from the strip or the content: follow it, then rest where the release points.
  const begin = (y, id) => {
    anim.current?.stop();
    drag.current = { y0: y, h0: height.get(), moved: false, id, track: [{ y, t: performance.now() }] };
  };
  const follow = (y) => {
    const d = drag.current;
    const { detents: dt, onClose: closable } = live.current;
    let h = d.h0 - (y - d.y0);
    if (h > dt.full) h = dt.full + (h - dt.full) * 0.2; // rubber band past the top
    if (h < dt.peek && !closable) h = dt.peek - (dt.peek - h) * 0.2; // and the bottom, unless it can close
    height.set(Math.max(0, h));
    d.track.push({ y, t: performance.now() });
    if (d.track.length > 5) d.track.shift();
  };
  const release = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.moved) return;
    const { detents: dt, snap: at, target: tg, onSnap: toSnap, onClose: close } = live.current;
    const a = d.track[0], b = d.track[d.track.length - 1];
    const v = ((b.y - a.y) / Math.max(1, b.t - a.t)) * 1000; // px/s, + is down
    const to = snapDetent(height.get(), v, dt, { closable: !!close });
    if (to === "close") return close();
    if (to === at || dt[to] === tg) settle(dt[to], v);
    else {
      fling.current = v;
      toSnap(to);
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest("button:not(.tt-map-sheet-hdl), a, input")) return; // the header's own controls
    begin(e.clientY, e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved) {
      if (Math.abs(e.clientY - d.y0) < 5) return;
      d.moved = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    follow(e.clientY);
  };

  // The content's own touch drag (passive: false, so it can keep the page from scrolling).
  useEffect(() => {
    const el = body.current;
    if (!el) return undefined;
    let t = null;
    const start = (e) => {
      if (e.touches.length !== 1 || drag.current) return (t = null);
      const p = e.touches[0];
      t = { x0: p.clientX, y0: p.clientY, decided: false };
    };
    const move = (e) => {
      if (!t) return;
      const p = e.touches[0];
      if (!t.decided) {
        const dx = p.clientX - t.x0, dy = p.clientY - t.y0;
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        t.decided = true;
        const { detents: dt } = live.current;
        const belowTop = height.get() < dt.full - 1;
        const vertical = Math.abs(dy) > Math.abs(dx);
        // the sheet takes it: below its top rest, or pulled down from the top of the content
        t.sheet = vertical && (belowTop || (dy > 0 && el.scrollTop <= 0));
        if (!t.sheet) return;
        begin(p.clientY, "touch");
        drag.current.moved = true;
      }
      if (!t.sheet) return;
      e.preventDefault();
      follow(p.clientY);
    };
    const end = () => {
      if (t?.sheet) release();
      t = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, []);

  const next = nextDetent(snap, detents);
  const step = () => onSnap(next);

  return (
    <m.section ref={ref} className={"tt-map-sheet " + className + (overlay ? " has-overlay" : "")} data-snap={snap}
      style={{ ...style, height, "--tt-sheet-clear": `${geometry.clear || 0}px` }}
      initial={reduce ? { opacity: 0 } : { y: "100%" }} animate={reduce ? { opacity: 1 } : { y: 0 }}
      exit={reduce ? { opacity: 0 } : { y: "100%" }} transition={springs.sheet} {...rest}>
      <div ref={grabRef} className="tt-map-sheet-grab" onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={release} onPointerCancel={release}>
        <button type="button" className="tt-map-sheet-hdl" aria-expanded={snap !== "peek"}
          aria-label={next === "peek" ? HANDLE_LABEL.full : snap === "peek" ? HANDLE_LABEL.peek : HANDLE_LABEL.half}
          onClick={step}>
          <span />
        </button>
        {grab}
      </div>
      <m.div ref={body} className="tt-map-sheet-body" style={{ opacity: bodyOpacity }}
        inert={peekOnly && snap === "peek" ? "" : undefined}>
        <div ref={inner} className="tt-map-sheet-in">{children}</div>
      </m.div>
    </m.section>
  );
});
