import test from "node:test";
import assert from "node:assert/strict";
import { readiness, readyParts, nextStep } from "./ready.js";

const trip = (over = {}) => ({
  date: "2026-12-13",
  duration: 3,
  planned_days: 3,
  members: ["Aanya", "Rohan"],
  budget: 12000,
  ...over,
});

test("a fully planned trip is 100% ready", () => {
  assert.equal(readiness(trip()), 100);
  assert.equal(nextStep(trip()), null);
});

test("days with stops weigh most: 2 of 3 days planned is 80%", () => {
  // 60 * 2/3 = 40, plus dates 10, people 15, budget 15 = 80
  assert.equal(readiness(trip({ planned_days: 2 })), 80);
  assert.equal(nextStep(trip({ planned_days: 2 })), "Add places to every day");
});

test("placeholder traveller names do not count as people set", () => {
  // 60 + 10 + 0 + 15 = 85
  assert.equal(readiness(trip({ members: ["Aanya", "Friend 2"] })), 85);
  assert.equal(readyParts(trip({ members: ["Traveller 1"] })).people, 0);
  assert.equal(readyParts(trip({ members: [] })).people, 0);
  assert.equal(nextStep(trip({ members: ["Aanya", "Friend 2"] })), "Name your travellers");
});

test("budget and dates each count", () => {
  assert.equal(readiness(trip({ budget: 0 })), 85);
  assert.equal(readiness(trip({ date: "" })), 90);
  assert.equal(nextStep(trip({ budget: 0 })), "Set a budget");
});

test("rounds to 5, never 100 before done and never 0 once something is set", () => {
  // 60 * 1/7 = 8.57 + 10 + 15 + 15 = 48.57 -> 50
  assert.equal(readiness(trip({ duration: 7, planned_days: 1 })), 50);
  // everything but 1 of 40 days... capped at 95 even when it would round to 100
  assert.equal(readiness(trip({ duration: 7, planned_days: 6.9 })), 95);
  // only the date set: 10
  assert.equal(readiness(trip({ planned_days: 0, members: [], budget: 0 })), 10);
  assert.equal(readiness(trip({ planned_days: 0, members: [], budget: 0, date: "" })), 0);
});

test("planned days are clamped to the trip length", () => {
  assert.equal(readyParts(trip({ planned_days: 9 })).days, 1);
});

test("summaries without plan fields (before the backend merge) give null", () => {
  assert.equal(readiness({ id: "a", title: "Goa", city: "Panaji", date: "2026-12-13", duration: 3 }), null);
  assert.equal(readiness(null), null);
  assert.equal(nextStep({ date: "2026-12-13", duration: 3 }), null);
});
