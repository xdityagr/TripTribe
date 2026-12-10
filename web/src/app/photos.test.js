import { test } from "node:test";
import assert from "node:assert/strict";
import { cityPhoto, placePhoto, photoCredits } from "./photos.js";

test("a city with its own photo gets it, captioned, whatever the case of its name", () => {
  const p = cityPhoto("jaipur");
  assert.equal(p.src, "/photos/jaipur.webp");
  assert.equal(p.caption, "Hawa Mahal");
  assert.equal(p.fallback, false);
});

test("a city without a photo gets an uncaptioned stand-in that exists", () => {
  const p = cityPhoto("Hyderabad");
  assert.match(p.src, /^\/photos\/[a-z]+\.webp$/);
  assert.equal(p.caption, null);
  assert.equal(p.fallback, true);
});

test("a place without its own photo borrows its city's, uncaptioned", () => {
  const p = placePhoto({ id: "x", city: "Kochi" });
  assert.equal(p.src, "/photos/kochi.webp");
  assert.equal(p.caption, null);
});

test("every photo carries an author, licence and source for the credits", () => {
  const credits = photoCredits();
  assert.ok(credits.length >= 12);
  for (const c of credits) {
    assert.ok(c.author && c.licence && c.licenceUrl.startsWith("https://creativecommons.org/"), c.city);
    assert.ok(c.source.startsWith("https://commons.wikimedia.org/wiki/File:"), c.city);
  }
});
