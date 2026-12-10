import { test } from "node:test";
import assert from "node:assert/strict";
import { firstUrl, veil, isClear } from "./fade.js";

test("the photo in an inline background", () => {
  assert.equal(firstUrl('url("/photos/jaipur-800.webp")'), "/photos/jaipur-800.webp");
  assert.equal(firstUrl("url(/api/places/photo?place=udaipur-5&w=800)"), "/api/places/photo?place=udaipur-5&w=800");
  assert.equal(firstUrl("url('/a b.webp')"), "/a b.webp");
  assert.equal(firstUrl("linear-gradient(red, blue), url(/x.webp)"), "/x.webp");
  assert.equal(firstUrl("linear-gradient(red, blue)"), null);
  assert.equal(firstUrl(""), null);
  assert.equal(firstUrl(undefined), null);
});

test("the veil goes over the photo as its own top layer", () => {
  assert.equal(veil('url("/x.webp")'), 'linear-gradient(var(--tt-photo-veil), var(--tt-photo-veil)), url("/x.webp")');
});

test("a slot with no colour of its own is veiled in the soft fill", () => {
  assert.equal(isClear("rgba(0, 0, 0, 0)"), true);
  assert.equal(isClear("transparent"), true);
  assert.equal(isClear("rgb(244, 245, 247)"), false);
  assert.equal(isClear("rgba(39, 37, 35, 0.6)"), false);
});
