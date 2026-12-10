import test from "node:test";
import assert from "node:assert/strict";
import { activeTrip, dayFor, fallbackCity, legMode, snapSheet, suggestions } from "./trip.js";

const trips = [
  { id: "past", date: "2026-11-01", duration: 2 },
  { id: "later", date: "2027-02-01", duration: 2 },
  { id: "soon", date: "2026-12-25", duration: 3 },
];

test("active trip: the current one, else the next upcoming", () => {
  assert.equal(activeTrip(trips, "2026-12-10").id, "soon");
  assert.equal(activeTrip([...trips, { id: "now", date: "2026-12-09", duration: 3 }], "2026-12-10").id, "now");
  assert.equal(activeTrip([{ id: "past", date: "2026-11-01", duration: 2 }], "2026-12-10"), null);
  assert.equal(activeTrip(undefined, "2026-12-10"), null);
});

test("day for: today's index during the trip, Day 1 before it", () => {
  assert.equal(dayFor({ date: "2026-12-09", duration: 3 }, "2026-12-10"), 1);
  assert.equal(dayFor({ date: "2026-12-25", duration: 3 }, "2026-12-10"), 0);
});

test("fallback city", () => {
  const cities = { Jaipur: [], Udaipur: [] };
  assert.equal(fallbackCity(cities, "Udaipur"), "Udaipur");
  assert.equal(fallbackCity(cities, "Bengaluru"), "Jaipur");
  assert.equal(fallbackCity({}, null), null);
});

test("leg mode", () => {
  assert.equal(legMode({ leg: { km: 0.4, mode: "Auto" } }), "Auto");
  assert.equal(legMode({ leg: { km: 0.4 } }), "Walk");
  assert.equal(legMode({ leg: { km: 3 } }, "Taxi"), "Taxi");
});

test("sheet snaps by position, or by a flick", () => {
  assert.equal(snapSheet(10, 0, 200), "half");
  assert.equal(snapSheet(150, 0, 200), "peek");
  assert.equal(snapSheet(10, 900, 200), "peek");
  assert.equal(snapSheet(190, -900, 200), "half");
});

test("suggestions match any selected filter and skip planned places", () => {
  const places = {
    a: { id: "a", city: "X", tag: "Food", gem: false, indoor: true },
    b: { id: "b", city: "X", tag: "Nature", gem: true, indoor: false },
    c: { id: "c", city: "Y", tag: "Food", gem: true, indoor: false },
  };
  assert.deepEqual(suggestions(places, "X", []), []);
  assert.deepEqual(suggestions(places, "X", ["Food"]).map((p) => p.id), ["a"]);
  assert.deepEqual(suggestions(places, "X", ["Food", "gems"]).map((p) => p.id), ["a", "b"]);
  assert.deepEqual(suggestions(places, "X", ["Food", "gems"], ["a"]).map((p) => p.id), ["b"]);
});
