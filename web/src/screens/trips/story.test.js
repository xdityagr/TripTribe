import test from "node:test";
import assert from "node:assert/strict";
import { storyPages, tapTarget } from "./story.js";

const places = {
  "udaipur-1": { id: "udaipur-1", city: "Udaipur", name: "City Palace", tag: "Heritage" },
  "udaipur-2": { id: "udaipur-2", city: "Udaipur", name: "Bagore ki Haveli", tag: "History" },
  "jaipur-1": { id: "jaipur-1", city: "Jaipur", name: "City Palace", tag: "Heritage" },
};

test("cover first, invitation last, a page per visit matched to its place in the story's city", () => {
  const pages = storyPages({ city: "Udaipur", title: "Lakes", visits: ["City Palace", "Somewhere new"], photos: [] }, places);
  assert.deepEqual(pages.map((p) => p.kind), ["cover", "visit", "visit", "end"]);
  assert.equal(pages[1].place.id, "udaipur-1");
  assert.equal(pages[2].place, null);
  assert.equal(pages[2].n, 2);
  assert.equal(pages[2].of, 2);
});

test("photos are spread between visits", () => {
  const pages = storyPages(
    { city: "Udaipur", visits: ["a", "b", "c", "d"], photos: [{ src: "data:1" }, { src: "data:2" }] },
    places,
  );
  assert.deepEqual(pages.map((p) => p.kind), ["cover", "visit", "photo", "visit", "visit", "photo", "visit", "end"]);
});

test("a story with only photos, or nothing, still has a cover and an end", () => {
  assert.deepEqual(storyPages({ city: "Kochi", visits: [], photos: [{ src: "x" }] }).map((p) => p.kind), ["cover", "photo", "end"]);
  assert.deepEqual(storyPages({ city: "Kochi" }).map((p) => p.kind), ["cover", "end"]);
  assert.deepEqual(storyPages(null).map((p) => p.kind), ["cover", "end"]);
});

test("bad entries are dropped", () => {
  const pages = storyPages({ city: "Kochi", visits: ["", 4, "Fort"], photos: [{}, { src: "" }, null] });
  assert.deepEqual(pages.map((p) => p.kind), ["cover", "visit", "end"]);
});

test("tap: left third goes back, the rest goes forward, clamped", () => {
  assert.equal(tapTarget(2, 5, 0.1), 1);
  assert.equal(tapTarget(0, 5, 0.1), 0);
  assert.equal(tapTarget(2, 5, 0.6), 3);
  assert.equal(tapTarget(4, 5, 0.9), 4);
});
