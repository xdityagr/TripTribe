import test from "node:test";
import assert from "node:assert/strict";
import { activeTrip, arc, dayFor, dayStops, legMode, routeLines } from "./trip.js";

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
  const legs = fc.features.map((f) => f.geometry.coordinates);
  assert.deepEqual([legs[0][0], legs[0].at(-1), legs[1][0], legs[1].at(-1)], [[77.2, 28.6], [77.201, 28.601], [77.201, 28.601], [77.25, 28.65]]);
  assert.ok(legs.every((leg) => leg.length > 10), "each leg is a gentle arc, not a straight line");
  assert.deepEqual(fc.features.map((f) => f.properties.walk), [true, false]);
  assert.deepEqual(routeLines(stops.slice(0, 1), "Auto").features, []);
});

test("a leg bends gently: a tenth of its length at the middle, always to the same side of the way", () => {
  const leg = arc([77.2, 28.6], [77.3, 28.6]); // due east, about 9.8 km
  assert.deepEqual([leg[0], leg.at(-1)], [[77.2, 28.6], [77.3, 28.6]]);
  const mid = leg[Math.floor(leg.length / 2)];
  const km = (dLat) => dLat * 111.2;
  const bulge = km(mid[1] - 28.6);
  assert.ok(bulge > 0.8 && bulge < 1.2, `bulge ${bulge} km`); // north of an eastward leg: to its left
  const back = arc([77.3, 28.6], [77.2, 28.6]);
  assert.ok(back[Math.floor(back.length / 2)][1] < 28.6, "coming back it bends the other way, so the two don't overlap");
  assert.deepEqual(arc([77.2, 28.6], [77.2, 28.6]), [[77.2, 28.6], [77.2, 28.6]]);
});
