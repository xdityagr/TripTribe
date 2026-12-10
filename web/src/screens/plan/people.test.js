import test from "node:test";
import assert from "node:assert/strict";
import { organiserName, members, nameProblem, setGroup, setCount, whoLabel, keepNames, groupFor } from "./people.js";

test("the organiser is the profile name, or You", () => {
  assert.equal(organiserName({ name: "Aanya" }), "Aanya");
  assert.equal(organiserName({ name: "  " }), "You");
  assert.equal(organiserName(null), "You");
});

test("members: organiser first, then Friend 2, Friend 3 until named", () => {
  assert.deepEqual(members("Aanya", 1, {}), ["Aanya"]);
  assert.deepEqual(members("Aanya", 4, { 2: "Meera" }), ["Aanya", "Friend 2", "Meera", "Friend 4"]);
  assert.deepEqual(members("Aanya", 2, { 1: "  Rahul " }), ["Aanya", "Rahul"]);
});

test("members stay distinct even if a name collides with a default", () => {
  const list = members("Aanya", 3, { 1: "Friend 3" });
  assert.equal(new Set(list.map((n) => n.toLowerCase())).size, 3);
  assert.deepEqual(members("You", 2, { 1: "you" }), ["You", "you 2"]);
});

test("a new name must differ from everyone else on the trip", () => {
  const list = ["Aanya", "Friend 2", "Meera"];
  assert.equal(nameProblem(list, 1, "Rahul"), "");
  assert.equal(nameProblem(list, 1, ""), "");
  assert.equal(nameProblem(list, 1, "meera"), "Meera is already on the trip.");
  assert.equal(nameProblem(list, 2, "Meera"), "");
  assert.equal(nameProblem(list, 1, "x".repeat(41)), "Keep names under 40 letters.");
});

test("picking a group sets a sensible count", () => {
  assert.deepEqual(setGroup({ group: null, count: 4 }, "Solo"), { group: "Solo", count: 1 });
  assert.deepEqual(setGroup({ group: "Solo", count: 1 }, "Couple"), { group: "Couple", count: 2 });
  assert.deepEqual(setGroup({ group: "Couple", count: 2 }, "Friends"), { group: "Friends", count: 3 });
  assert.deepEqual(setGroup({ group: "Friends", count: 6 }, "Family"), { group: "Family", count: 6 });
});

test("changing the count keeps the group honest", () => {
  assert.deepEqual(setCount({ group: "Friends", count: 2 }, 1), { group: "Solo", count: 1 });
  assert.deepEqual(setCount({ group: "Solo", count: 1 }, 2), { group: "Couple", count: 2 });
  assert.deepEqual(setCount({ group: "Couple", count: 2 }, 3), { group: "Friends", count: 3 });
  assert.deepEqual(setCount({ group: "Family", count: 3 }, 2), { group: "Family", count: 2 });
  assert.deepEqual(setCount({ group: null, count: 1 }, 4), { group: "Friends", count: 4 });
  assert.deepEqual(setCount({ group: "Friends", count: 15 }, 16), { group: "Friends", count: 15 });
});

test("group from a bare count", () => {
  assert.equal(groupFor(1), "Solo");
  assert.equal(groupFor(2), "Couple");
  assert.equal(groupFor(5), "Friends");
});

test("names beyond the count are dropped", () => {
  assert.deepEqual(keepNames({ 1: "Rahul", 3: "Meera" }, 3), { 1: "Rahul" });
});

test("who reads naturally on the ticket", () => {
  assert.equal(whoLabel("Solo", 1), "Just you");
  assert.equal(whoLabel("Couple", 2), "Two of you");
  assert.equal(whoLabel("Friends", 4), "4 friends");
  assert.equal(whoLabel("Family", 5), "Family of 5");
  assert.equal(whoLabel(null, 1), "");
});
