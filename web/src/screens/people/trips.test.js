import { test } from "node:test";
import assert from "node:assert/strict";
import { openTrips } from "./trips.js";

test("openTrips keeps trips that haven't ended, soonest first", () => {
  const trips = [
    { id: "a", date: "2026-12-25", duration: 3 },
    { id: "b", date: "2026-12-08", duration: 3 }, // ends 10 Dec: still on
    { id: "c", date: "2026-12-01", duration: 2 }, // ended
    { id: "d" },
    { id: "e", date: "2026-12-12", duration: 1 },
    null,
  ];
  assert.deepEqual(openTrips(trips, "2026-12-10").map((t) => t.id), ["b", "e", "a", "d"]);
  assert.deepEqual(openTrips(null, "2026-12-10"), []);
});
