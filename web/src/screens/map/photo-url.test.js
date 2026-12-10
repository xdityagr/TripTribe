import test from "node:test";
import assert from "node:assert/strict";
import { photoKey, photoSrc, spotPhoto, spotPhotoUrl } from "./photo-url.js";

const google = { url: "/api/places/photo?name=places%2Fx%2Fphotos%2Fy&w=800", width: 4, height: 3, author: null };

test("a spot's photo is its own: Google's, else ours, else none", () => {
  assert.equal(spotPhoto({ photo: google }), google);
  assert.equal(spotPhoto({ source: "google", name: "A café" }), null);
  // a saved Google spot keeps only its id: no photo, so its type's tile is drawn
  assert.equal(spotPhotoUrl({ id: "g:abc", source: "saved", name: "A café" }, 160), null);
  // a catalogue place with no photo of its own does not borrow its city's
  assert.equal(spotPhoto({ source: "tribe", place: { id: "delhi-4", city: "Delhi" } }), null);
  const city = spotPhoto({ source: "city", name: "Udaipur" });
  assert.ok(city && city.url && city.own);
  assert.equal(spotPhotoUrl({ source: "city", name: "Udaipur" }, 200), city.small || city.url);
  assert.equal(spotPhotoUrl({ source: "city", name: "Udaipur" }, 1200), city.url);
});

test("Google's photos are asked for at the endpoint's widths; ours are used as they are", () => {
  assert.equal(photoSrc(google, 160), "/api/places/photo?name=places%2Fx%2Fphotos%2Fy&w=160");
  assert.equal(spotPhotoUrl({ photo: google }, 300), "/api/places/photo?name=places%2Fx%2Fphotos%2Fy&w=400");
  assert.equal(photoSrc({ url: "/photos/delhi.webp", own: true }, 1200), "/photos/delhi.webp");
  assert.equal(photoSrc(null, 100), null);
});

test("one photo at two sizes is the same photo", () => {
  assert.equal(photoKey("/api/places/photo?name=a&w=160"), photoKey("/api/places/photo?name=a&w=1200"));
  assert.equal(photoKey("/api/places/photo?w=160&name=a"), "/api/places/photo?name=a");
  assert.notEqual(photoKey("/api/places/photo?name=a&w=160"), photoKey("/api/places/photo?name=b&w=160"));
});
