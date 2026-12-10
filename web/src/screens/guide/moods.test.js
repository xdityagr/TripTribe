import test from "node:test";
import assert from "node:assert/strict";
import { MOODS, moodOf, moodsFor, groupByCategory, monthsLabel, monthRibbon, seasonLine, startHere } from "./moods.js";

const places = [
  { id: "1", tag: "Heritage", gem: false, indoor: true },
  { id: "2", tag: "Food", gem: true, indoor: false },
  { id: "3", tag: "History", gem: false, indoor: false },
  { id: "4", tag: "Heritage", gem: false, indoor: false },
];

test("moods: lookup falls back to everything; only moods with places are offered", () => {
  assert.equal(moodOf("food").label, "Food trails");
  assert.equal(moodOf("nope").key, "all");
  assert.deepEqual(moodsFor(places).map((m) => m.key), ["all", "heritage", "food", "gems", "indoor"]);
  assert.deepEqual(places.filter(moodOf("heritage").match).map((p) => p.id), ["1", "3", "4"]);
  assert.ok(MOODS.every((m) => m.icon && m.label));
});

test("places group by category in a steady order", () => {
  const groups = groupByCategory(places);
  assert.deepEqual(groups.map((g) => g.tag), ["Heritage", "History", "Food"]);
  assert.deepEqual(groups[0].places.map((p) => p.id), ["1", "4"]);
  assert.equal(groups[0].title, "Palaces & heritage");
  assert.deepEqual(groupByCategory([]), []);
});

test("best months read as ranges, wrapping the year", () => {
  assert.equal(monthsLabel([10, 11, 12, 1, 2, 3]), "Oct – Mar");
  assert.equal(monthsLabel([2, 3, 10, 11]), "Feb – Mar, Oct – Nov");
  assert.equal(monthsLabel([7]), "Jul");
  assert.equal(monthsLabel([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]), "All year");
  assert.equal(monthsLabel([]), "");
});

test("month ribbon marks best months and this month", () => {
  const r = monthRibbon([11, 12, 1], 12);
  assert.equal(r.length, 12);
  assert.deepEqual(r.filter((c) => c.best).map((c) => c.name), ["Jan", "Nov", "Dec"]);
  assert.deepEqual(r.filter((c) => c.now).map((c) => c.name), ["Dec"]);
  assert.equal(r[0].label, "J");
});

test("seasonLine says whether now is in season, or when it starts", () => {
  assert.equal(seasonLine([10, 11, 12, 1, 2, 3], 12), "December is a good month to go");
  assert.equal(seasonLine([10, 11, 12, 1, 2, 3], 5), "Best from October");
  assert.equal(seasonLine([11, 12, 1], 2), "Best from November");
  assert.equal(seasonLine([], 2), "");
  assert.equal(seasonLine([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 2), "Good to visit all year");
});

test("startHere prefers the longest visit that isn't a hidden gem", () => {
  const ps = [
    { id: "a", minutes: 60, gem: false },
    { id: "b", minutes: 150, gem: true },
    { id: "c", minutes: 100, gem: false },
  ];
  assert.equal(startHere(ps).id, "c");
  assert.equal(startHere([{ id: "g", minutes: 30, gem: true }]).id, "g");
  assert.equal(startHere([]), null);
});
