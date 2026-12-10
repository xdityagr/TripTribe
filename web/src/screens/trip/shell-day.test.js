import test from "node:test";
import assert from "node:assert/strict";
import { clampDay, initialDay, liveDayIndex, tripPhase } from "./shell-day.js";

const trip = { date: "2026-12-25", duration: 3, days: [[], [], []] };

test("live day follows the calendar", () => {
  assert.equal(liveDayIndex(trip, "2026-12-24"), -1);
  assert.equal(liveDayIndex(trip, "2026-12-25"), 0);
  assert.equal(liveDayIndex(trip, "2026-12-27"), 2);
  assert.equal(liveDayIndex(trip, "2026-12-28"), -1);
  assert.equal(liveDayIndex(null, "2026-12-25"), -1);
});

test("phase before, live, after", () => {
  assert.equal(tripPhase(trip, "2026-12-01"), "before");
  assert.equal(tripPhase(trip, "2026-12-26"), "live");
  assert.equal(tripPhase(trip, "2027-01-02"), "after");
});

test("initial day: stored choice, else today on the road, else Day 1", () => {
  assert.equal(initialDay(trip, 2, "2026-12-25"), 2);
  assert.equal(initialDay(trip, 5, "2026-12-26"), 1);
  assert.equal(initialDay(trip, null, "2026-12-26"), 1);
  assert.equal(initialDay(trip, null, "2026-11-01"), 0);
});

test("clamp keeps a day inside the trip", () => {
  assert.equal(clampDay(trip, 7), 2);
  assert.equal(clampDay(trip, -1), 0);
});
