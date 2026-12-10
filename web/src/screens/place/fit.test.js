import test from "node:test";
import assert from "node:assert/strict";
import { tripsInCity, firstOpenDay, placeInTrip, partOfDay, bestSlot, pickBestDay } from "./fit.js";

const trips = [
  { id: "past", city: "Udaipur", date: "2026-11-01", duration: 2 },
  { id: "later", city: "Udaipur", date: "2027-01-10", duration: 2 },
  { id: "soon", city: "Udaipur", date: "2026-12-25", duration: 3 },
  { id: "now", city: "Jaipur", date: "2026-12-09", duration: 3 },
];

test("trips in a city that have not ended, soonest first", () => {
  assert.deepEqual(tripsInCity(trips, "Udaipur", "2026-12-10").map((t) => t.id), ["soon", "later"]);
  assert.deepEqual(tripsInCity(trips, "Jaipur", "2026-12-10").map((t) => t.id), ["now"]);
  assert.deepEqual(tripsInCity(trips, "Jaipur", "2026-12-12").map((t) => t.id), []);
  assert.deepEqual(tripsInCity(undefined, "Jaipur", "2026-12-12"), []);
});

test("first open day is today while the trip runs", () => {
  assert.equal(firstOpenDay({ date: "2026-12-25", duration: 3 }, "2026-12-10"), 0);
  assert.equal(firstOpenDay({ date: "2026-12-09", duration: 3 }, "2026-12-10"), 1);
  assert.equal(firstOpenDay({ date: "2026-12-01", duration: 3 }, "2026-12-10"), 2);
});

test("place in trip", () => {
  const trip = { days: [[{ id: "a" }], [{ id: "b" }, { id: "c" }]] };
  assert.deepEqual(placeInTrip(trip, "c"), { day: 1, stop: { id: "c" } });
  assert.equal(placeInTrip(trip, "z"), null);
  assert.equal(placeInTrip(null, "z"), null);
});

test("part of day", () => {
  assert.equal(partOfDay(600), "morning");
  assert.equal(partOfDay(720), "afternoon");
  assert.equal(partOfDay(1020), "evening");
});

test("best slot puts a place between its neighbours", () => {
  const places = {
    w: { id: "w", lat: 0, lon: 0 },
    e: { id: "e", lat: 0, lon: 2 },
  };
  const base = { lat: 0, lon: -1 };
  const day = [{ id: "w", end: 660 }, { id: "e", end: 800 }];
  const mid = { id: "m", lat: 0, lon: 1, opens: 600 };
  assert.deepEqual(bestSlot(day, mid, places, base, 540), { index: 1, minutes: 680 });
  const west = { id: "x", lat: 0, lon: -0.5, opens: 600 };
  assert.deepEqual(bestSlot(day, west, places, base, 540), { index: 0, minutes: 600 });
  assert.deepEqual(bestSlot([], west, places, base, 540), { index: 0, minutes: 600 });
});

test("best day adds the least travel, then the lighter day; past days are skipped", () => {
  const trip = { date: "2026-12-25", duration: 3, days: [[1, 2, 3], [1], [1, 2]] };
  const fits = [{ p: 10 }, { p: 10 }, { p: 4 }];
  assert.deepEqual(pickBestDay(trip, fits, "p", "2026-12-10"), { day: 2, extra: 4 });
  assert.deepEqual(pickBestDay(trip, [{ p: 5 }, { p: 5 }, {}], "p", "2026-12-10"), { day: 1, extra: 5 });
  assert.equal(pickBestDay(trip, [{}, {}, {}], "p", "2026-12-10"), null);
  assert.equal(pickBestDay(trip, [{ p: 0 }, {}, {}], "p", "2026-12-26"), null);
});
