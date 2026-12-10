import test from "node:test";
import assert from "node:assert/strict";
import { coordsOf, haversine, nearestCity, snapCity, travelEstimate, weekendRail } from "./travel.js";

const BLR = { lat: 12.9716, lon: 77.5946 };
const CATALOGUE = {
  Jaipur: ["Rajasthan", "", 26.9239, 75.8267],
  Kochi: ["Kerala", "", 9.965, 76.242],
  Panaji: ["Goa", "", 15.498, 73.828],
  Mysuru: ["Karnataka", "", 12.307, 76.655],
};

test("haversine gives great-circle km", () => {
  assert.equal(Math.round(haversine(BLR, BLR)), 0);
  const km = haversine(BLR, { lat: 12.307, lon: 76.655 });
  assert.ok(km > 120 && km < 130, `Bengaluru to Mysuru is about 126 km, got ${km}`);
  // symmetric
  assert.equal(haversine(BLR, coordsOf(CATALOGUE.Kochi)), haversine(coordsOf(CATALOGUE.Kochi), BLR));
});

test("coordsOf reads both city shapes", () => {
  assert.deepEqual(coordsOf(["Kerala", "x", 9.9, 76.2]), { lat: 9.9, lon: 76.2 });
  assert.deepEqual(coordsOf({ state: "Karnataka", lat: 12.9, lon: 77.5, airport: "BLR" }), { lat: 12.9, lon: 77.5 });
  assert.equal(coordsOf(null), null);
  assert.equal(coordsOf(["only", "text"]), null);
});

test("road under about 450 km, flight above, always 'about'", () => {
  const near = travelEstimate(121);
  assert.equal(near.mode, "road");
  assert.equal(near.label, "about 3 h by road");
  const far = travelEstimate(494);
  assert.equal(far.mode, "flight");
  assert.equal(far.label, "about 1 h 15 m flight");
  assert.equal(travelEstimate(449).mode, "road");
  assert.equal(travelEstimate(450).mode, "flight");
});

test("estimates round to tidy steps", () => {
  assert.equal(travelEstimate(10).minutes, 15); // never zero
  assert.equal(travelEstimate(121).minutes % 15, 0);
  assert.equal(travelEstimate(400).minutes % 30, 0); // long drives round to the half hour
  assert.equal(travelEstimate(1500).minutes % 5, 0);
});

test("snapCity only snaps within about 40 km", () => {
  assert.equal(snapCity({ lat: 26.95, lon: 75.8 }, CATALOGUE), "Jaipur");
  assert.equal(snapCity(BLR, CATALOGUE), null); // Mysuru is ~120 km away
  assert.equal(snapCity(BLR, CATALOGUE, 150), "Mysuru");
  assert.equal(snapCity(BLR, {}), null);
});

test("nearestCity picks the closest", () => {
  const near = nearestCity(BLR, CATALOGUE);
  assert.equal(near.name, "Mysuru");
  assert.ok(near.km > 100);
  assert.equal(nearestCity(BLR, {}), null);
});

test("weekendRail lists other cities nearest first with estimates", () => {
  const rail = weekendRail(BLR, CATALOGUE);
  assert.deepEqual(rail.map((r) => r.city), ["Mysuru", "Kochi", "Panaji", "Jaipur"]);
  assert.equal(rail[0].label, "about 3 h by road");
  assert.equal(rail[2].mode, "flight");
  // home itself drops out
  const fromJaipur = weekendRail(coordsOf(CATALOGUE.Jaipur), CATALOGUE);
  assert.ok(!fromJaipur.some((r) => r.city === "Jaipur"));
  assert.deepEqual(weekendRail(null, CATALOGUE), []);
  assert.ok(!weekendRail(BLR, CATALOGUE, ["Kochi"]).some((r) => r.city === "Kochi"));
});
