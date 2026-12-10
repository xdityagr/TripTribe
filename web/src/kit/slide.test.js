import { test } from "node:test";
import assert from "node:assert/strict";
import { springCurve, springEasing, slideFrom } from "./slide.js";
import { springs } from "./motion.js";

// The spring that Motion runs, solved: x(t) for a unit step, mass 1, starting at rest.
function solved({ stiffness, damping, mass = 1 }, s) {
  const w = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  const wd = w * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * w * s) * (Math.cos(wd * s) + ((zeta * w) / wd) * Math.sin(wd * s));
}

test("the lens spring, sampled, is Motion's spring", () => {
  const { duration, points } = springCurve(springs.lens);
  assert.ok(duration > 380 && duration < 600, `duration ${duration}`);
  assert.equal(points[0], 0);
  assert.equal(points.at(-1), 1);
  points.forEach((v, i) => {
    const s = (i / (points.length - 1)) * (duration / 1000);
    assert.ok(Math.abs(v - solved(springs.lens, s)) < 0.002, `point ${i}: ${v} vs ${solved(springs.lens, s)}`);
  });
  const top = Math.max(...points);
  assert.ok(top > 1.008 && top < 1.015, `overshoot ${top}`); // about 1%, as the lens does today
});

test("the curve ends once the spring has settled", () => {
  const { duration } = springCurve(springs.lens);
  const s = duration / 1000;
  assert.ok(Math.abs(solved(springs.lens, s) - 1) < 0.001);
  const { stiffness, damping } = springs.lens;
  const w = Math.sqrt(stiffness), zeta = damping / (2 * w), wd = w * Math.sqrt(1 - zeta * zeta);
  const envelope = (t) => Math.exp(-zeta * w * t) * Math.sqrt(1 + ((zeta * w) / wd) ** 2);
  assert.ok(envelope(s * 0.9) >= 0.001); // and not long after
});

test("the easing is a CSS linear() the compositor can run", () => {
  const { duration, easing } = springEasing(springs.lens);
  assert.equal(duration, springCurve(springs.lens).duration);
  assert.match(easing, /^linear\(0, [0-9., ]+, 1\)$/);
  assert.ok(easing.split(",").length >= 40);
  assert.ok(easing.length < 600);
});

test("the press spring, sampled, is Motion's spring too", () => {
  const { duration, points } = springCurve(springs.press);
  points.forEach((v, i) => {
    const s = (i / (points.length - 1)) * (duration / 1000);
    assert.ok(Math.abs(v - solved(springs.press, s)) < 0.002, `point ${i}`);
  });
});

test("a box slides from where it was: centre offset and width ratio", () => {
  // Home's lens (26..135.8) to Trips' (105.1..205.5): measured from the current navbar.
  assert.deepEqual(slideFrom({ left: 26, width: 109.8 }, { left: 105.1, width: 100.4 }), {
    translate: "-74.40px 0px",
    scale: "1.093625 1",
  });
});

test("a box that did not move does not slide", () => {
  assert.equal(slideFrom({ left: 230.7, width: 54 }, { left: 230.7, width: 54 }), null);
  assert.equal(slideFrom({ left: 230.72, width: 54.01 }, { left: 230.7, width: 54 }), null); // under a tenth of a pixel
});

import { springAt, lensFrames, NAV_SLIDE } from "./slide.js";

// What a lens inside its tab shows at time t: the tab's slide (translate + scale about its centre),
// then the lens's own keyframe on top, about the same centre.
function shown(frame, tab, t) {
  const eT = springAt(NAV_SLIDE.tabs)(t);
  const kT = tab.from.width / tab.to.width + (1 - tab.from.width / tab.to.width) * eT;
  const cT = tab.to.left + tab.to.width / 2;
  const dxT = (tab.from.left + tab.from.width / 2 - cT) * (1 - eT);
  const ux = parseFloat(frame.translate);
  const kl = parseFloat(frame.scale);
  return { centre: cT + dxT + kT * ux, width: tab.to.width * kT * kl };
}

test("the spring at a time: 0 at the start, 1 once settled", () => {
  const at = springAt(NAV_SLIDE.lensMove);
  assert.equal(at(0), 0);
  assert.equal(at(5), 1);
  assert.ok(at(0.1) > 0.3 && at(0.1) < 0.8);
});

test("the lens moves on its own springs while its tab slides under it", () => {
  // Home -> Trips: the lens leaves Home's box; Trips grows from an icon to icon + label.
  const lens = { from: { left: 26, width: 109.8 } };
  const tab = { from: { left: 158.6, width: 54 }, to: { left: 105.1, width: 100.4 } };
  const { duration, keyframes } = lensFrames(lens.from, tab);
  assert.ok(duration >= 400 && duration <= 700, `duration ${duration}`);
  assert.ok(keyframes.length >= 30);
  assert.equal(keyframes[0].offset, 0);
  assert.equal(keyframes.at(-1).offset, 1);
  for (const f of keyframes) {
    const t = (f.offset * duration) / 1000;
    const want = {
      centre: 80.9 + (155.3 - 80.9) * springAt(NAV_SLIDE.lensMove)(t),
      width: 109.8 + (100.4 - 109.8) * springAt(NAV_SLIDE.lensSize)(t),
    };
    const got = shown(f, tab, t);
    assert.ok(Math.abs(got.centre - want.centre) < 0.05, `centre at ${t}: ${got.centre} vs ${want.centre}`);
    assert.ok(Math.abs(got.width - want.width) < 0.05, `width at ${t}: ${got.width} vs ${want.width}`);
  }
  assert.deepEqual(keyframes.at(-1), { offset: 1, translate: "0px 0px", scale: "1 1", easing: "linear" });
});

test("a lens whose tab stays put just slides", () => {
  const tab = { from: { left: 105.1, width: 100.4 }, to: { left: 105.1, width: 100.4 } };
  const { keyframes } = lensFrames({ left: 26, width: 109.8 }, tab);
  assert.equal(keyframes[0].translate, "-74.40px 0px");
  assert.equal(keyframes[0].scale, "1.093625 1");
});
