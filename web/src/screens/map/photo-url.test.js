import test from "node:test";
import assert from "node:assert/strict";
import { photoAt, spotPhoto, spotPhotoUrl } from "./photo-url.js";

test("photoAt asks for the width it will be drawn at", () => {
  assert.equal(photoAt({ url: "/api/places/photo?name=places%2Fx%2Fphotos%2Fy&maxWidthPx=800" }, 160),
    "/api/places/photo?name=places%2Fx%2Fphotos%2Fy&maxWidthPx=160");
  assert.equal(photoAt("https://places.googleapis.com/v1/p/media?maxWidthPx=400&key=k", 1200),
    "https://places.googleapis.com/v1/p/media?maxWidthPx=1200&key=k");
  assert.equal(photoAt({ url: "/photos/delhi.webp" }, 300), "/photos/delhi.webp");
  assert.equal(photoAt(null, 100), null);
  assert.equal(photoAt({ url: "" }, 100), null);
});

test("a spot's photo is its own: Google's, else ours, else none", () => {
  const google = { url: "https://x.test/a.jpg", width: 4, height: 3, author: null };
  assert.equal(spotPhoto({ photo: google }), google);
  assert.equal(spotPhoto({ source: "google", name: "A café" }), null);
  // a catalogue place with no photo of its own does not borrow its city's
  assert.equal(spotPhoto({ source: "tribe", place: { id: "delhi-4", city: "Delhi" } }), null);
  const city = spotPhoto({ source: "city", name: "Udaipur" });
  assert.ok(city && city.url);
  assert.equal(spotPhotoUrl({ source: "city", name: "Udaipur" }, 200), city.small || city.url);
  assert.equal(spotPhotoUrl({ source: "google" }, 200), null);
});
