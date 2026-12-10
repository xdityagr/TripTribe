import React, { useLayoutEffect, useRef, useState } from "react";

// The splash is the boot splash from index.html, which paints before any code runs.
// Its markup is read here before React replaces it, so both are the same pixels, and its
// reveal carries on from the frame it had reached (the CSS adds --tt-splash-t to every delay).
const boot = typeof document !== "undefined" ? document.getElementById("tt-boot") : null;
const ART = boot?.querySelector(".tt-splash-art")?.innerHTML || "";
const startedAt = (() => {
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  try {
    const t = boot?.getAnimations?.({ subtree: true })?.[0]?.currentTime;
    return typeof t === "number" ? now - t : now;
  } catch {
    return now;
  }
})();
const elapsed = () => Math.max(0, performance.now() - startedAt);
const REVEAL = 1050; // the reveal has settled by then
const MAX_HOLD = 2500;

const offline = (msg) => (typeof navigator !== "undefined" && navigator.onLine === false) || /fetch|network|load failed/i.test(msg);

export default function Splash({ failed, onRetry }) {
  const ref = useRef(null);
  const [offset] = useState(() => -Math.round(elapsed()) + "ms");
  useLayoutEffect(() => {
    const node = ref.current;
    return () => node && handOver(node);
  }, []);

  return (
    <div ref={ref} className="tt-splash" role="status" aria-label="Opening TripTribe" style={{ "--tt-splash-t": offset }}>
      {ART ? (
        <div className="tt-splash-art" dangerouslySetInnerHTML={{ __html: ART }} />
      ) : (
        <div className="tt-splash-art">
          <span className="tt-splash-word">TripTribe</span>
        </div>
      )}
      {failed ? (
        <div className="tt-splash-fail" role="alert">
          <b>We couldn't open TripTribe</b>
          <span>{offline(failed) ? "You seem to be offline. Check your connection, then try again." : failed}</span>
          <button type="button" className="tt-splash-retry" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        <i className="tt-splash-wait" aria-hidden="true" />
      )}
    </div>
  );
}

// When the data arrives the splash leaves React, but a copy stays on top until the first
// screen has painted (nothing inside .tt-main is aria-busy) and the reveal has settled.
// Then it fades away as the mark eases forward, like an app opening.
function handOver(node) {
  if (node.querySelector(".tt-splash-fail")) return;
  const ghost = node.cloneNode(true);
  ghost.removeAttribute("role");
  ghost.setAttribute("aria-hidden", "true");
  ghost.classList.add("is-ghost");
  ghost.style.setProperty("--tt-splash-t", -Math.round(elapsed()) + "ms");
  document.body.appendChild(ghost);
  const begun = performance.now();
  const check = () => {
    const ready = document.querySelector(".tt-main") && !document.querySelector(".tt-main [aria-busy='true']");
    if ((ready && elapsed() >= REVEAL) || performance.now() - begun > MAX_HOLD) {
      ghost.classList.add("is-gone");
      setTimeout(() => ghost.remove(), 650);
    } else requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
