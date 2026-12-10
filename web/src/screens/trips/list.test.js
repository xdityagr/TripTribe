import test from "node:test";
import assert from "node:assert/strict";
import { splitTrips, tripEnd, whenLabel, untilLabel, memoryRoute } from "./list.js";

test("a memory opens its shared story, or the journal when there is none", () => {
  assert.equal(memoryRoute({ id: "a", story: "k1" }), "story/k1");
  assert.equal(memoryRoute({ id: "a", story: null }), "trip/a/journal");
  assert.equal(memoryRoute({ id: "a" }), "trip/a/journal");
});

const T = "2026-12-10";
const trips = [
  { id: "goa", date: "2026-12-13", duration: 3 },
  { id: "jaipur", date: "2026-10-02", duration: 3 },
  { id: "udaipur", date: "2026-12-25", duration: 3 },
  { id: "now", date: "2026-12-09", duration: 2 },
  { id: "mysuru", date: "2026-05-16", duration: 2 },
  { id: "delhi", date: "2026-08-14", duration: 2 },
  { id: "broken", date: "", duration: 2 },
];

test("trip end is inclusive", () => {
  assert.equal(tripEnd({ date: "2026-12-30", duration: 3 }), "2027-01-01");
  assert.equal(tripEnd({ date: "2026-12-30", duration: 1 }), "2026-12-30");
});

test("upcoming is soonest first with the trip under way leading; past is most recent first", () => {
  const { upcoming, past } = splitTrips(trips, T);
  assert.deepEqual(upcoming.map((t) => t.id), ["now", "goa", "udaipur"]);
  assert.deepEqual(past.map((t) => t.id), ["jaipur", "delhi", "mysuru"]);
});

test("a trip ending today is still upcoming; one that ended yesterday is a memory", () => {
  const { upcoming, past } = splitTrips([{ id: "a", date: "2026-12-08", duration: 3 }, { id: "b", date: "2026-12-08", duration: 2 }], T);
  assert.deepEqual(upcoming.map((t) => t.id), ["a"]);
  assert.deepEqual(past.map((t) => t.id), ["b"]);
});

test("empty and missing lists", () => {
  assert.deepEqual(splitTrips(undefined, T), { upcoming: [], past: [] });
});

test("when labels", () => {
  assert.deepEqual(whenLabel({ date: "2026-12-14", duration: 3 }, T), { text: "In 4 days", live: false });
  assert.deepEqual(whenLabel({ date: "2026-12-11", duration: 3 }, T), { text: "Tomorrow", live: false });
  assert.deepEqual(whenLabel({ date: "2026-12-10", duration: 3 }, T), { text: "Starts today", live: true });
  assert.deepEqual(whenLabel({ date: "2026-12-09", duration: 3 }, T), { text: "Day 2 of 3", live: true });
  assert.deepEqual(whenLabel({ date: "2026-12-01", duration: 3 }, T), { text: "Ended", live: false });
  assert.equal(untilLabel({ date: "2026-12-25" }, T), "in 15 days");
  assert.equal(untilLabel({ date: "2026-12-11" }, T), "tomorrow");
});
