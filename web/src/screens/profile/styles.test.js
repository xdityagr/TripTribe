import test from "node:test";
import assert from "node:assert/strict";
import { STYLES, describeStyle, stylePayload, styleFromDna } from "./styles.js";

test("every style is valid for the API: known pace and interests", () => {
  const interests = ["Food", "History", "Heritage", "Craft", "Shopping", "Nature"];
  for (const s of STYLES) {
    assert.ok(["Relaxed", "Balanced", "Packed"].includes(s.pace), s.name);
    assert.ok(s.interests.length && s.interests.every((i) => interests.includes(i)), s.name);
    assert.ok(s.line.endsWith("."), s.name);
  }
  assert.equal(new Set(STYLES.map((s) => s.name)).size, STYLES.length);
});

test("a known style is described from the list", () => {
  const d = describeStyle({ name: "Heritage hunter", pace: "Relaxed", interests: ["Heritage", "Food"] });
  assert.equal(d.line, "Slow mornings, long lunches and always one more fort.");
  assert.deepEqual(d.traits, ["Heritage", "Food", "Easy pace"]);
  assert.equal(d.city, "Jaipur");
});

test("an unknown style still reads well", () => {
  const d = describeStyle({ name: "Beach bum", pace: "Packed", interests: ["Nature"] });
  assert.equal(d.line, "Nature, with packed days.");
  assert.deepEqual(d.traits, ["Nature", "Packed days"]);
  assert.equal(d.city, "Udaipur");
  assert.equal(describeStyle(null), null);
  assert.equal(describeStyle({}), null);
});

test("payload is just name, pace and interests", () => {
  assert.deepEqual(stylePayload(STYLES[0]), { name: "Heritage hunter", pace: "Relaxed", interests: ["Heritage", "History", "Food"] });
});

test("learned preferences become a style", () => {
  assert.equal(styleFromDna({}), null);
  assert.equal(styleFromDna(null), null);
  assert.equal(styleFromDna({ pace: "Relaxed", interests: ["Heritage", "Food"] }).name, "Heritage hunter");
  assert.deepEqual(styleFromDna({ pace: "Packed", interests: ["Food"] }), { name: "My own pace", pace: "Packed", interests: ["Food"] });
});
