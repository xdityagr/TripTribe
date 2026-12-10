import { test } from "node:test";
import assert from "node:assert/strict";
import { inviteRows, onTrip, inviteState, inviteSummary, inviteLine } from "./people-invites.js";

const trip = {
  invites: [
    { id: "i1", username: "kiran", name: "Kiran", status: "accepted", at: "2026-12-09T10:00:00Z" },
    { id: "i2", user: { username: "maya", name: "Maya" }, status: "pending", at: "2026-12-08T10:00:00Z" },
    { id: "i3", username: "dev", status: "declined", at: 1765300000 },
    { id: "i4" },
  ],
  people: [{ username: "rahul" }, "aanya"],
};

test("inviteRows normalises, merges local sends and orders waiting first", () => {
  const rows = inviteRows(trip, [{ username: "zoe", name: "Zoe", at: Date.parse("2026-12-10T10:00:00Z") }, { username: "maya", status: "pending" }]);
  assert.deepEqual(rows.map((r) => r.username), ["zoe", "maya", "kiran", "dev"]);
  assert.equal(rows[1].name, "Maya");
  assert.equal(rows[1].id, "i2");
  assert.equal(rows[3].name, "dev");
  assert.deepEqual(inviteRows(null), []);
});

test("onTrip reads people as objects or names", () => {
  assert.deepEqual([...onTrip(trip)].sort(), ["aanya", "rahul"]);
  assert.equal(onTrip({}).size, 0);
});

test("inviteState for the add sheet", () => {
  const rows = inviteRows(trip);
  assert.equal(inviteState({ username: "rahul" }, rows, trip), "joined");
  assert.equal(inviteState({ username: "kiran" }, rows, trip), "joined");
  assert.equal(inviteState({ username: "maya" }, rows, trip), "pending");
  assert.equal(inviteState({ username: "dev" }, rows, trip), "declined");
  assert.equal(inviteState({ username: "new" }, rows, trip), "invite");
  assert.equal(inviteState({ username: "me" }, rows, trip, "me"), "self");
});

test("inviteSummary", () => {
  assert.equal(inviteSummary(inviteRows(trip)), "1 waiting · 1 joined");
  assert.equal(inviteSummary([]), "");
});

test("inviteLine says how long an invite has waited", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  assert.equal(inviteLine({ username: "maya", status: "pending", at: now - 20000 }, now), "@maya · sent just now");
  assert.equal(inviteLine({ username: "maya", status: "pending", at: now - 5 * 60000 }, now), "@maya · sent 5m ago");
  assert.equal(inviteLine({ username: "maya", status: "pending", at: "2026-12-10T09:00:00Z" }, now), "@maya · sent 3h ago");
  assert.equal(inviteLine({ username: "maya", status: "pending", at: (now - 2 * 86400000) / 1000 }, now), "@maya · sent 2d ago");
  assert.equal(inviteLine({ username: "maya", status: "pending", at: "2026-11-20T09:00:00Z" }, now), "@maya · sent 20 Nov");
  assert.equal(inviteLine({ username: "maya", status: "pending" }, now), "@maya");
  assert.equal(inviteLine({ username: "dev", status: "declined", at: now }, now), "@dev · said not this time");
  assert.equal(inviteLine({ username: "kiran", status: "accepted" }, now), "@kiran · on the trip");
});
