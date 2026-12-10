import test from "node:test";
import assert from "node:assert/strict";
import { dayCost, presets, tripTotal, nudge, parseAmount, DEFAULT_DAY_COST } from "./budget.js";

test("day cost comes from city_info, if it is there", () => {
  assert.equal(dayCost({ city_info: { Udaipur: { day_cost: 2600 } } }, "Udaipur"), 2600);
  assert.equal(dayCost({ city_info: {} }, "Udaipur"), null);
  assert.equal(dayCost({}, "Udaipur"), null);
});

test("presets are anchored on the day cost and rounded", () => {
  assert.deepEqual(presets(2600).map((p) => p.value), [2600, 4200, 6800]);
  assert.deepEqual(presets(null).map((p) => p.value), [DEFAULT_DAY_COST, 4000, 6500]);
  assert.deepEqual(presets(2600).map((p) => p.key), ["simple", "comfort", "splurge"]);
});

test("trip total is per day x people x days, kept within the API's range", () => {
  assert.equal(tripTotal(2600, 4, 3), 31200);
  assert.equal(tripTotal(2600, 1, 1), 2600);
  assert.equal(tripTotal(0, 4, 3), 1);
  assert.equal(tripTotal(200000, 15, 7), 10000000);
});

test("the custom amount steps in round numbers", () => {
  assert.equal(nudge(2600, 1), 3000);
  assert.equal(nudge(2600, -1), 2500);
  assert.equal(nudge(1500, 1), 1600);
  assert.equal(nudge(1900, 1), 2000);
  assert.equal(nudge(12000, 1), 13000);
  assert.equal(nudge(100, -1), 100);
});

test("typed amounts keep only the digits", () => {
  assert.equal(parseAmount("₹3,500"), 3500);
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount("abc"), null);
  assert.equal(parseAmount("9999999"), 200000);
});
