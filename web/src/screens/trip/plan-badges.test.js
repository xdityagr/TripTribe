import test from "node:test";
import assert from "node:assert/strict";
import { isGoldenHour, stopBadges, sunsetMinutes } from "./plan-badges.js";

test("sunset in Udaipur at Christmas is about 5:53 pm", () => {
  const m = sunsetMinutes(24.575, 73.681, "2026-12-25");
  assert.ok(Math.abs(m - (17 * 60 + 53)) <= 4, `got ${m}`);
});

test("sunset in Kochi in June is about 6:50 pm", () => {
  const m = sunsetMinutes(9.965, 76.242, "2026-06-21");
  assert.ok(Math.abs(m - (18 * 60 + 50)) <= 5, `got ${m}`);
});

const ghat = { id: "g", indoor: false, gem: false };
const palace = { id: "p", indoor: true, gem: false };
const gem = { id: "x", indoor: false, gem: true };

test("golden hour: outdoor stops ending in the hour before sunset", () => {
  assert.ok(isGoldenHour(ghat, { end: 1070 }, 1073));
  assert.ok(isGoldenHour(ghat, { end: 1020 }, 1073));
  assert.ok(!isGoldenHour(ghat, { end: 1000 }, 1073));
  assert.ok(!isGoldenHour(ghat, { end: 1100 }, 1073));
  assert.ok(!isGoldenHour(palace, { end: 1070 }, 1073));
});

test("badges: golden hour first, at most two", () => {
  assert.deepEqual(stopBadges(palace, { end: 700 }).map((b) => b.label), ["Indoor"]);
  assert.deepEqual(stopBadges({ ...gem }, { end: 1050 }, 1068).map((b) => b.label), ["Golden hour 5:48", "Hidden gem"]);
  assert.deepEqual(stopBadges(gem, { end: 700 }).map((b) => b.kind), ["gem"]);
  assert.deepEqual(stopBadges(null, null), []);
});
