import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { photoSrc } from "./photo-url.js";
import { safeUrl } from "./place-info.js";

// A place's photos, full screen: swipe sideways (or use the arrows and keys), each with who
// took it, linked as Google asks. Escape or the close button goes back to the place.
export function PhotoViewer({ open, ...props }) {
  return createPortal(<AnimatePresence>{open && <Viewer key="viewer" {...props} />}</AnimatePresence>, document.body);
}

function Viewer({ photos, start = 0, name, onClose }) {
  const reduce = useReducedMotion();
  const strip = useRef(null);
  const closeBtn = useRef(null);
  const [at, setAt] = useState(start);
  const n = photos.length;

  // Opens on the photo that was tapped, and gives focus back to what opened it.
  useLayoutEffect(() => {
    const el = strip.current;
    if (el) el.scrollLeft = start * el.clientWidth;
  }, []);
  useEffect(() => {
    const opener = document.activeElement;
    closeBtn.current?.focus({ preventScroll: true });
    return () => opener?.isConnected && opener.focus({ preventScroll: true });
  }, []);

  const go = (i) => {
    const el = strip.current;
    const to = Math.max(0, Math.min(n - 1, i));
    el?.scrollTo({ left: to * el.clientWidth, behavior: reduce ? "auto" : "smooth" });
  };
  const onScroll = () => {
    const el = strip.current;
    if (el) setAt(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(at + 1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(at - 1);
    } else if (e.key === "Tab") {
      // keep focus inside: the close button, the arrows and the credit link
      const items = [...e.currentTarget.querySelectorAll("button:not([disabled]), a[href]")];
      const i = items.indexOf(document.activeElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
      e.preventDefault();
      items[next]?.focus();
    }
  };
  const ph = photos[Math.min(at, n - 1)];

  return (
    <m.div className="tt-viewer" role="dialog" aria-modal="true" aria-label={`Photos of ${name}`} onKeyDown={onKey}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0.01 : 0.24 }}>
      <div ref={strip} className="tt-viewer-strip" onScroll={onScroll}>
        {photos.map((p, i) => (
          <figure key={p.url} className="tt-viewer-slide">
            <img src={photoSrc(p, 1200)} alt={`${name}, photo ${i + 1} of ${n}`} loading={Math.abs(i - start) < 2 ? "eager" : "lazy"}
              decoding="async" draggable={false} />
          </figure>
        ))}
      </div>
      <div className="tt-viewer-top">
        <Pressable ref={closeBtn} className="tt-glass-btn is-dark" aria-label="Close photos" onClick={onClose}>
          <TTIcon name="x" size={19} />
        </Pressable>
        <span className="tt-viewer-n tt-num" aria-live="polite">{Math.min(at, n - 1) + 1} / {n}</span>
        <span className="tt-viewer-gap" />
      </div>
      {n > 1 && (
        <>
          <Pressable className="tt-glass-btn is-dark tt-viewer-prev" aria-label="Previous photo" disabled={at <= 0} onClick={() => go(at - 1)}>
            <TTIcon name="chevl" size={20} />
          </Pressable>
          <Pressable className="tt-glass-btn is-dark tt-viewer-next" aria-label="Next photo" disabled={at >= n - 1} onClick={() => go(at + 1)}>
            <TTIcon name="chev" size={20} />
          </Pressable>
        </>
      )}
      {ph?.author?.name && (
        <p className="tt-viewer-credit">
          {safeUrl(ph.author.uri) ? (
            <a href={safeUrl(ph.author.uri)} target="_blank" rel="noopener noreferrer">Photo · {ph.author.name}</a>
          ) : `Photo · ${ph.author.name}`}
        </p>
      )}
    </m.div>
  );
}
