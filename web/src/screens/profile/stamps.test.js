import test from "node:test";
import assert from "node:assert/strict";
import { passportStamps, nextStampSlot, tilt } from "./stamps.js";

const T = "2026-12-10";
const trips = [
  { id: "j1", city: "Jaipur", date: "2026-03-02", duration: 2 },
  { id: "j2", city: "Jaipur", date: "2026-10-02", duration: 3 },
  { id: "d", city: "Delhi", date: "2026-08-14", duration: 2 },
  { id: "now", city: "Kochi", date: "2026-12-09", duration: 3 },
  { id: "goa", city: "Panaji", date: "2026-12-13", duration: 3 },
  { id: "u", city: "Udaipur", date: "2026-12-25", duration: 3 },
  { id: "bad", city: "", date: "2026-01-01", duration: 1 },
];

test("one stamp per city travelled to, newest first, with the latest postmark and a count", () => {
  const s = passportStamps(trips, T);
  assert.deepEqual(s.map((x) => x.city), ["Kochi", "Jaipur", "Delhi"]);
  const jaipur = s.find((x) => x.city === "Jaipur");
  assert.equal(jaipur.count, 2);
  assert.equal(jaipur.month, "OCT");
  assert.equal(jaipur.year, "2026");
  assert.equal(jaipur.trip.id, "j2");
});

test("no trips, no stamps", () => {
  assert.deepEqual(passportStamps([], T), []);
  assert.deepEqual(passportStamps(undefined, T), []);
});

test("the next trip is the empty slot", () => {
  assert.equal(nextStampSlot(trips, T).id, "goa");
  assert.equal(nextStampSlot([], T), null);
});

test("tilts stay small and vary", () => {
  const all = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(tilt);
  assert.ok(all.every((d) => Math.abs(d) <= 5));
  assert.notEqual(all[0], all[1]);
  assert.equal(all[8], all[0]);
});
