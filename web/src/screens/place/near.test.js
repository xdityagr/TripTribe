import test from "node:test";
import assert from "node:assert/strict";
import { haversineKm, walkMinutes, nearby, distanceLabel } from "./near.js";

const P = {
  "udaipur-1": { id: "udaipur-1", city: "Udaipur", lat: 24.5765, lon: 73.6835 },
  "udaipur-2": { id: "udaipur-2", city: "Udaipur", lat: 24.5797, lon: 73.6808 },
  "udaipur-3": { id: "udaipur-3", city: "Udaipur", lat: 24.5796, lon: 73.6811 },
  "udaipur-4": { id: "udaipur-4", city: "Udaipur", lat: 24.6138, lon: 73.6584 },
  "jaipur-1": { id: "jaipur-1", city: "Jaipur", lat: 24.5766, lon: 73.6836 },
};

test("haversine: zero, symmetric, and a known distance", () => {
  assert.equal(haversineKm(P["udaipur-1"], P["udaipur-1"]), 0);
  const ab = haversineKm(P["udaipur-1"], P["udaipur-4"]);
  assert.equal(ab, haversineKm(P["udaipur-4"], P["udaipur-1"]));
  // Delhi to Mumbai is about 1,150 km as the crow flies.
  const km = haversineKm({ lat: 28.6139, lon: 77.209 }, { lat: 19.076, lon: 72.8777 });
  assert.ok(km > 1130 && km < 1170, String(km));
});

test("walk minutes grow with distance and never read zero", () => {
  assert.equal(walkMinutes(0), 1);
  assert.ok(walkMinutes(0.42) >= 6 && walkMinutes(0.42) <= 8);
  assert.ok(walkMinutes(1.2) > walkMinutes(0.6));
});

test("nearby keeps the same city within 1.2 km, closest first, never itself", () => {
  const list = nearby(P["udaipur-1"], P);
  assert.deepEqual(list.map((x) => x.place.id), ["udaipur-3", "udaipur-2"]);
  assert.ok(list[0].km <= list[1].km);
  assert.ok(list.every((x) => x.km <= 1.2));
  assert.deepEqual(nearby(null, P), []);
  assert.equal(nearby(P["udaipur-1"], P, { maxKm: 10 }).length, 3);
  assert.equal(nearby(P["udaipur-1"], P, { maxKm: 10, limit: 1 }).length, 1);
});

test("distance labels", () => {
  assert.equal(distanceLabel(0.43), "450 m");
  assert.equal(distanceLabel(0.01), "50 m");
  assert.equal(distanceLabel(4.24), "4.2 km");
  assert.equal(distanceLabel(12.6), "13 km");
});
