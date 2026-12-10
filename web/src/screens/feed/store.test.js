import test from "node:test";
import assert from "node:assert/strict";
import { feedKey, cachedFeed, saveFeed, patchCached, dropCached, forgetFeeds, askFocus, takeFocus } from "./store.js";

test("feedKey: one feed per city, one for your tribe", () => {
  assert.equal(feedKey("city", "Udaipur"), "city:Udaipur");
  assert.equal(feedKey("tribe", "Udaipur"), "tribe");
});

test("cached feeds come back while fresh and take patches", () => {
  forgetFeeds();
  const state = { loaded: true, posts: [{ id: "1", likes: 1 }, { id: "2", likes: 0 }], cursor: "c", loading: true };
  saveFeed("city:Udaipur", state, 1000);
  saveFeed("tribe", { loaded: false, posts: [] }, 1000);
  assert.equal(cachedFeed("tribe", 1000), null);
  const hit = cachedFeed("city:Udaipur", 2000);
  assert.equal(hit.loading, false);
  assert.equal(hit.cursor, "c");
  assert.equal(cachedFeed("city:Udaipur", 1000 + 3 * 60 * 1000 + 1), null);
  patchCached("1", (p) => ({ likes: p.likes + 1 }));
  assert.equal(cachedFeed("city:Udaipur", 2000).posts[0].likes, 2);
  dropCached("2");
  assert.deepEqual(cachedFeed("city:Udaipur", 2000).posts.map((p) => p.id), ["1"]);
});

test("askFocus is taken once, for that post only", () => {
  askFocus("7");
  assert.equal(takeFocus("8"), false);
  askFocus("7");
  assert.equal(takeFocus("7"), true);
  assert.equal(takeFocus("7"), false);
});
