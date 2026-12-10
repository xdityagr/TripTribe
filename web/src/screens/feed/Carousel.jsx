import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { burstSparks, frameRatio, isDoubleTap, slideAt, slideLabel, slideLeft } from "./carousel.js";

const SPARKS = burstSparks(8, 74);

// The heart that blooms where you double-tap a photo, with a ring of sparks.
function Burst({ onDone }) {
  const reduce = useReducedMotion();
  if (reduce)
    return (
      <m.span className="tt-feed-burst" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }}
        transition={{ duration: 0.6 }} onAnimationComplete={onDone}>
        <TTIcon name="heartf" size={92} className="tt-feed-burst-heart" />
      </m.span>
    );
  return (
    <span className="tt-feed-burst" aria-hidden="true">
      {SPARKS.map((s, i) => (
        <m.i key={i} className={i % 2 ? "is-white" : ""} style={{ width: s.size, height: s.size }}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
          animate={{ x: s.x, y: s.y, scale: [0, 1, 0.2], opacity: [1, 1, 0] }}
          transition={{ duration: 0.62, delay: 0.06, ease: [0.16, 0.84, 0.32, 1] }} />
      ))}
      <m.span className="tt-feed-burst-wrap"
        initial={{ scale: 0, opacity: 0, y: 0 }}
        animate={{ scale: [0, 1.22, 0.94, 1, 1.04], opacity: [0, 1, 1, 1, 0], y: [0, 0, 0, 0, -28] }}
        transition={{ duration: 0.95, times: [0, 0.26, 0.42, 0.72, 1], ease: "easeOut" }}
        onAnimationComplete={onDone}>
        <TTIcon name="heartf" size={92} className="tt-feed-burst-heart" />
      </m.span>
    </span>
  );
}

// Swipeable photos with dots. Native scroll-snap does the swiping (momentum and rubber band
// for free); a double tap anywhere on the photo likes it.
//   full: the 1600px copies (post page) rather than the 640px thumbs (feed).
export function Carousel({ photos, alt = "", eager = false, full = false, onDoubleTap, className = "", children }) {
  const track = useRef(null);
  const lastTap = useRef(null);
  const frame = useRef(0);
  const [index, setIndex] = useState(0);
  const [bursts, setBursts] = useState([]);
  const n = photos.length;
  const ratio = frameRatio(photos);

  const onScroll = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = track.current;
      if (el) setIndex(slideAt(el.scrollLeft, el.clientWidth, n));
    });
  }, [n]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const show = (i) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: slideLeft(i, el.clientWidth, n), behavior: reduce ? "auto" : "smooth" });
  };

  const onPointerUp = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(lastTap.current, tap)) {
      lastTap.current = null;
      if (!onDoubleTap) return;
      setBursts((b) => [...b, Date.now() + Math.random()]);
      onDoubleTap();
    } else lastTap.current = tap;
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") (e.preventDefault(), show(index + 1));
    else if (e.key === "ArrowLeft") (e.preventDefault(), show(index - 1));
  };

  return (
    <div className={"tt-feed-frame " + className} style={{ aspectRatio: String(ratio) }}>
      <div ref={track} className="tt-feed-track" onScroll={onScroll} onPointerUp={onPointerUp} onKeyDown={onKeyDown}
        tabIndex={n > 1 ? 0 : -1} role={n > 1 ? "group" : undefined} aria-roledescription={n > 1 ? "carousel" : undefined}
        aria-label={n > 1 ? `${n} photos. Use the arrow keys to move between them.` : undefined}>
        {photos.map((p, i) => (
          <div key={(p.id || p.url) + i} className="tt-feed-slide" aria-label={n > 1 ? slideLabel(i, n) : undefined}
            role={n > 1 ? "group" : undefined} aria-roledescription={n > 1 ? "slide" : undefined}>
            <img src={full ? p.url : p.thumb} alt={i === 0 ? alt : `${alt}, photo ${i + 1}`.trim()} draggable={false}
              loading={eager && i === 0 ? "eager" : "lazy"} decoding="async" width={p.w || undefined} height={p.h || undefined}
              style={p.position ? { objectPosition: p.position } : undefined} />
          </div>
        ))}
      </div>
      {children}
      {n > 1 && (
        <>
          <span className="tt-feed-dots" aria-hidden="true">
            {photos.map((_, i) => (
              <m.i key={i} initial={false} animate={{ width: i === index ? 16 : 6, opacity: i === index ? 1 : 0.55 }}
                transition={{ type: "spring", stiffness: 520, damping: 38 }} />
            ))}
          </span>
          <span className="tt-feed-count tt-num" aria-live="polite">
            {index + 1}/{n}
          </span>
          {index > 0 && (
            <button type="button" className="tt-feed-step is-prev" aria-label="Previous photo" onClick={() => show(index - 1)}>
              <TTIcon name="chevl" size={18} />
            </button>
          )}
          {index < n - 1 && (
            <button type="button" className="tt-feed-step is-next" aria-label="Next photo" onClick={() => show(index + 1)}>
              <TTIcon name="chev" size={18} />
            </button>
          )}
        </>
      )}
      <AnimatePresence>
        {bursts.map((id) => (
          <Burst key={id} onDone={() => setBursts((b) => b.filter((x) => x !== id))} />
        ))}
      </AnimatePresence>
    </div>
  );
}

// The same double tap on any photo that isn't a carousel (a trip's cover, a gem's place photo).
export function useDoubleTap(onDoubleTap) {
  const last = useRef(null);
  const [bursts, setBursts] = useState([]);
  const onPointerUp = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.target.closest?.("button, a")) return;
    const tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
    if (isDoubleTap(last.current, tap)) {
      last.current = null;
      if (!onDoubleTap) return;
      setBursts((b) => [...b, Date.now() + Math.random()]);
      onDoubleTap();
    } else last.current = tap;
  };
  const layer = (
    <AnimatePresence>
      {bursts.map((id) => (
        <Burst key={id} onDone={() => setBursts((b) => b.filter((x) => x !== id))} />
      ))}
    </AnimatePresence>
  );
  return { onPointerUp, layer };
}
