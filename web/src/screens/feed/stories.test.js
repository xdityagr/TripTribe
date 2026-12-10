import test from "node:test";
import assert from "node:assert/strict";
import { readStory, storyBubbles, markSeen, storyTrips, latestShared } from "./stories.js";

test("readStory takes key or id, the author, a cover", () => {
  const s = readStory({ key: "k1", city: "Udaipur", title: "Lakes", author: { username: "meera", name: "Meera" }, cover: { url: "/c.webp", thumb: "/t.webp" } });
  assert.deepEqual([s.key, s.city, s.author.name, s.author.username, s.cover.thumb], ["k1", "Udaipur", "Meera", "meera", "/t.webp"]);
  assert.equal(readStory({ id: 5, name: "Kabir" }).author.name, "Kabir");
  assert.equal(readStory({ id: 5 }).cover, null);
  assert.equal(readStory({}), null);
  assert.equal(readStory(null), null);
});

test("storyBubbles: one per story, yours left out, unseen first", () => {
  const tribe = [{ key: "a" }, { key: "b" }, { key: "m", mine: true }];
  const city = [{ key: "b" }, { key: "c" }, { title: "no key" }];
  const out = storyBubbles([tribe, city], ["a"]);
  assert.deepEqual(out.map((s) => [s.key, s.seen]), [["b", false], ["c", false], ["a", true]]);
  assert.deepEqual(storyBubbles([null, undefined]), []);
});

test("markSeen moves a key to the end and caps the list", () => {
  assert.deepEqual(markSeen(["a", "b"], "a"), ["b", "a"]);
  assert.deepEqual(markSeen(["a", "b", "c"], "d", 3), ["b", "c", "d"]);
  assert.deepEqual(markSeen(null, "x"), ["x"]);
});

test("storyTrips: newest first, shared, yours to share, or the organiser's", () => {
  const trips = [
    { id: "1", date: "2026-10-01", owner: true },
    { id: "2", date: "2026-12-01", owner: true, story: "s2" },
    { id: "3", date: "2026-11-01", owner: false },
  ];
  assert.deepEqual(storyTrips(trips).map((t) => [t.id, t.state]), [["2", "shared"], ["3", "locked"], ["1", "share"]]);
  assert.equal(latestShared(trips).id, "2");
  assert.equal(latestShared([{ id: "1", date: "2026-01-01" }]), null);
  assert.deepEqual(storyTrips(), []);
});
