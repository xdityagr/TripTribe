import test from "node:test";
import assert from "node:assert/strict";
import { EASE, rampGradient } from "./melt.js";

test("16 eased stops from transparent to solid", () => {
  assert.equal(EASE.length, 16);
  const g = rampGradient("255,255,255", 208, 514);
  assert.match(g, /^linear-gradient\(180deg, /);
  assert.equal(g.match(/rgba\(/g).length, 16);
  assert.ok(g.includes("rgba(255,255,255,0) 208px"));
  assert.ok(g.includes("rgba(255,255,255,1) 514px"));
});
