import test from "node:test";
import assert from "node:assert/strict";
import { springs, push, stagger, shouldDismissSheet, shouldSwipeBack } from "./motion.js";

test("values match spec section 6", () => {
  assert.deepEqual(springs.press, { type: "spring", stiffness: 500, damping: 30 });
  assert.deepEqual(push, { duration: 0.42, ease: [0.32, 0.72, 0, 1], behindOffset: "-30%" });
});
test("list stagger is 30ms, capped at 6 items", () => {
  assert.equal(stagger(0), 0);
  assert.equal(stagger(2), 0.06);
  assert.equal(stagger(9), 0.15);
});
test("sheet dismisses past 30% of its height or on a downward flick over 800px/s", () => {
  assert.equal(shouldDismissSheet(150, 0, 600), false);
  assert.equal(shouldDismissSheet(181, 0, 600), true);
  assert.equal(shouldDismissSheet(40, 900, 600), true);
  assert.equal(shouldDismissSheet(40, -900, 600), false);
});
test("edge swipe goes back past 35% of the width or over 600px/s", () => {
  assert.equal(shouldSwipeBack(130, 0, 390), false);
  assert.equal(shouldSwipeBack(140, 0, 390), true);
  assert.equal(shouldSwipeBack(30, 700, 390), true);
});
