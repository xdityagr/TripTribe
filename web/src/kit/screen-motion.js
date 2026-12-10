import { push } from "./motion.js";

const behind = (w) => (parseFloat(push.behindOffset) / 100) * w;
// The same timing Motion ran: the push curve, and its default ease-in-out for the 180ms fade.
const SLIDE = { duration: push.duration * 1000, easing: `cubic-bezier(${push.ease.join(", ")})` };
const FADE = { duration: 180, easing: "ease-in-out" };

// Each screen slides by the navigation direction: CSS animations of translate and opacity, so the
// browser runs them off the main thread and they keep moving while the new screen is built. The
// leaving screen is shifted by the scroll change so it stays where the eye left it.
export function enterMotion({ dir, w }) {
  if (dir === "push") return { z: 2, frames: [{ translate: `${w}px 0px` }, { translate: "0px 0px" }], timing: SLIDE };
  if (dir === "pop") return { z: 0, frames: [{ translate: `${behind(w)}px 0px` }, { translate: "0px 0px" }], timing: SLIDE };
  if (dir === "switch") return { frames: [{ opacity: 0 }, { opacity: 1 }], timing: FADE };
  return null;
}
export function exitMotion({ dir, w, shift }) {
  const y = `${shift}px`;
  if (dir === "push") return { z: 0, frames: [{ translate: `0px ${y}` }, { translate: `${behind(w)}px ${y}` }], timing: SLIDE };
  if (dir === "pop") return { z: 2, frames: [{ translate: `0px ${y}` }, { translate: `${w}px ${y}` }], timing: SLIDE };
  if (dir === "switch") return { frames: [{ opacity: 1, translate: `0px ${y}` }, { opacity: 0, translate: `0px ${y}` }], timing: FADE };
  return null; // no transition: gone at once
}
