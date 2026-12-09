import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, animateValue, m, motionValue, useIsPresent, useReducedMotion } from "motion/react";
import { navDirection } from "./routes.js";
import { push, shouldSwipeBack, springs } from "./motion.js";

const STACK_KEY = "tt.navstack";
const SCROLL_KEY = "tt.scroll";
const EDGE = 24;

const read = (key, fallback) => {
  try {
    return JSON.parse(sessionStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const installed = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;

const ease = { duration: push.duration, ease: push.ease };
const behind = (w) => (parseFloat(push.behindOffset) / 100) * w;

// Each screen slides by the navigation direction. The leaving screen is shifted by the
// scroll change so it stays where the eye left it while the page scrolls.
const variants = {
  enter: ({ dir, w }) =>
    dir === "push" ? { x: w, zIndex: 2 } : dir === "pop" ? { x: behind(w), zIndex: 0 } : dir === "switch" ? { opacity: 0 } : {},
  center: ({ dir }) => ({ x: 0, y: 0, opacity: 1, transition: dir === "switch" ? { duration: 0.18 } : ease }),
  exit: ({ dir, w, shift }) =>
    dir === "push"
      ? { x: behind(w), y: shift, zIndex: 0, transition: { ...ease, y: { duration: 0 } } }
      : dir === "pop"
        ? { x: w, y: shift, zIndex: 2, transition: { ...ease, y: { duration: 0 } } }
        : dir === "switch"
          ? { opacity: 0, y: shift, transition: { duration: 0.18, y: { duration: 0 } } }
          : { opacity: 0, y: shift, transition: { duration: 0 } },
};

// Wraps the routed content: push/pop/switch transitions, a saved navigation stack,
// per-route scroll memory, and an iOS edge swipe back when the app is installed.
export function Screen({ route, children }) {
  const reduce = useReducedMotion();
  const stage = useRef(null);
  const xs = useRef(new Map());
  const [nav, setNav] = useState(() => {
    const { stack } = navDirection(read(STACK_KEY, []), route);
    return { route, dir: "none", stack, shift: 0, from: null, fromScroll: 0 };
  });

  if (nav.route !== route) {
    const next = navDirection(nav.stack, route);
    const fromScroll = window.scrollY;
    const toScroll = next.dir === "pop" ? read(SCROLL_KEY, {})[route] || 0 : 0;
    let dir = next.dir;
    if (reduce && (dir === "push" || dir === "pop")) dir = "switch";
    setNav({ route, dir, stack: next.stack, shift: toScroll - fromScroll, from: nav.route, fromScroll, toScroll });
  }

  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  }, []);

  useLayoutEffect(() => {
    write(STACK_KEY, nav.stack);
    if (nav.from === null) return;
    const scrolls = read(SCROLL_KEY, {});
    scrolls[nav.from] = nav.fromScroll;
    write(SCROLL_KEY, scrolls);
    window.scrollTo({ top: nav.toScroll || 0, behavior: "instant" });
  }, [nav.route]);

  if (!xs.current.has(route)) xs.current.set(route, motionValue(0));
  for (const key of xs.current.keys()) if (key !== route && key !== nav.from) xs.current.delete(key);
  const x = xs.current.get(route);

  const w = stage.current?.offsetWidth || window.innerWidth;
  const custom = { dir: nav.dir, w, shift: nav.shift };
  const canSwipe = nav.stack.length > 1 && installed();

  return (
    <div className="tt-stage" ref={stage}>
      <AnimatePresence mode="popLayout" initial={false} custom={custom}>
        <Pane key={route} custom={custom} x={x}>
          {children}
        </Pane>
      </AnimatePresence>
      {canSwipe && <EdgeSwipe x={x} />}
    </div>
  );
}

// One routed screen. While it leaves it is inert, so it cannot be clicked or focused.
const Pane = React.forwardRef(function Pane({ custom, x, children }, ref) {
  const present = useIsPresent();
  return (
    <m.div
      ref={ref}
      className="tt-screen"
      custom={custom}
      variants={variants}
      initial="enter"
      animate="center"
      exit="exit"
      style={{ x }}
      inert={present ? undefined : ""}
    >
      {children}
    </m.div>
  );
});

// A thin strip on the left edge. Dragging it moves the current screen; let go far or
// fast enough and it goes back, otherwise the screen springs home.
function EdgeSwipe({ x }) {
  const start = useRef(null);
  const onDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = e.clientX;
  };
  const onMove = (e) => {
    if (start.current === null) return;
    x.set(Math.max(0, e.clientX - start.current));
  };
  const onUp = (e) => {
    if (start.current === null) return;
    start.current = null;
    if (shouldSwipeBack(x.get(), x.getVelocity(), window.innerWidth)) history.back();
    // animateValue, not animate(): the full animate() pulls in Motion's sequence engine.
    else animateValue({ keyframes: [x.get(), 0], velocity: x.getVelocity(), ...springs.press, onUpdate: (v) => x.set(v) });
  };
  return (
    <div
      className="tt-edge-swipe"
      aria-hidden="true"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    />
  );
}
