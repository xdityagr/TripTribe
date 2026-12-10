import test from "node:test";
import assert from "node:assert/strict";
import { compareDays, delayPreset, headline, lateBy, nextChip, paceLine, progress, wrapLine } from "./today-words.js";

test("compare days: swapped in, re-timed, dropped", () => {
  const before = [{ id: "a", arrival: 600 }, { id: "b", arrival: 700 }, { id: "c", arrival: 800 }];
  const after = [{ id: "a", arrival: 640 }, { id: "d", arrival: 740 }, { id: "c", arrival: 800 }];
  const d = compareDays(before, after);
  assert.equal(d.summary, "1 swapped in · 1 re-timed · 1 dropped");
  assert.ok(!d.now.has("b"));
  assert.equal(d.was.get("a").arrival, 600);
  assert.equal(compareDays(before, before).summary, "Nothing needs to change");
});

const food = { name: "Old city food walk", tag: "Food" };
const ghat = { name: "Gangaur Ghat", tag: "Nature" };
const palace = { name: "City Palace Udaipur", tag: "Heritage" };
const at = (arrival, legMin = 10) => ({ arrival, end: arrival + 60, leg: { minutes: legMin } });

test("headline names the meal for food stops", () => {
  assert.deepEqual(headline(food, at(785)), { lead: "Lunch is", bold: "up next." });
  assert.equal(headline(food, at(540)).lead, "Breakfast is");
  assert.equal(headline(food, at(1000)).lead, "Snack time is");
  assert.equal(headline(food, at(1200)).lead, "Dinner is");
});

test("headline uses a short name, else the kind of stop", () => {
  assert.equal(headline(ghat, at(1000)).lead, "Gangaur Ghat is");
  assert.equal(headline(palace, at(600)).lead, "Sightseeing is");
  assert.equal(headline(null, null, { done: true }).lead, "That's a wrap");
  assert.equal(headline(null, null, { empty: true }).bold, "all yours.");
});

test("progress marks done, skipped, next and to do", () => {
  const p = progress([{ status: "Visited" }, { status: "Skipped" }, { status: "Planned" }, { status: "Planned" }]);
  assert.deepEqual(p, { total: 4, done: 2, next: 2, segments: ["done", "skip", "next", "todo"] });
});

test("lateness and the delay preset", () => {
  assert.equal(lateBy(at(780, 10), 760), 0);
  assert.equal(lateBy(at(780, 10), 795), 25);
  assert.equal(lateBy(at(780), null), 0);
  assert.equal(delayPreset(25), 30);
  assert.equal(delayPreset(3), 15);
  assert.equal(delayPreset(500), 240);
});

test("pace line", () => {
  assert.equal(paceLine({ done: 2, total: 5 }, 0, true), "2 of 5 done · on time");
  assert.equal(paceLine({ done: 2, total: 5 }, 25, true), "2 of 5 done · running 25 min late");
  assert.equal(paceLine({ done: 0, total: 5 }, 0, false), "0 of 5 done");
});

test("next stop chip", () => {
  const s = at(785, 15); // 1:05 pm, leave by 12:50
  assert.equal(nextChip(s, 760), "In 25 min · leave by 12:50");
  assert.equal(nextChip(s, 775), "Leave now · there by 1:05");
  assert.equal(nextChip(s, 800), "On now · until 2:05");
  assert.equal(nextChip(s, null), "1:05 pm · leave by 12:50");
});

test("the wrap line counts what was seen and what was skipped", () => {
  const v = { status: "Visited" }, s = { status: "Skipped" };
  assert.equal(wrapLine([v, v, v, v]), "All 4 stops visited.");
  assert.equal(wrapLine([v]), "Your 1 stop is visited.");
  assert.equal(wrapLine([v, s, v, v]), "3 visited, 1 skipped.");
  assert.equal(wrapLine([s, s]), "Both stops skipped.");
  assert.equal(wrapLine([s]), "Your 1 stop was skipped.");
});
