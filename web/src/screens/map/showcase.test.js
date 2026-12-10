import test from "node:test";
import assert from "node:assert/strict";
import { FILTERS, applyFilters, groupFaces, isPick, photoPinIds, quality, rankSpots, toggleFilter } from "./showcase.js";

const ph = { url: "https://x.test/p.jpg", width: 800, height: 600, author: null };
const g = (id, rating, ratings, photo = ph, extra = {}) => ({ id, source: "google", rating, ratings, photo, lat: 28.6, lon: 77.2, ...extra });
const pick = (id, photo = ph) => ({ id, source: "tribe", place: { id }, photo, lat: 28.6, lon: 77.2 });

test("a rating counts for more when more people gave it", () => {
  assert.ok(quality(g("a", 4.6, 1200)) > quality(g("b", 5, 3)));
  assert.ok(quality(g("a", 4.7, 540)) > quality(g("b", 4.4, 2031)));
  assert.equal(quality({ id: "x" }), -1);
  assert.equal(quality(g("z", 0, 10)), -1);
});

test("photo pins: every Tribe pick with a photo, then the best six other places with photos", () => {
  const spots = [
    pick("p1"), pick("p2", null),
    ...Array.from({ length: 9 }, (_, i) => g("g" + i, 4 + i / 10, 100 + i * 50)),
    g("nophoto", 4.9, 5000, null),
  ];
  const ids = photoPinIds(spots);
  assert.ok(ids.has("p1"));
  assert.ok(!ids.has("p2"), "a pick without a photo stays an icon");
  assert.ok(!ids.has("nophoto"), "never a photo pin without the place's own photo");
  const others = [...ids].filter((id) => id.startsWith("g"));
  assert.equal(others.length, 6);
  assert.deepEqual(others.sort(), ["g3", "g4", "g5", "g6", "g7", "g8"]);
  assert.equal(photoPinIds(spots, { max: 2 }).size, 3);
  assert.equal(photoPinIds([]).size, 0);
});

test("photo pins take the caller's idea of a photo (our catalogue photos count too)", () => {
  const ids = photoPinIds([pick("p", null)], { photo: (s) => s.id === "p" });
  assert.ok(ids.has("p"));
});

test("Tribe picks are catalogue places, whichever source names them", () => {
  assert.ok(isPick({ source: "tribe" }));
  assert.ok(isPick({ source: "place" }));
  assert.ok(isPick({ source: "google", place: { id: "delhi-1" } }));
  assert.ok(!isPick({ source: "google" }));
});

test("a group shows its two best faces, picks first", () => {
  const faces = groupFaces([g("a", 4.1, 10), g("b", 4.8, 900), g("c", 4.9, 900, null), pick("p")]);
  assert.deepEqual(faces.map((s) => s.id), ["p", "b"]);
  assert.deepEqual(groupFaces([g("c", 4.9, 900, null)]), []);
});

test("a list ranks the best first when most are rated, else the nearest first", () => {
  const centre = { lat: 28.6, lon: 77.2 };
  const near = g("near", 4.1, 50, ph, { lat: 28.6, lon: 77.2 });
  const far = g("far", 4.8, 3000, ph, { lat: 28.65, lon: 77.25 });
  assert.deepEqual(rankSpots([near, far], centre).map((s) => s.id), ["far", "near"]);
  const osm = (id, lat) => ({ id, lat, lon: 77.2 });
  assert.deepEqual(rankSpots([osm("b", 28.62), osm("a", 28.601)], centre).map((s) => s.id), ["a", "b"]);
});

test("the list filters are the three agreed pills", () => {
  assert.deepEqual(FILTERS.map((f) => f.label), ["Open now", "Rated 4.5+", "₹–₹₹"]);
});

test("filters really filter, and a place without the fact does not pass", () => {
  const at = new Date(2026, 11, 10, 18, 0);
  const spots = [
    g("open-top-cheap", 4.6, 100, ph, { openNow: true, closesAt: "11 pm", price: 2 }),
    g("open-low", 4.2, 100, ph, { openNow: true, price: 1 }),
    g("shut-top", 4.8, 100, ph, { openNow: false, price: 3 }),
    g("unknown", 4.7, 100, ph, {}),
    { id: "cat", place: { opens: 9 * 60, closes: 17 * 60 }, rating: 4.9 },
  ];
  const ids = (on) => applyFilters(spots, on, at).map((s) => s.id);
  assert.deepEqual(ids([]), spots.map((s) => s.id));
  assert.deepEqual(ids(["open"]), ["open-top-cheap", "open-low"]);
  assert.deepEqual(ids(["top"]), ["open-top-cheap", "shut-top", "unknown", "cat"]);
  assert.deepEqual(ids(["cheap"]), ["open-top-cheap", "open-low"]);
  assert.deepEqual(ids(new Set(["open", "top", "cheap"])), ["open-top-cheap"]);
  // our catalogue's hours count: open at 10 am, shut at 6 pm
  assert.deepEqual(applyFilters(spots, ["open"], new Date(2026, 11, 10, 10, 0)).map((s) => s.id).includes("cat"), true);
});

test("a filter toggles on and off without touching the others", () => {
  const a = toggleFilter(new Set(["top"]), "open");
  assert.deepEqual([...a].sort(), ["open", "top"]);
  assert.deepEqual([...toggleFilter(a, "top")], ["open"]);
});
