import test from "node:test";
import assert from "node:assert/strict";
import { yearRibbon, ribbonYear, daysTaken, compactInr } from "./year.js";

const T = "2026-12-10";
const trips = [
  { id: "mysuru", city: "Mysuru", date: "2026-05-16", duration: 2, stops: 7, spent: 9400 },
  { id: "delhi", city: "Delhi", date: "2026-08-14", duration: 2, stops: 6, spent: 12650 },
  { id: "jaipur", city: "Jaipur", date: "2026-10-02", duration: 3, stops: 8, spent: 16200 },
  { id: "goa", city: "Panaji", date: "2026-12-13", duration: 3, stops: 9, spent: 0 },
  { id: "udaipur", city: "Udaipur", date: "2026-12-25", duration: 3, stops: 4, spent: 0 },
  { id: "old", city: "Kochi", date: "2025-11-02", duration: 2 },
];

test("months with trips taken get photos, later trips are planned, today's month is marked", () => {
  const r = yearRibbon(trips, T);
  assert.equal(r.year, 2026);
  assert.deepEqual(r.months.map((m) => m.state), [null, null, null, null, "taken", null, null, "taken", null, "taken", null, "planned"]);
  assert.deepEqual(r.months[11].trips.map((t) => t.id), ["goa", "udaipur"]);
  assert.equal(r.months.filter((m) => m.now).length, 1);
  assert.ok(r.months[11].now);
  assert.equal(r.months[4].letter, "M");
  assert.equal(r.months[4].name, "May");
});

test("totals count only what has happened", () => {
  const r = yearRibbon(trips, T);
  assert.deepEqual(r.totals, { trips: 3, days: 7, places: 21, spent: 38250 });
});

test("a trip under way counts its days so far, and its month shows as taken", () => {
  const r = yearRibbon([...trips, { id: "now", city: "Kochi", date: "2026-12-09", duration: 3, stops: 5, spent: 2000 }], T);
  assert.equal(r.months[11].state, "taken");
  assert.deepEqual(r.months[11].trips.map((t) => t.id), ["now"]);
  assert.equal(r.totals.trips, 4);
  assert.equal(r.totals.days, 9);
  assert.equal(daysTaken({ date: "2026-12-09", duration: 3 }, T), 2);
  assert.equal(daysTaken({ date: "2026-12-13", duration: 3 }, T), 0);
});

test("summaries without places or spend (before the backend merge) give null totals", () => {
  const r = yearRibbon(trips.map(({ id, city, date, duration }) => ({ id, city, date, duration })), T);
  assert.equal(r.totals.places, null);
  assert.equal(r.totals.spent, null);
  assert.equal(r.totals.days, 7);
});

test("year choice: this year, else the latest past year, else none", () => {
  assert.equal(ribbonYear(trips, T), 2026);
  assert.equal(ribbonYear([{ date: "2025-11-02", duration: 2 }], T), 2025);
  assert.equal(ribbonYear([{ date: "2027-02-02", duration: 2 }], T), 2027);
  assert.equal(ribbonYear([], T), null);
  assert.equal(yearRibbon([], T), null);
  assert.equal(yearRibbon(trips, T, 2025).totals.trips, 1);
});

test("compact rupees", () => {
  assert.equal(compactInr(850), "₹850");
  assert.equal(compactInr(4200), "₹4.2k");
  assert.equal(compactInr(4000), "₹4k");
  assert.equal(compactInr(38250), "₹38k");
  assert.equal(compactInr(120000), "₹1.2L");
  assert.equal(compactInr(1250000), "₹13L");
  assert.equal(compactInr(undefined), "₹0");
});
