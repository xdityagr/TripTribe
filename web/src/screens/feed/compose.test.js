import test from "node:test";
import assert from "node:assert/strict";
import {
  composerSteps, audienceLine, takesPhotos, captionError, photoPayload, tripPayload, kindPayload, snapshotOf, draftPost,
  previewPhotos, NEW_KINDS,
} from "./compose.js";

const today = "2026-12-10";

test("composer steps for the new kinds and the old", () => {
  assert.deepEqual(composerSteps("photo"), ["kind", "photos", "caption", "review"]);
  assert.deepEqual(composerSteps("trip"), ["kind", "trip", "caption", "review"]);
  assert.deepEqual(composerSteps("Join a day"), ["kind", "when", "details", "review"]);
  assert.deepEqual(NEW_KINDS.map((k) => k.kind), ["photo", "trip"]);
});

test("audience line and caption length", () => {
  assert.equal(audienceLine("city", "Udaipur"), "Everyone in the Udaipur Tribe sees it.");
  assert.match(audienceLine("tribe", "Udaipur"), /Only people in your tribe/);
  assert.equal(captionError("x".repeat(1000)), null);
  assert.ok(captionError("x".repeat(1001)));
  assert.equal(captionError(undefined), null);
});

test("photo payload carries the media ids, the tag and the audience", () => {
  const d = { city: "Udaipur", text: "  Lake at dusk ", place: "u-1", visibility: "tribe" };
  assert.deepEqual(photoPayload(d, ["m1", "m2"], today), {
    kind: "photo", city: "Udaipur", text: "Lake at dusk", photos: ["m1", "m2"], visibility: "tribe", date: today, place: "u-1",
  });
  assert.equal("place" in photoPayload({ city: "Goa", text: "" }, [], today), false);
  assert.equal(photoPayload({ city: "Goa" }, [], today).visibility, "city");
  assert.deepEqual(tripPayload({ text: " Go! " }), { text: "Go!", visibility: "city" });
});

test("older kinds gain an audience; only gems and stories take photos", () => {
  assert.ok(takesPhotos("Hidden gem") && takesPhotos("Travel story") && !takesPhotos("Carpool"));
  const gem = kindPayload({ kind: "Hidden gem", city: "Udaipur", title: "T", text: "X", place: "u-1", visibility: "tribe" }, ["m1"], today);
  assert.equal(gem.visibility, "tribe");
  assert.deepEqual(gem.photos, ["m1"]);
  const ride = kindPayload({ kind: "Carpool", city: "Goa", title: "T", text: "X", date: "2026-12-20", capacity: 2 }, ["m1"], today);
  assert.equal("photos" in ride, false);
  assert.equal(ride.visibility, "city");
  assert.equal(kindPayload({ kind: "Travel story", city: "Goa", title: "T", text: "X" }, [], today).photos, undefined);
});

test("snapshotOf turns a trip into the ticket's days of stop ids", () => {
  const trip = { id: "t", city: "Udaipur", title: "Lakes", pace: "Relaxed", days: [[{ id: "a" }, { id: "b" }], [{ id: "c" }]] };
  assert.deepEqual(snapshotOf(trip), { id: "t", city: "Udaipur", title: "Lakes", days: [["a", "b"], ["c"]], pace: "Relaxed", interests: [] });
  assert.equal(snapshotOf(null), null);
});

test("draftPost previews each kind", () => {
  const author = { name: "Aanya", username: "aanya", avatar: null };
  const photos = [{ id: "k1", url: "blob:1", thumb: "blob:1", w: 0, h: 0 }];
  const p = draftPost({ kind: "photo", city: "Udaipur", text: "Hi", place: "u-1" }, { photos, author, today });
  assert.deepEqual([p.kind, p.place, p.photos.length, p.mine, p.likes], ["photo", "u-1", 1, true, 0]);
  const t = draftPost({ kind: "trip", city: "Goa", text: "" }, { author, today, trip: { city: "Udaipur", days: [["a"]] } });
  assert.deepEqual([t.kind, t.city, t.trip.days], ["trip", "Udaipur", [["a"]]]);
  const s = draftPost({ kind: "Safety report", city: "Goa", title: "T", text: "X" }, { photos, author, today });
  assert.deepEqual([s.review, s.photos.length, s.date], ["pending", 0, today]);
  const g = draftPost({ kind: "Hidden gem", city: "Goa", title: "T", text: "X", place: "g-1" }, { photos, author, today });
  assert.equal(g.photos.length, 1);
});

test("previewPhotos shows the local picture until the upload is back", () => {
  const out = previewPhotos([
    { key: "a", preview: "blob:a", media: null },
    { key: "b", preview: "blob:b", media: { url: "/m/b.webp", thumb: "/m/bt.webp", w: 1600, h: 1200 } },
  ]);
  assert.deepEqual(out[0], { id: "a", url: "blob:a", thumb: "blob:a", w: 0, h: 0 });
  assert.deepEqual(out[1], { id: "b", url: "/m/b.webp", thumb: "blob:b", w: 1600, h: 1200 });
});
