import test from "node:test";
import assert from "node:assert/strict";
import { findGaps, gapLabel, optionsQuery, pickSuggestion, tripPlaceIds } from "./plan-gaps.js";

const stop = (id, arrival, end, legMin = 8) => ({ id, arrival, end, leg: { minutes: legMin, km: 1, cost: 10 }, status: "Planned" });

test("a gap between stops counts the visit buffer and the next leg", () => {
  // 10:00-11:00, then 12:30 arrival after a 10 min ride: free from 11:10 to 12:20 = 70 min
  const gaps = findGaps([stop("a", 600, 660), stop("b", 750, 810, 10)], { start: 540, end: 1080 });
  const mid = gaps.find((g) => g.index === 1);
  assert.deepEqual(mid, { index: 1, at: 670, minutes: 70 });
});

test("short waits are not offered as slots", () => {
  const gaps = findGaps([stop("a", 600, 660), stop("b", 690, 750, 10)], { start: 590, end: 800 });
  assert.equal(gaps.find((g) => g.index === 1), undefined);
});

test("the morning before the first stop and the evening after the last are windows too", () => {
  const gaps = findGaps([stop("a", 640, 700, 8)], { start: 540, end: 1080 });
  assert.deepEqual(gaps.map((g) => g.index), [0, 1]);
  assert.equal(gaps[0].at, 540);
  assert.equal(gaps[0].minutes, 92); // 640 - 8 - 540
  assert.equal(gaps[1].at, 710);
  assert.equal(gaps[1].minutes, 1080 - 30 - 710);
});

test("an empty day is one window", () => {
  assert.deepEqual(findGaps([], { start: 540, end: 1080 }), [{ index: 0, at: 540, minutes: 510 }]);
});

test("now trims the time already gone", () => {
  const gaps = findGaps([stop("a", 600, 660), stop("b", 780, 840, 10)], { start: 540, end: 900, now: 700 });
  const mid = gaps.find((g) => g.index === 1);
  assert.equal(mid.at, 700);
  assert.equal(mid.minutes, 70);
  assert.equal(gaps.find((g) => g.index === 0), undefined);
});

test("labels read like the mockup", () => {
  assert.equal(gapLabel({ at: 845, minutes: 40 }), "40 free min at 2:05");
  assert.equal(gapLabel({ at: 670, minutes: 152 }), "2 h 30 free at 11:10");
  assert.equal(gapLabel({ at: 670, minutes: 125 }), "2 h free at 11:10");
  assert.equal(gapLabel({ at: 540, minutes: 510 }, { whole: true }), "Free day");
});

test("options query is bounded for the API", () => {
  assert.equal(optionsQuery(1, { at: 845.4, minutes: 40 }), "day=1&at=845&window=40");
  assert.equal(optionsQuery(0, { at: 540, minutes: 900 }), "day=0&at=540&window=720");
});

test("suggestions skip places already in the trip", () => {
  const taken = tripPlaceIds([[{ id: "u-1" }], [{ id: "u-2" }]]);
  assert.equal(pickSuggestion([{ place: "u-1" }, { place: "u-5" }], taken).place, "u-5");
  assert.equal(pickSuggestion([{ place: "u-2" }], taken), null);
  assert.equal(pickSuggestion(null, taken), null);
});
