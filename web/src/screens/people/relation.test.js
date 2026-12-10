import { test } from "node:test";
import assert from "node:assert/strict";
import {
  relationOf, relationButton, relationNote, relationAfter, opMessage, personLine, rankPeople, tribeLists, applyTribeOp,
  sharedLine,
} from "./relation.js";

test("relationOf falls back to none", () => {
  assert.equal(relationOf("tribe"), "tribe");
  assert.equal(relationOf("friend"), "none");
  assert.equal(relationOf(undefined), "none");
});

test("relation buttons and notes", () => {
  assert.equal(relationButton("none").op, "request");
  assert.equal(relationButton("incoming").op, "accept");
  assert.equal(relationButton("requested").op, "cancel");
  assert.equal(relationButton("tribe").op, null);
  assert.equal(relationButton("weird").label, "Add to tribe");
  assert.equal(relationNote("incoming"), "Wants you in their tribe");
  assert.equal(relationNote("none"), null);
});

test("relationAfter follows each op", () => {
  assert.equal(relationAfter("none", "request"), "requested");
  assert.equal(relationAfter("requested", "cancel"), "none");
  assert.equal(relationAfter("incoming", "accept"), "tribe");
  assert.equal(relationAfter("incoming", "decline"), "none");
  assert.equal(relationAfter("tribe", "remove"), "none");
  assert.equal(relationAfter("tribe", "nope"), "tribe");
});

test("opMessage uses the first name", () => {
  assert.equal(opMessage("request", "Kiran Rao"), "Request sent to Kiran");
  assert.equal(opMessage("accept", "Rahul"), "Rahul is in your tribe");
  assert.equal(opMessage("x"), "Done");
});

test("personLine", () => {
  assert.equal(personLine({ username: "kiran", home: "Jaipur" }), "@kiran · Jaipur");
  assert.equal(personLine({ username: "kiran" }), "@kiran");
  assert.equal(personLine(null), "");
});

test("rankPeople puts exact and prefix matches first, then people you know", () => {
  const list = [
    { username: "maya", name: "Maya Kiran", relation: "none" },
    { username: "kiran.r", name: "Kiran Rao", relation: "none" },
    { username: "kiran", name: "Kiran Shah", relation: "none" },
    { username: "kirana", name: "Asha", relation: "tribe" },
    { username: "kk", name: "Kiran K", relation: "tribe" },
    { name: "no username" },
  ];
  const r = rankPeople(list, "@kiran").map((p) => p.username);
  assert.deepEqual(r, ["kiran", "kirana", "kiran.r", "kk", "maya"]);
});

test("tribeLists cleans the lists and dedupes suggestions", () => {
  const t = tribeLists({
    members: [{ username: "a", name: "A" }],
    incoming: [{ username: "b", name: "B" }],
    outgoing: [{ username: "c", name: "C" }],
    suggested: [{ username: "a" }, { username: "d", name: "D" }, { username: "e", relation: "self" }, null],
  });
  assert.equal(t.members[0].relation, "tribe");
  assert.equal(t.incoming[0].relation, "incoming");
  assert.equal(t.outgoing[0].relation, "requested");
  assert.deepEqual(t.suggested.map((p) => p.username), ["d", "e"]);
  assert.equal(t.suggested[1].relation, "none");
  assert.deepEqual(tribeLists(undefined), { members: [], incoming: [], outgoing: [], suggested: [] });
});

test("applyTribeOp moves a person between lists", () => {
  const lists = tribeLists({
    members: [{ username: "a" }],
    incoming: [{ username: "b" }],
    outgoing: [],
    suggested: [{ username: "d" }],
  });
  const accepted = applyTribeOp(lists, lists.incoming[0], "accept");
  assert.deepEqual(accepted.members.map((p) => p.username), ["b", "a"]);
  assert.equal(accepted.incoming.length, 0);

  const asked = applyTribeOp(lists, lists.suggested[0], "request");
  assert.equal(asked.outgoing[0].username, "d");
  assert.equal(asked.outgoing[0].relation, "requested");
  assert.equal(asked.suggested.length, 0);

  const removed = applyTribeOp(lists, lists.members[0], "remove");
  assert.equal(removed.members.length, 0);

  const declined = applyTribeOp(lists, lists.incoming[0], "decline");
  assert.equal(declined.incoming.length, 0);
  assert.equal(declined.members.length, 1);
});

test("sharedLine counts trips together", () => {
  assert.equal(sharedLine({ username: "sana", home: "Pune", trips: 2 }), "@sana · 2 trips together");
  assert.equal(sharedLine({ username: "sana", trips: 1 }), "@sana · 1 trip together");
  assert.equal(sharedLine({ username: "sana", home: "Pune" }), "@sana · Pune");
});
