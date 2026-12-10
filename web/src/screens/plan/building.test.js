import test from "node:test";
import assert from "node:assert/strict";
import { checklist, planDepth, stepsBack, dayOneRows } from "./building.js";

const DATA = {
  places: {
    a: { id: "a", name: "City Palace", minutes: 120, indoor: true, opens: 570 },
    b: { id: "b", name: "Bagore ki Haveli", minutes: 60, indoor: true, opens: 600 },
    c: { id: "c", name: "Lake Pichola", minutes: 60, indoor: false, opens: 540 },
  },
};
const TRIP = {
  id: "t1", mode: "Auto",
  days: [
    [{ id: "a", arrival: 570, end: 690 }, { id: "b", arrival: 720, end: 780 }, { id: "c", arrival: 1060, end: 1120 }],
    [{ id: "b", arrival: 600, end: 660 }],
  ],
};
const DRAFT = { interests: ["Heritage", "Food", "Craft"] };

test("checklist reads from the built trip", () => {
  const c = checklist(TRIP, DRAFT, DATA);
  assert.equal(c.length, 4);
  assert.equal(c[0].done, "Picked 4 places for heritage, food and craft");
  assert.equal(c[1].done, "Fitted in Lake Pichola");
  assert.equal(c[1].em, "5:40 pm");
  assert.equal(c[2].done, "Checked City Palace opening hours");
  assert.equal(c[3].done, "Planned auto rides between stops");
});

test("checklist has sensible words before the trip arrives", () => {
  const c = checklist(null, DRAFT, DATA);
  assert.equal(c[0].run, "Picking places for heritage, food and craft");
  assert.equal(c[2].run, "Checking opening hours");
  assert.ok(c.every((x) => x.run && x.done));
});

test("an empty day still reads well", () => {
  const c = checklist({ id: "t", mode: "Walk", days: [[]] }, { interests: [] }, DATA);
  assert.equal(c[0].done, "Looked through every place for a bit of everything");
  assert.equal(c[3].done, "Planned walking routes between stops");
});

test("day one rows: time, length and indoor", () => {
  assert.deepEqual(dayOneRows(TRIP, DATA, 2), [
    { id: "a", place: DATA.places.a, name: "City Palace", meta: "9:30 am · 2 h · indoor" },
    { id: "b", place: DATA.places.b, name: "Bagore ki Haveli", meta: "12:00 pm · 1 h · indoor" },
  ]);
  assert.deepEqual(dayOneRows(null, DATA), []);
});

test("plan depth counts the plan routes at the top of the nav stack", () => {
  assert.equal(planDepth(["home", "plan", "plan/when", "plan/who"]), 3);
  assert.equal(planDepth(["home"]), 0);
  assert.equal(planDepth(["plan/when"]), 1);
  assert.equal(planDepth([]), 0);
});

test("steps back to a route inside the plan block only", () => {
  const s = ["home", "plan", "plan/when", "plan/who", "plan/vibe", "plan/budget", "plan/building"];
  assert.equal(stepsBack(s, "plan/when"), 4);
  assert.equal(stepsBack(s, "plan"), 5);
  assert.equal(stepsBack(s, "plan/building"), 0);
  assert.equal(stepsBack(s, "home"), -1);
  assert.equal(stepsBack(["plan/building"], "plan/when"), -1);
});
