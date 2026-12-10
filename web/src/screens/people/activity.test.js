import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toMs, timeAgo, targetOf, activityText, activityIcon, activityActions, activityRoute, groupActivity, unreadCount, KNOWN_KINDS,
} from "./activity.js";

const NOW = Date.parse("2026-12-10T12:00:00Z");

test("toMs reads ISO, seconds and milliseconds", () => {
  assert.equal(toMs("2026-12-10T12:00:00Z"), NOW);
  assert.equal(toMs(NOW / 1000), NOW);
  assert.equal(toMs(NOW), NOW);
  assert.equal(toMs(String(NOW / 1000)), NOW);
  assert.ok(Number.isNaN(toMs(null)));
});

test("timeAgo is short and calm", () => {
  assert.equal(timeAgo(NOW - 20e3, NOW), "now");
  assert.equal(timeAgo(NOW - 5 * 60e3, NOW), "5m");
  assert.equal(timeAgo(NOW - 3 * 3600e3, NOW), "3h");
  assert.equal(timeAgo(NOW - 2 * 86400e3, NOW), "2d");
  assert.equal(timeAgo(Date.parse("2026-11-20T10:00:00"), NOW), "20 Nov");
  assert.equal(timeAgo(Date.parse("2025-11-20T10:00:00"), NOW), "20 Nov 2025");
  assert.equal(timeAgo("garbage", NOW), "");
  assert.equal(timeAgo(NOW + 60e3, NOW), "now");
});

test("targetOf accepts ids or objects", () => {
  assert.equal(targetOf({ kind: "like", target: "p1" }).post, "p1");
  assert.equal(targetOf({ kind: "comment", target: { id: "p2", text: "Lovely" } }).post, "p2");
  assert.equal(targetOf({ kind: "comment", target: { post: "p3", text: "Lovely" } }).text, "Lovely");
  const inv = targetOf({ kind: "trip_invite", target: { invite: "i1", trip: "t1", city: "Udaipur" } });
  assert.deepEqual([inv.invite, inv.trip, inv.city], ["i1", "t1", "Udaipur"]);
  assert.equal(targetOf({ kind: "trip_invite", target: { id: "i2" } }).invite, "i2");
  assert.equal(targetOf({ kind: "trip_invite", invite: "i3", target: {} }).invite, "i3");
  assert.equal(targetOf({ kind: "tribe_request", target: null }).post, null);
});

test("every kind has a sentence and an icon", () => {
  for (const kind of KNOWN_KINDS) {
    assert.ok(activityText({ kind, target: {} }).length > 3, kind);
    assert.notEqual(activityIcon({ kind }), "bell", kind);
  }
  assert.equal(activityText({ kind: "trip_invite", target: { city: "Kochi" } }), "invited you on a trip to Kochi.");
  assert.match(activityText({ kind: "comment", target: { text: "x".repeat(200) } }), /…”$/);
  assert.equal(activityText({ kind: "mystery" }), "has an update for you.");
});

test("activityActions only for open requests and invites", () => {
  assert.equal(activityActions({ kind: "tribe_request" }), "tribe");
  assert.equal(activityActions({ kind: "tribe_request", state: "accepted" }), null);
  assert.equal(activityActions({ kind: "trip_invite", target: { invite: "i" } }), "invite");
  assert.equal(activityActions({ kind: "trip_invite", target: {} }), null);
  assert.equal(activityActions({ kind: "like", target: "p" }), null);
});

test("activityRoute opens the right place", () => {
  const actor = { username: "kiran" };
  assert.equal(activityRoute({ kind: "like", actor, target: "p1" }), "post/p1");
  assert.equal(activityRoute({ kind: "comment", actor, target: { post: "p1" } }), "post/p1");
  assert.equal(activityRoute({ kind: "join_request", actor, target: {} }), "community");
  assert.equal(activityRoute({ kind: "tribe_request", actor }), "user/kiran");
  assert.equal(activityRoute({ kind: "tribe_accept", actor }), "user/kiran");
  assert.equal(activityRoute({ kind: "trip_accept", actor, target: { trip: "t1" } }), "trip/t1/people");
  assert.equal(activityRoute({ kind: "trip_invite", actor, target: { trip: "t1", invite: "i" } }), "user/kiran");
  assert.equal(activityRoute({ kind: "trip_invite", actor, state: "accepted", target: { trip: "t1", invite: "i" } }), "trip/t1");
});

test("groupActivity splits new from earlier, newest first", () => {
  const items = [
    { id: 1, read: true, at: NOW - 5000 },
    { id: 2, read: false, at: NOW - 9000 },
    { id: 3, read: false, at: NOW - 1000 },
    { id: 4, read: true, at: NOW - 100 },
    { read: false },
  ];
  const g = groupActivity(items);
  assert.deepEqual(g.map((x) => x.key), ["new", "earlier"]);
  assert.deepEqual(g[0].items.map((x) => x.id), [3, 2]);
  assert.deepEqual(g[1].items.map((x) => x.id), [4, 1]);
  assert.deepEqual(groupActivity([{ id: 1, read: true, at: 1 }]).map((x) => x.key), ["earlier"]);
  assert.deepEqual(groupActivity(null), []);
  assert.equal(unreadCount(items), 3);
});
