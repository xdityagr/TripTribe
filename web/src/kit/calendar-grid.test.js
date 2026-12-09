import test from "node:test";
import assert from "node:assert/strict";
import { addDays, monthGrid, nextRange, moveFocus, nightsBetween } from "./calendar-grid.js";

test("addDays crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});
test("December 2026 is Monday-first and starts on a Tuesday", () => {
  const g = monthGrid(2026, 11);
  assert.equal(g.length, 5);
  assert.deepEqual(g[0], [null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(g.at(-1), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", null, null, null]);
});
test("February 2027 fills exactly four weeks", () => {
  const g = monthGrid(2027, 1);
  assert.equal(g.length, 4);
  assert.equal(g[0][0], "2027-02-01");
});
test("tap starts, second tap ends", () => {
  const r = nextRange({ start: null, end: null }, "2026-12-25");
  assert.deepEqual(r, { start: "2026-12-25", end: null });
  assert.deepEqual(nextRange(r, "2026-12-27"), { start: "2026-12-25", end: "2026-12-27" });
});
test("tap before the start restarts there; tap on the start makes a one-day trip", () => {
  assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2026-12-20"), { start: "2026-12-20", end: null });
  assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2026-12-25"), { start: "2026-12-25", end: "2026-12-25" });
});
test("a tap after a full range starts a new one", () => {
  assert.deepEqual(nextRange({ start: "2026-12-25", end: "2026-12-27" }, "2026-12-30"), { start: "2026-12-30", end: null });
});
test("ranges are capped at maxDays", () => {
  assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2027-01-10", 7), { start: "2026-12-25", end: "2026-12-31" });
});
test("nights and keyboard movement", () => {
  assert.equal(nightsBetween("2026-12-25", "2026-12-27"), 2);
  assert.equal(moveFocus("2026-12-10", "ArrowRight"), "2026-12-11");
  assert.equal(moveFocus("2026-12-10", "ArrowUp"), "2026-12-03");
  assert.equal(moveFocus("2026-12-31", "ArrowDown"), "2027-01-07");
  assert.equal(moveFocus("2026-12-10", "Home"), "2026-12-07");
  assert.equal(moveFocus("2026-12-10", "End"), "2026-12-13");
  assert.equal(moveFocus("2026-12-10", "a"), "2026-12-10");
});
