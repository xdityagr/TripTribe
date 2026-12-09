import test from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS, LEGACY_ALIAS } from "./icon-data.js";

test("sprite holds the reference icons but not the mock status-bar glyphs", () => {
  for (const id of ["home", "trips", "map", "tribe", "plus", "chevl", "x", "check", "cal", "heart", "heartf", "walk", "auto", "ticket2", "scan", "upi", "sun", "camera", "play"])
    assert.ok(SYMBOLS[id], id);
  for (const id of ["i-sig", "i-wifi", "i-bat"]) assert.equal(SYMBOLS[id], undefined);
});
test("each symbol is tt- prefixed and coloured only by currentColor", () => {
  for (const [id, svg] of Object.entries(SYMBOLS)) {
    assert.ok(svg.startsWith(`<symbol id="tt-${id}"`), id);
    assert.doesNotMatch(svg, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, id);
  }
});
test("legacy aliases point at real symbols", () => {
  for (const [old, id] of Object.entries(LEGACY_ALIAS)) assert.ok(SYMBOLS[id], `${old} -> ${id}`);
});
