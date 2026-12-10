import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_PHOTO, cityPhoto, placePhoto, photoCredits, setPlacePhotos } from "./photos.js";

test("a city with its own photo gets it, captioned, whatever the case of its name", () => {
  const p = cityPhoto("jaipur");
  assert.equal(p.src, "/photos/jaipur.webp");
  assert.equal(p.caption, "Hawa Mahal");
  assert.equal(p.fallback, false);
});

test("a city without a photo gets an uncaptioned stand-in that exists", () => {
  const p = cityPhoto("Shillong");
  assert.match(p.src, /^\/photos\/[a-z]+\.webp$/);
  assert.equal(p.caption, null);
  assert.equal(p.fallback, true);
});

test("a place shows its own photo from Google, by a link that never changes, so the browser keeps it", () => {
  setPlacePhotos(true);
  try {
    const p = placePhoto({ id: "jaipur-1", city: "Jaipur" });
    assert.equal(p.src, "/api/places/photo?place=jaipur-1&w=800");
    assert.equal(p.small, "/api/places/photo?place=jaipur-1&w=400");
    assert.deepEqual([p.caption, p.fallback, p.google, p.position], [null, false, true, "center"]);
    assert.equal(placePhoto({ id: "a b&c" }).src, "/api/places/photo?place=a%20b%26c&w=800");
  } finally {
    setPlacePhotos(false);
  }
});

test("a place never shows its city's photo: without Google it gets the no-photo picture", () => {
  for (const place of [{ id: "x", city: "Kochi" }, { id: "jaipur-1", city: "Jaipur" }, null, {}]) {
    const p = placePhoto(place);
    assert.equal(p.src, NO_PHOTO);
    assert.equal(p.small, NO_PHOTO);
    assert.equal(p.fallback, true);
    assert.notEqual(p.src, cityPhoto("Kochi").src);
  }
  assert.equal(NO_PHOTO, "/tt/no-photo.svg");
});

test("every photo carries an author, licence and source for the credits", () => {
  const credits = photoCredits();
  assert.ok(credits.length >= 12);
  for (const c of credits) {
    assert.ok(c.author && c.licence && c.licenceUrl.startsWith("https://creativecommons.org/"), c.city);
    assert.ok(c.source.startsWith("https://commons.wikimedia.org/wiki/File:"), c.city);
  }
});
