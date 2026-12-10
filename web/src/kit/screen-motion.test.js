import { test } from "node:test";
import assert from "node:assert/strict";
import { enterMotion, exitMotion } from "./screen-motion.js";

const SLIDE = { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };

test("a pushed screen slides in from the right edge, over the one it covers", () => {
  assert.deepEqual(enterMotion({ dir: "push", w: 475 }), {
    z: 2, frames: [{ translate: "475px 0px" }, { translate: "0px 0px" }], timing: SLIDE,
  });
  assert.deepEqual(exitMotion({ dir: "push", w: 475, shift: -900 }), {
    z: 0, frames: [{ translate: "0px -900px" }, { translate: "-142.5px -900px" }], timing: SLIDE,
  });
});

test("going back reverses it: the covered screen comes back from 30% behind", () => {
  assert.deepEqual(enterMotion({ dir: "pop", w: 475 }), {
    z: 0, frames: [{ translate: "-142.5px 0px" }, { translate: "0px 0px" }], timing: SLIDE,
  });
  assert.deepEqual(exitMotion({ dir: "pop", w: 475, shift: 300 }), {
    z: 2, frames: [{ translate: "0px 300px" }, { translate: "475px 300px" }], timing: SLIDE,
  });
});

test("switching tabs cross-fades in 180ms", () => {
  const fade = { duration: 180, easing: "ease-in-out" };
  assert.deepEqual(enterMotion({ dir: "switch", w: 475 }), { frames: [{ opacity: 0 }, { opacity: 1 }], timing: fade });
  assert.deepEqual(exitMotion({ dir: "switch", w: 475, shift: 12 }), {
    frames: [{ opacity: 1, translate: "0px 12px" }, { opacity: 0, translate: "0px 12px" }], timing: fade,
  });
});

test("with no transition nothing animates", () => {
  assert.equal(enterMotion({ dir: "none", w: 475 }), null);
  assert.equal(exitMotion({ dir: "none", w: 475, shift: 0 }), null);
});
