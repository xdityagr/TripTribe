import test from "node:test";
import assert from "node:assert/strict";
import { tripDays, nightsLabel, compactRange, weekendChips, holidayMarks, fitRange, leaveLabel } from "./dates.js";

test("trip length counts both ends and caps at a week", () => {
  assert.equal(tripDays({ date: null, end: null }), 0);
  assert.equal(tripDays({ date: "2026-12-25", end: null }), 1);
  assert.equal(tripDays({ date: "2026-12-25", end: "2026-12-25" }), 1);
  assert.equal(tripDays({ date: "2026-12-25", end: "2026-12-27" }), 3);
  assert.equal(tripDays({ date: "2026-12-30", end: "2027-01-12" }), 7);
});

test("the button counts nights, one day is a day trip", () => {
  assert.equal(nightsLabel(1), "Day trip");
  assert.equal(nightsLabel(2), "1 night");
  assert.equal(nightsLabel(3), "2 nights");
});

test("ticket dates are compact, across months too", () => {
  assert.equal(compactRange("2026-12-25", 3), "25–27 Dec");
  assert.equal(compactRange("2026-12-25", 1), "25 Dec");
  assert.equal(compactRange("2026-12-30", 3), "30 Dec–1 Jan");
  assert.equal(compactRange(null, 3), "");
});

test("a prefilled length fits onto the first date picked", () => {
  assert.deepEqual(fitRange("2026-12-25", 3), { date: "2026-12-25", end: "2026-12-27" });
  assert.deepEqual(fitRange("2026-12-25", 12), { date: "2026-12-25", end: "2026-12-31" });
  assert.deepEqual(fitRange("2026-12-25", 1), { date: "2026-12-25", end: "2026-12-25" });
});

test("holidays become calendar marks", () => {
  assert.deepEqual(holidayMarks([{ date: "2026-12-25", name: "Christmas" }]), { "2026-12-25": "holiday" });
  assert.deepEqual(holidayMarks(undefined), {});
});

test("festivals are not marked, public holidays are", () => {
  const marks = holidayMarks([
    { date: "2026-12-25", name: "Christmas", kind: "Public holiday" },
    { date: "2027-01-14", name: "Makar Sankranti", kind: "Festival" },
  ]);
  assert.deepEqual(marks, { "2026-12-25": "holiday" });
});

const LW = [
  { start: "2026-11-14", end: "2026-11-16", days: 3, holiday: "Children's Day" },
  { start: "2026-12-25", end: "2026-12-27", days: 3, holiday: "Christmas" },
  { start: "2027-01-23", end: "2027-01-26", days: 4, holiday: "Republic Day", leave: 1 },
  { start: "2027-03-20", end: "2027-03-23", days: 4, holiday: "Holi · Ram Navami", leave: 1 },
  { start: "2027-04-02", end: "2027-04-04", days: 3, holiday: "Good Friday" },
];

test("chips: this weekend first, then upcoming long weekends", () => {
  // Thursday 10 Dec 2026
  const chips = weekendChips(LW, "2026-12-10");
  assert.deepEqual(chips[0], { key: "weekend", label: "This weekend", date: "2026-12-12", end: "2026-12-13", leave: 0 });
  assert.deepEqual(chips.slice(1).map((c) => c.label), ["Christmas weekend", "Republic Day weekend", "Holi weekend"]);
  assert.equal(chips[1].date, "2026-12-25");
  assert.equal(chips[1].end, "2026-12-27");
  assert.deepEqual(chips.map((c) => c.leave), [0, 0, 1, 1]);
});

test("leave days read as a short note", () => {
  assert.equal(leaveLabel(0), "");
  assert.equal(leaveLabel(1), "take 1 day off");
  assert.equal(leaveLabel(2), "take 2 days off");
});

test("on a Saturday this weekend starts today; on Sunday it is next weekend", () => {
  assert.deepEqual(weekendChips([], "2026-12-12")[0], { key: "weekend", label: "This weekend", date: "2026-12-12", end: "2026-12-13", leave: 0 });
  assert.deepEqual(weekendChips([], "2026-12-13")[0], { key: "weekend", label: "Next weekend", date: "2026-12-19", end: "2026-12-20", leave: 0 });
});

test("a long weekend already under way starts today", () => {
  const chips = weekendChips(LW, "2026-12-26");
  const xmas = chips.find((c) => c.key === "2026-12-25");
  assert.equal(xmas.date, "2026-12-26");
  assert.equal(xmas.end, "2026-12-27");
});

test("a long weekend that covers this weekend replaces it", () => {
  const chips = weekendChips(LW, "2026-12-24");
  assert.equal(chips[0].label, "Christmas weekend");
  assert.equal(chips.filter((c) => c.key === "weekend").length, 0);
});

test("missing long weekends still give this weekend", () => {
  assert.equal(weekendChips(undefined, "2026-12-10").length, 1);
});
