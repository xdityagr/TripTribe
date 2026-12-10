import test from "node:test";
import assert from "node:assert/strict";
import { slideAt, slideLeft, frameRatio, isDoubleTap, burstSparks, slideLabel, RATIO } from "./carousel.js";

test("slideAt rounds to the nearest slide and stays in range", () => {
  assert.equal(slideAt(0, 350, 4), 0);
  assert.equal(slideAt(170, 350, 4), 0);
  assert.equal(slideAt(180, 350, 4), 1);
  assert.equal(slideAt(5000, 350, 4), 3);
  assert.equal(slideAt(-20, 350, 4), 0);
  assert.equal(slideAt(100, 0, 4), 0);
  assert.equal(slideAt(100, 350, 0), 0);
});

test("slideLeft scrolls to a slide, clamped", () => {
  assert.equal(slideLeft(2, 350, 4), 700);
  assert.equal(slideLeft(9, 350, 4), 1050);
  assert.equal(slideLeft(-1, 350, 4), 0);
});

test("frameRatio uses the first sized photo, kept between 4:5 and 1.91:1", () => {
  assert.equal(frameRatio([{ w: 1600, h: 1200 }]), 1.333);
  assert.equal(frameRatio([{ w: 900, h: 1600 }]), RATIO.min);
  assert.equal(frameRatio([{ w: 3000, h: 1000 }]), RATIO.max);
  assert.equal(frameRatio([{ w: 0, h: 0 }, { w: 1000, h: 1000 }]), 1);
  assert.equal(frameRatio([]), RATIO.fallback);
  assert.equal(frameRatio(undefined), RATIO.fallback);
});

test("isDoubleTap needs two taps close in time and place", () => {
  const a = { t: 1000, x: 100, y: 100 };
  assert.equal(isDoubleTap(a, { t: 1200, x: 110, y: 104 }), true);
  assert.equal(isDoubleTap(a, { t: 1400, x: 100, y: 100 }), false);
  assert.equal(isDoubleTap(a, { t: 1100, x: 160, y: 100 }), false);
  assert.equal(isDoubleTap(null, a), false);
});

test("burstSparks spread evenly round the heart", () => {
  const s = burstSparks(8, 70);
  assert.equal(s.length, 8);
  assert.deepEqual(s[0], { x: 0, y: -70, size: 10 });
  assert.deepEqual(s[4], { x: 0, y: 70, size: 10 });
  assert.equal(s[1].size, 7);
});

test("slideLabel", () => {
  assert.equal(slideLabel(1, 5), "Photo 2 of 5");
});
