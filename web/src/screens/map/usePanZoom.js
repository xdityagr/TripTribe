import { useCallback, useEffect, useRef, useState } from "react";
import { animateValue } from "motion/react";
import { IDENTITY, pinch, zoomAbout } from "./project.js";

const SLOP = 6; // px a finger may wander before a tap becomes a pan
const EASE = [0.32, 0.72, 0, 1];
const lerp = (a, b, t) => a + (b - a) * t;

// Pan with one pointer, pinch with two, wheel or double-tap to zoom, arrow keys and +/-.
// The view is { k, x, y } (screen = world · k + (x, y)). `limit` clamps every view set.
export function usePanZoom(stageRef, limit, reduce) {
  const [view, setRaw] = useState(IDENTITY);
  const viewRef = useRef(view);
  const limitRef = useRef(limit);
  limitRef.current = limit;
  const set = useCallback((v) => {
    const next = limitRef.current ? limitRef.current(v) : v;
    viewRef.current = next;
    setRaw(next);
  }, []);

  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const dragged = useRef(false);
  const anim = useRef(null);
  const fling = useRef(0);
  const track = useRef([]);

  const stop = () => {
    anim.current?.stop();
    anim.current = null;
    cancelAnimationFrame(fling.current);
  };

  const animateTo = useCallback((target) => {
    stop();
    const from = viewRef.current;
    if (reduce) return set(target);
    anim.current = animateValue({
      keyframes: [0, 1],
      duration: 0.45,
      ease: EASE,
      onUpdate: (t) => set({ k: lerp(from.k, target.k, t), x: lerp(from.x, target.x, t), y: lerp(from.y, target.y, t) }),
    });
  }, [reduce, set]);

  const local = (e) => {
    const r = stageRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const begin = () => {
    const pts = [...pointers.current.values()];
    if (pts.length === 1) gesture.current = { kind: "pan", start: pts[0], v0: viewRef.current };
    else if (pts.length >= 2) gesture.current = { kind: "pinch", p0: pinch(pts[0], pts[1]), v0: viewRef.current };
    else gesture.current = null;
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    stop();
    pointers.current.set(e.pointerId, local(e));
    dragged.current = false;
    track.current = [];
    begin();
  };
  const onPointerMove = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pan") {
      const dx = p.x - g.start.x, dy = p.y - g.start.y;
      if (!dragged.current && Math.hypot(dx, dy) < SLOP) return;
      if (!dragged.current) {
        dragged.current = true;
        stageRef.current?.setPointerCapture?.(e.pointerId);
      }
      set({ k: g.v0.k, x: g.v0.x + dx, y: g.v0.y + dy });
      track.current.push({ x: p.x, y: p.y, t: performance.now() });
      if (track.current.length > 5) track.current.shift();
    } else {
      const pts = [...pointers.current.values()];
      const now = pinch(pts[0], pts[1]);
      dragged.current = true;
      const z = zoomAbout(g.v0, now.d / Math.max(1, g.p0.d), g.p0.x, g.p0.y);
      set({ k: z.k, x: z.x + (now.x - g.p0.x), y: z.y + (now.y - g.p0.y) });
    }
  };
  const onPointerUp = (e) => {
    if (!pointers.current.has(e.pointerId)) return;
    const wasPan = gesture.current?.kind === "pan";
    pointers.current.delete(e.pointerId);
    begin();
    // A flick keeps the map gliding for a moment, iOS-style.
    if (wasPan && dragged.current && !pointers.current.size && !reduce) {
      const t = track.current;
      if (t.length >= 2) {
        const a = t[0], b = t[t.length - 1], dt = Math.max(1, b.t - a.t);
        let vx = ((b.x - a.x) / dt) * 16, vy = ((b.y - a.y) / dt) * 16;
        if (performance.now() - b.t < 80 && Math.hypot(vx, vy) > 2) {
          const glide = () => {
            vx *= 0.92;
            vy *= 0.92;
            const v = viewRef.current;
            set({ k: v.k, x: v.x + vx, y: v.y + vy });
            if (Math.hypot(vx, vy) > 0.4) fling.current = requestAnimationFrame(glide);
          };
          fling.current = requestAnimationFrame(glide);
        }
      }
    }
  };

  const zoomBy = useCallback((factor, cx, cy) => {
    const r = stageRef.current?.getBoundingClientRect();
    const x = cx ?? (r ? r.width / 2 : 0), y = cy ?? (r ? r.height / 2 : 0);
    animateTo(zoomAbout(viewRef.current, factor, x, y));
  }, [animateTo]);

  const onDoubleClick = (e) => {
    const p = local(e);
    zoomBy(e.shiftKey ? 1 / 1.8 : 1.8, p.x, p.y);
  };
  const onKeyDown = (e) => {
    const v = viewRef.current;
    const pan = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (pan) {
      e.preventDefault();
      animateTo({ k: v.k, x: v.x + pan[0], y: v.y + pan[1] });
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(1.5);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomBy(1 / 1.5);
    }
  };

  // Wheel and trackpad pinch. Not passive, so the page doesn't scroll or zoom instead.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      stop();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
      set(zoomAbout(viewRef.current, f, e.clientX - r.left, e.clientY - r.top));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [set]);

  useEffect(() => stop, []);

  return {
    view,
    viewRef,
    setView: set,
    animateTo,
    zoomBy,
    wasDrag: () => dragged.current,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onDoubleClick, onKeyDown },
  };
}
