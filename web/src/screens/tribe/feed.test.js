import test from "node:test";
import assert from "node:assert/strict";
import { kindOf, sections, monthLabel, dateBlock, accepted, pending, joinState, tipFor, steps, draftErrors, payload } from "./feed.js";

const today = "2026-12-10";
const posts = [
  { id: "1", kind: "Join a day", date: "2026-12-28" },
  { id: "2", kind: "Join a day", date: "2026-12-20" },
  { id: "3", kind: "Join a day", date: "2026-12-01" },
  { id: "4", kind: "Join a day", date: "2026-12-01", mine: true },
  { id: "5", kind: "Hidden gem", date: "2026-11-02", place: "udaipur-3" },
  { id: "6", kind: "Travel story", date: "2026-12-05", place: "udaipur-3" },
  { id: "7", kind: "Carpool", date: "2026-12-22" },
];

test("feed sections: past dated posts hidden unless yours, soonest first", () => {
  const s = sections(posts, today);
  assert.deepEqual(s.map((x) => x.key), ["join", "stories", "company"]);
  assert.deepEqual(s[0].posts.map((p) => p.id), ["4", "2", "1"]);
  assert.deepEqual(s[1].posts.map((p) => p.id), ["5", "6"]);
  assert.deepEqual(sections([], today), []);
});

test("date block and month", () => {
  assert.deepEqual(dateBlock("2026-12-25"), { mon: "DEC", day: "25", wd: "Fri" });
  assert.equal(monthLabel("2026-03-04"), "Mar 2026");
});

test("requests: accepted count, pending list, join state", () => {
  const p = { applicants: [{ status: "Accepted" }, { status: "Requested", key: "k" }, { status: "Declined" }] };
  assert.equal(accepted(p), 1);
  assert.deepEqual(pending(p), [{ status: "Requested", key: "k" }]);
  assert.equal(joinState({ kind: "Join a day" }).label, "Join");
  assert.equal(joinState({ kind: "Carpool" }).label, "Ask for a seat");
  assert.deepEqual(joinState({ status: "Requested" }), { label: "Requested", done: true, tone: "wait" });
  assert.equal(joinState({ status: "Accepted" }).label, "You're in");
});

test("tip for a place: a gem or story linked to it", () => {
  assert.equal(tipFor(posts, "udaipur-3").id, "5");
  assert.equal(tipFor(posts, "udaipur-9"), null);
  assert.equal(tipFor([{ kind: "Join a day", place: "x" }], "x"), null);
});

test("composer steps and checks", () => {
  assert.deepEqual(steps("Join a day"), ["kind", "when", "details", "review"]);
  assert.deepEqual(steps("Hidden gem"), ["kind", "where", "details", "review"]);
  assert.equal(kindOf("nope").kind, "Join a day");
  assert.deepEqual(Object.keys(draftErrors({ kind: "Hidden gem", title: "", text: "x" })), ["title", "place"]);
  assert.deepEqual(draftErrors({ kind: "Join a day", title: "t", text: "x", date: "2026-12-20" }), {});
  assert.ok(draftErrors({ kind: "Join a day", title: "t", text: "x" }).date);
});

test("payload: undated kinds post today; only joinable kinds carry capacity", () => {
  const gem = payload({ kind: "Hidden gem", city: "Udaipur", title: " A ", text: " B ", place: "p", capacity: 4, date: "2027-01-01" }, today);
  assert.deepEqual(gem, { city: "Udaipur", kind: "Hidden gem", title: "A", text: "B", date: today, capacity: 1, place: "p" });
  const day = payload({ kind: "Join a day", city: "Udaipur", title: "A", text: "B", capacity: 4, date: "2027-01-01" }, today);
  assert.equal(day.date, "2027-01-01");
  assert.equal(day.capacity, 4);
  assert.equal("place" in day, false);
});
