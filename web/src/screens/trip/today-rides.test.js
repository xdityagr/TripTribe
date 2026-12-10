import test from "node:test";
import assert from "node:assert/strict";
import { bestRide, directionsUrl, distanceLabel, legBetween, rideCta, rideOptions } from "./today-rides.js";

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
