import test from "node:test";
import assert from "node:assert/strict";
import {
  readPost, readPage, readPhoto, feedPath, mergePosts, visiblePosts, feedReducer, EMPTY_FEED, withLike, settleLike,
  likeTracker, postedAt, timeAgo, timeAgoLong, canDelete, readPostReply, postUrl, tripSnapshot, postContext,
  isPhotoPost, isTripPost, ownTrip,
} from "./posts.js";

test("ownTrip: by id when the snapshot has one, else your own post matched by city, title and length", () => {
  const trips = [
    { id: "a", city: "Udaipur", title: "Udaipur journal", duration: 2 },
    { id: "b", city: "Udaipur", title: "Udaipur journal", duration: 3 },
    { id: "c", city: "Goa", title: "Goa journal", duration: 3 },
  ];
  const snap = (x) => tripSnapshot({ kind: "trip", trip: x });
  assert.equal(ownTrip(snap({ id: "c", city: "Goa", days: 3 }), { mine: false }, trips).id, "c");
  assert.equal(ownTrip(snap({ id: "zz", city: "Goa", days: 3 }), { mine: true }, trips), null);
  // The real snapshot has no id: match your own post, never someone else's.
  const real = snap({ city: "Udaipur", title: "Udaipur journal", days: 2, stops: ["udaipur-1"] });
  assert.equal(ownTrip(real, { mine: true }, trips).id, "a");
  assert.equal(ownTrip(real, { mine: false }, trips), null);
  // Two of yours fit: don't guess.
  assert.equal(ownTrip(real, { mine: true }, [...trips, { id: "d", city: "Udaipur", title: "Udaipur journal", duration: 2 }]), null);
  assert.equal(ownTrip(real, { mine: true }, undefined), null);
});

test("readPost fills every social field, legacy posts included", () => {
  const legacy = readPost({ id: 7, kind: "Join a day", host: "Meera", title: "Walk" });
  assert.equal(legacy.id, "7");
  assert.deepEqual(legacy.photos, []);
  assert.equal(legacy.likes, 0);
  assert.equal(legacy.liked, false);
  assert.equal(legacy.comments, 0);
  assert.deepEqual(legacy.author, { username: null, name: "Meera", avatar: null });
  assert.equal(legacy.visibility, "city");

  const p = readPost({
    id: "a", kind: "photo", likes: "12", liked: true, comments: [{}, {}], visibility: "tribe",
    author: { username: "aanya", name: "Aanya Rao", avatar: "/media/a.webp" },
    photos: [{ url: "/m/1.webp", thumb: "/m/1t.webp", w: 1600, h: 1200 }, "/m/2.webp", null, {}],
  });
  assert.equal(p.likes, 12);
  assert.equal(p.comments, 2);
  assert.equal(p.visibility, "tribe");
  assert.equal(p.author.username, "aanya");
  assert.equal(p.photos.length, 2);
  assert.deepEqual(p.photos[1], { id: null, url: "/m/2.webp", thumb: "/m/2.webp", w: 0, h: 0 });
  assert.equal(readPost({ id: 1, photos: Array(9).fill("/x.webp") }).photos.length, 6);
  assert.equal(readPhoto({ src: "/s.webp", width: 10, height: 5 }).w, 10);
});

test("kinds are matched without caring about case", () => {
  assert.ok(isPhotoPost({ kind: "Photo" }));
  assert.ok(isTripPost({ kind: "trip" }));
  assert.ok(!isPhotoPost({ kind: "Hidden gem" }));
});

test("readPage takes {posts, cursor}, other cursor names, or a bare list", () => {
  assert.deepEqual(readPage({ posts: [{ id: 1 }], cursor: "c2" }).cursor, "c2");
  assert.equal(readPage({ items: [{ id: 1 }], next: 9 }).cursor, "9");
  assert.equal(readPage({ posts: [], next_cursor: null }).cursor, null);
  const bare = readPage([{ id: 1 }, { id: 2 }]);
  assert.equal(bare.posts.length, 2);
  assert.equal(bare.cursor, null);
  assert.deepEqual(readPage(null), { posts: [], cursor: null });
});

test("feedPath: city scope carries the city, tribe scope doesn't", () => {
  assert.equal(feedPath({ scope: "city", city: "Udaipur" }), "feed?scope=city&city=Udaipur");
  assert.equal(feedPath({ scope: "tribe", city: "Udaipur", cursor: "x y" }), "feed?scope=tribe&cursor=x+y");
  assert.equal(feedPath({ city: "Navi Mumbai" }), "feed?scope=city&city=Navi+Mumbai");
});

test("mergePosts appends new posts once and refreshes ones already shown", () => {
  const a = [{ id: "1", v: 1 }, { id: "2", v: 1 }];
  const b = [{ id: "2", v: 2 }, { id: "3", v: 1 }];
  assert.deepEqual(mergePosts(a, b), [{ id: "1", v: 1 }, { id: "2", v: 2 }, { id: "3", v: 1 }]);
  assert.deepEqual(mergePosts([], b), b);
});

test("visiblePosts hides day outs that have passed unless yours; photo and trip posts stay", () => {
  const today = "2026-12-10";
  const posts = [
    { id: "1", kind: "Join a day", date: "2026-12-01" },
    { id: "2", kind: "Join a day", date: "2026-12-01", mine: true },
    { id: "3", kind: "Carpool", date: "2026-12-12" },
    { id: "4", kind: "photo", date: "2026-11-01" },
    { id: "5", kind: "trip" },
    { id: "6", kind: "Hidden gem", date: "2025-01-01" },
  ];
  assert.deepEqual(visiblePosts(posts, today).map((p) => p.id), ["2", "3", "4", "5", "6"]);
});

test("feedReducer pages, ignores replies for another feed, patches and removes", () => {
  let s = feedReducer(EMPTY_FEED, { type: "reset", key: "city:Udaipur" });
  assert.equal(s.loading, true);
  s = feedReducer(s, { type: "page", key: "city:Udaipur", posts: [{ id: "1" }, { id: "2" }], cursor: "c", replace: true });
  assert.deepEqual([s.posts.length, s.cursor, s.done, s.loaded], [2, "c", false, true]);
  const stale = feedReducer(s, { type: "page", key: "city:Jaipur", posts: [{ id: "9" }], cursor: null });
  assert.equal(stale, s);
  s = feedReducer(s, { type: "page", key: "city:Udaipur", posts: [{ id: "2" }, { id: "3" }], cursor: null });
  assert.deepEqual(s.posts.map((p) => p.id), ["1", "2", "3"]);
  assert.equal(s.done, true);
  s = feedReducer(s, { type: "patch", id: "2", patch: (p) => ({ likes: (p.likes || 0) + 1 }) });
  assert.equal(s.posts[1].likes, 1);
  s = feedReducer(s, { type: "remove", id: "1" });
  assert.deepEqual(s.posts.map((p) => p.id), ["2", "3"]);
  s = feedReducer(s, { type: "prepend", post: { id: "3", fresh: true } });
  assert.deepEqual(s.posts.map((p) => p.id), ["3", "2"]);
  s = feedReducer(s, { type: "fail", key: "city:Udaipur", error: "Offline" });
  assert.equal(s.error, "Offline");
  const kept = { ...EMPTY_FEED, posts: [{ id: "x" }], loaded: true };
  assert.deepEqual(feedReducer(s, { type: "reset", key: "tribe", state: kept }).posts, [{ id: "x" }]);
});

test("likes: optimistic toggle, the server settles, the latest tap wins", () => {
  const p = { id: "1", likes: 4, liked: false };
  assert.deepEqual(withLike(p, true), { id: "1", likes: 5, liked: true });
  assert.equal(withLike(p, false), p);
  assert.equal(withLike({ likes: 0, liked: true }, false).likes, 0);
  assert.deepEqual(settleLike({ likes: 5, liked: true }, { likes: 9 }), { likes: 9, liked: true });
  assert.deepEqual(settleLike({ likes: 5, liked: true }, { ok: true }), { likes: 5, liked: true });
  const t = likeTracker();
  const a = t.tap("1"), b = t.tap("1");
  assert.equal(t.isLatest("1", a), false);
  assert.equal(t.isLatest("1", b), true);
  assert.equal(t.isLatest("2", 1), false);
});

test("postedAt reads seconds, ms or ISO; timeAgo reads short and long", () => {
  const now = Date.UTC(2026, 11, 10, 12, 0, 0);
  assert.equal(postedAt({ at: now / 1000 }), now);
  assert.equal(postedAt({ created_at: now }), now);
  assert.equal(postedAt({ at: "2026-12-10T12:00:00Z" }), now);
  assert.equal(postedAt({}), null);
  assert.equal(postedAt({ at: "soon" }), null);
  const ago = (ms) => timeAgo(now - ms, now, "UTC");
  assert.equal(ago(10000), "now");
  assert.equal(ago(5 * 60000), "5m");
  assert.equal(ago(3 * 3600000), "3h");
  assert.equal(ago(2 * 86400000), "2d");
  assert.equal(ago(20 * 86400000), "20 Nov");
  assert.equal(timeAgo(Date.UTC(2025, 2, 4), now, "UTC"), "4 Mar 2025");
  assert.equal(timeAgo(null, now), "");
  const long = (ms) => timeAgoLong(now - ms, now, "UTC");
  assert.equal(long(1000), "Just now");
  assert.equal(long(60000), "1 minute ago");
  assert.equal(long(2 * 3600000), "2 hours ago");
  assert.equal(long(30 * 3600000), "Yesterday");
  assert.equal(long(3 * 86400000), "3 days ago");
  assert.equal(long(20 * 86400000), "20 November");
});

test("canDelete: your own comments, or anything on your own post", () => {
  const theirs = { author: { username: "kabir" } };
  assert.equal(canDelete(theirs, { mine: false }, "aanya"), false);
  assert.equal(canDelete(theirs, { mine: true }, "aanya"), true);
  assert.equal(canDelete({ author: { username: "aanya" } }, {}, "aanya"), true);
  assert.equal(canDelete({ mine: true, author: {} }, {}, null), true);
  assert.equal(canDelete({ can_delete: false, mine: true }, { mine: true }, "aanya"), false);
  assert.equal(canDelete({ author: { username: null } }, {}, null), false);
});

test("readPostReply takes {post, comments} or a post with its comments inside", () => {
  const a = readPostReply({ post: { id: 1, comments: 5 }, comments: [{ id: 1, text: "hi", author: { name: "K" } }] });
  assert.equal(a.post.comments, 5);
  assert.equal(a.comments[0].id, "1");
  assert.equal(a.comments[0].author.name, "K");
  const b = readPostReply({ id: 2, comments: [{ id: 3, text: "x" }, { id: 4, text: "y" }] });
  assert.equal(b.post.comments, 2);
  assert.equal(b.comments.length, 2);
  assert.equal(readPostReply({ id: 3 }).comments.length, 0);
});

test("postUrl links to the post route", () => {
  assert.equal(postUrl("https://tt.app", "a b"), "https://tt.app/#post/a%20b");
});

test("tripSnapshot reads days and stops in either shape", () => {
  const places = { "u-1": { name: "City Palace" }, "u-2": { name: "Bagore ki Haveli" } };
  const a = tripSnapshot({ city: "Udaipur", trip: { city: "Udaipur", days: 3, stops: ["u-1", "u-2", "Lake walk"], cover: "/c.webp" } }, places);
  assert.deepEqual([a.days, a.stops, a.stopCount, a.cover.thumb], [3, ["City Palace", "Bagore ki Haveli", "Lake walk"], 3, "/c.webp"]);
  const b = tripSnapshot({ city: "Jaipur", snapshot: { days: [["u-1"], [{ id: "u-2" }, { name: "Chai" }]], stop_count: 9 } }, places);
  assert.deepEqual([b.city, b.days, b.stops, b.stopCount], ["Jaipur", 2, ["City Palace", "Bagore ki Haveli", "Chai"], 9]);
  const c = tripSnapshot({ city: "Goa", photos: [{ url: "/p.webp", thumb: "/t.webp" }] });
  assert.deepEqual([c.days, c.stops, c.cover.thumb], [0, [], "/t.webp"]);
});

test("postContext: place and city for photos, the trip length for trips", () => {
  const places = { "u-1": { name: "City Palace" } };
  assert.equal(postContext({ kind: "photo", city: "Udaipur", place: "u-1" }, places), "City Palace, Udaipur");
  assert.equal(postContext({ kind: "photo", city: "Udaipur" }, places), "Udaipur");
  assert.equal(postContext({ kind: "trip", trip: { days: 3 } }), "Shared a 3-day trip");
  assert.equal(postContext({ kind: "trip" }), "Shared a trip");
  assert.equal(postContext({ kind: "Buddy", city: "Goa" }), "Find a buddy · Goa");
  assert.equal(postContext({ kind: "Safety report", city: "Goa" }), "Safety note · Goa");
});
