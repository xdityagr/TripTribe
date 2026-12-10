import test from "node:test";
import assert from "node:assert/strict";
import { activeTrip, dayFor, dayStops, legMode, routeLines, snapSheet } from "./trip.js";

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

test("a day's stops in visit order, with their catalogue places", () => {
  const places = { a: { id: "a", lat: 1, lon: 2 }, b: { id: "b", lat: 3, lon: 4 } };
  const trip = { days: [[{ id: "b", arrival: 600 }, { id: "gone", arrival: 700 }, { id: "a", arrival: 800 }], []] };
  assert.deepEqual(dayStops(trip, 0, places).map((s) => [s.id, s.n, s.place.lat]), [["b", 1, 3], ["a", 2, 1]]);
  assert.deepEqual(dayStops(trip, 1, places), []);
  assert.deepEqual(dayStops(trip, 5, places), []);
  assert.deepEqual(dayStops(null, 0, places), []);
});

test("the route joins the stops in order; walked legs are marked", () => {
  const stops = [
    { id: "a", place: { lat: 28.6, lon: 77.2 } },
    { id: "b", place: { lat: 28.601, lon: 77.201 }, leg: { km: 0.3 } },
    { id: "c", place: { lat: 28.65, lon: 77.25 }, leg: { km: 6, mode: "Auto" } },
  ];
  const fc = routeLines(stops, "Auto");
  assert.equal(fc.type, "FeatureCollection");
  assert.deepEqual(fc.features.map((f) => f.geometry.coordinates), [[[77.2, 28.6], [77.201, 28.601]], [[77.201, 28.601], [77.25, 28.65]]]);
  assert.deepEqual(fc.features.map((f) => f.properties.walk), [true, false]);
  assert.deepEqual(routeLines(stops.slice(0, 1), "Auto").features, []);
});
