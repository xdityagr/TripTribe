import test from "node:test";
import assert from "node:assert/strict";
import { STYLES, describeStyle, styleByName } from "./styles.js";

const PACES = ["Relaxed", "Balanced", "Packed"];
const INTERESTS = ["Food", "History", "Heritage", "Craft", "Shopping", "Nature"];

test("every style uses the API's paces and interests", () => {
  assert.ok(STYLES.length >= 4 && STYLES.length <= 6);
  for (const s of STYLES) {
    assert.ok(PACES.includes(s.pace), s.name);
    assert.ok(s.interests.length > 0 && s.interests.every((i) => INTERESTS.includes(i)), s.name);
    assert.ok(s.line && s.city, s.name);
  }
  assert.equal(new Set(STYLES.map((s) => s.name)).size, STYLES.length);
});

test("describeStyle fills gaps from the definitions", () => {
  assert.equal(describeStyle(null), null);
  const d = describeStyle({ name: "Heritage hunter" });
  assert.equal(d.pace, "Relaxed");
  assert.deepEqual(d.interests, styleByName("Heritage hunter").interests);
  // a saved style keeps its own choices
  assert.deepEqual(describeStyle({ name: "Food trail", pace: "Packed", interests: ["Food"] }).interests, ["Food"]);
  // an unknown name still describes
  assert.equal(describeStyle({ name: "Night owl", pace: "Packed", interests: [] }).pace, "Packed");
});
