import React, { useEffect, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { cityPhoto } from "../../app/photos.js";
import { TTIcon } from "../../kit/icons";
import { SLIDES, SLIDE_MS, nextSlide } from "./logic.js";

const photoOf = (k) => cityPhoto(SLIDES[k].city);
const decode = (src) => {
  if (typeof Image === "undefined") return Promise.resolve();
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return (img.decode ? img.decode() : new Promise((ok, no) => ((img.onload = ok), (img.onerror = no)))).catch(() => {});
};
// The first photo starts downloading as soon as this chunk arrives.
const firstReady = typeof window !== "undefined" ? decode(photoOf(0).src) : Promise.resolve();

const useHidden = () => {
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return hidden;
};

// The slideshow: which photo is up, the one fading out under it, and whether the first has loaded.
export function useSlides(paused) {
  const hidden = useHidden();
  const [show, setShow] = useState({ n: 0, k: 0, prev: null });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    const done = () => live && setReady(true);
    firstReady.then(done);
    const t = setTimeout(done, 1800); // never hold the screen for a slow photo
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, []);
  useEffect(() => {
    if (!ready || paused || hidden) return;
    const k = nextSlide(show.k);
    const loaded = decode(photoOf(k).src);
    let live = true;
    const t = setTimeout(() => loaded.then(() => live && setShow((s) => ({ n: s.n + 1, k, prev: { n: s.n, k: s.k } }))), SLIDE_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [show.n, ready, paused, hidden]);
  return { ...show, ready };
}

// Full-bleed photos, crossfading with a slow drift. The outgoing photo keeps drifting
// (same element, same animation) while the new one fades in over it.
export function Photos({ show }) {
  const layers = [show.prev, { n: show.n, k: show.k }].filter(Boolean);
  return (
    <div className="tt-welcome-photos" aria-hidden="true">
      {layers.map(({ n, k }) => (
        <img
          key={n}
          className={`tt-welcome-photo is-${n % 2 ? "b" : "a"}${n === 0 ? " is-first" : ""}`}
          src={photoOf(k).src}
          style={{ objectPosition: `${SLIDES[k].x} 50%` }}
          alt=""
          decoding="async"
        />
      ))}
      <b className="tt-welcome-scrim" />
    </div>
  );
}

// Page dots for the slideshow: the current one stretches into a short bar.
export function Dots({ k }) {
  return (
    <span className="tt-welcome-dots" aria-hidden="true">
      {SLIDES.map((s, i) => (
        <i key={s.city} className={i === k ? "is-on" : ""} />
      ))}
    </span>
  );
}

// "Udaipur · City Palace" on a glass strip, changing with the photo.
export function Caption({ k }) {
  const p = photoOf(k);
  return (
    <div className="tt-welcome-caption-row">
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={k} className="tt-welcome-caption" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}>
          <TTIcon name="pin" size={15} />
          <b>{SLIDES[k].city}</b>
          <span>{p.caption}</span>
        </m.span>
      </AnimatePresence>
    </div>
  );
}

// The licence asks for a credit: the photographer and licence of the photo on screen.
export function Credit({ k }) {
  const c = photoOf(k).credit;
  if (!c) return null;
  return (
    <p className="tt-welcome-credit">
      Photo · {c.author} · {c.licence}
    </p>
  );
}
