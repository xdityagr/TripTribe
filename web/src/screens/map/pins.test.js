import test from "node:test";
import assert from "node:assert/strict";
import { countLabel, groupLook, opensNow } from "./pins.js";

const cafe = (id) => ({ id, kind: "cafes", icon: "cup", color: "#8b5e3c" });
const food = (id) => ({ id, kind: "food", icon: "bowl", color: "#d97706" });

test("a group looks like a pin of its most common kind", () => {
  assert.deepEqual(groupLook([food(1), cafe(2), cafe(3)]), { kind: "cafes", icon: "cup", color: "#8b5e3c" });
  assert.deepEqual(groupLook([cafe(1), cafe(2)]), { kind: "cafes", icon: "cup", color: "#8b5e3c" });
});

test("on a tie the kind seen first wins (the group's leader)", () => {
  assert.equal(groupLook([food(1), cafe(2), cafe(3), food(4)]).kind, "food");
  assert.equal(groupLook([cafe(1), food(2)]).kind, "cafes");
});

test("within a kind, the first member's icon stands for it (a fort for heritage sights)", () => {
  const fort = { id: 1, kind: "sights", icon: "fort", color: "#7048e8" };
  const scroll = { id: 2, kind: "sights", icon: "scroll", color: "#7048e8" };
  assert.equal(groupLook([fort, scroll, food(3)]).icon, "fort");
});

test("places with no layer count as one kind; an empty group still has a look", () => {
  const city = (id) => ({ id, kind: null, icon: "city", color: "#4d5260" });
  assert.deepEqual(groupLook([city(1), city(2), food(3)]), { kind: null, icon: "city", color: "#4d5260" });
  assert.deepEqual(groupLook([]), { kind: null, icon: "pin", color: null });
});

test("the count badge", () => {
  assert.equal(countLabel(2), "2");
  assert.equal(countLabel(99), "99");
  assert.equal(countLabel(140), "99+");
});

test("open now: a green dot on cafés and food places open right now, and on nothing else", () => {
  assert.equal(opensNow({ kind: "cafes", openNow: true }), true);
  assert.equal(opensNow({ kind: "food", openNow: true }), true);
  assert.equal(opensNow({ kind: "food", openNow: false }), false);
  assert.equal(opensNow({ kind: "food", openNow: null }), false);
  assert.equal(opensNow({ kind: "sights", openNow: true }), false);
  assert.equal(opensNow(null), false);
});
