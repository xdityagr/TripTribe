import test from "node:test";
import assert from "node:assert/strict";
import { headingFrom, turnTo } from "./heading.js";

test("compass heading: iOS gives it; Android's absolute alpha counts the other way; the screen's turn is added", () => {
  assert.equal(headingFrom({ webkitCompassHeading: 90 }), 90);
  assert.equal(headingFrom({ webkitCompassHeading: 300 }, 90), 30);
  assert.equal(headingFrom({ absolute: true, alpha: 90 }), 270);
  assert.equal(headingFrom({ absolute: true, alpha: 0 }, 90), 90);
  assert.equal(headingFrom({ absolute: false, alpha: 90 }), null); // relative to how the phone started: no north
  assert.equal(headingFrom({ absolute: true, alpha: null }), null);
  assert.equal(headingFrom({}), null);
});

test("the cone turns the short way round, without spinning through north", () => {
  assert.equal(turnTo(350, 10), 370);
  assert.equal(turnTo(10, 350), -10);
  assert.equal(turnTo(725, 10), 730);
  assert.equal(turnTo(0, 180), 180);
  assert.equal(turnTo(null, 42), 42);
});
