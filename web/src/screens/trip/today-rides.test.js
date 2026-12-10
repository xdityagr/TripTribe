import test from "node:test";
import assert from "node:assert/strict";
import { bestRide, directionsUrl, distanceLabel, legBetween, legFromKm, rideCta, rideOptions, ridesForLeg } from "./today-rides.js";

// Coordinates from backend/catalog.py
const palace = [24.5765, 73.6835]; // City Palace Udaipur
const ghat = [24.5797, 73.6808]; // Gangaur Ghat
const shilpgram = [24.6138, 73.6584];
const centre = [24.575, 73.681]; // Udaipur city centre

test("legBetween matches the engine's numbers", () => {
  // The engine gave 0.6 km, 8 min, ₹10 by auto from the city centre to the old city food walk.
  const food = [24.579, 73.682];
  assert.deepEqual(legBetween(centre, food, "Auto"), { km: 0.6, minutes: 8, cost: 10 });
  // And 6.6 km, 30 min, ₹105 from City Palace to Shilpgram.
  assert.deepEqual(legBetween(palace, shilpgram, "Auto"), { km: 6.6, minutes: 30, cost: 105 });
});

test("walking is free and slow; a cab is quick and dear", () => {
  const [walk, auto, cab] = rideOptions(palace, shilpgram);
  assert.equal(walk.cost, 0);
  assert.ok(walk.minutes > auto.minutes && auto.minutes > cab.minutes);
  assert.ok(cab.cost > auto.cost);
  assert.deepEqual([walk.icon, auto.icon, cab.icon], ["walk", "auto", "car"]);
});

test("rides for a planned leg: its own numbers, the others estimated from its km", () => {
  // The engine planned this 6.6 km leg by auto: 30 min, ₹105.
  const [walk, auto, cab] = ridesForLeg({ km: 6.6, minutes: 30, cost: 105, mode: "Auto" });
  assert.deepEqual([auto.minutes, auto.cost, auto.best], [30, 105, true]);
  assert.deepEqual([walk.minutes, walk.cost, walk.best], [104, 0, false]);
  assert.deepEqual([cab.minutes, cab.cost, cab.best], [24, 159, false]);
  assert.equal(cab.km, 6.6);
});

test("a walked leg is best on foot; a taxi leg is best by cab", () => {
  const short = ridesForLeg({ km: 0.6, minutes: 14, cost: 0, mode: "Walk" });
  assert.equal(short.find((o) => o.best).mode, "Walk");
  assert.equal(short[0].minutes, 14);
  assert.deepEqual([short[1].minutes, short[1].cost], [8, 10]);
  assert.equal(ridesForLeg({ km: 4, minutes: 17, cost: 96, mode: "Taxi" }).find((o) => o.best).mode, "Cab");
});

test("other trip modes fall back to the best of walk, auto and cab", () => {
  assert.equal(ridesForLeg({ km: 3, minutes: 13, cost: 27, mode: "Private car" }).find((o) => o.best).mode, "Auto");
  assert.deepEqual(ridesForLeg(null), []);
  assert.deepEqual(ridesForLeg({ minutes: 5 }), []);
  assert.deepEqual(legFromKm(0.05, "Walk"), { km: 0.1, minutes: 1, cost: 0 });
});

test("walk is best for short hops", () => {
  const opts = rideOptions(palace, ghat);
  assert.equal(opts.find((o) => o.best).mode, "Walk");
});

test("for longer legs the auto is best unless a cab saves ten minutes", () => {
  assert.equal(rideOptions(palace, shilpgram).find((o) => o.best).mode, "Auto");
  const far = [24.75, 73.75];
  const opts = rideOptions(palace, far);
  assert.equal(opts.find((o) => o.best).mode, "Cab");
  assert.equal(bestRide([]), null);
});

test("labels and links", () => {
  assert.equal(rideCta("Walk"), "Start walking");
  assert.equal(rideCta("Auto"), "Go by auto");
  assert.equal(rideCta("Cab"), "Go by cab");
  assert.equal(distanceLabel(0.43), "450 m");
  assert.equal(distanceLabel(0.0), "50 m");
  assert.equal(distanceLabel(6.62), "6.6 km");
  const url = directionsUrl(palace, ghat, "Walk");
  assert.ok(url.startsWith("https://www.google.com/maps/dir/?api=1&"));
  assert.ok(url.includes("travelmode=walking"));
  assert.ok(url.includes("destination=24.5797%2C73.6808"));
  assert.ok(directionsUrl(null, ghat, "Cab").includes("travelmode=driving"));
});
