import { test } from "node:test";
import assert from "node:assert/strict";
import { fitWithin } from "./images.js";

test("a large landscape photo fits its longer side to the limit", () => {
  assert.deepEqual(fitWithin(4032, 3024, 1600), { width: 1600, height: 1200 });
});

test("a portrait photo is limited by its height", () => {
  assert.deepEqual(fitWithin(3024, 4032, 1600), { width: 1200, height: 1600 });
});

test("a small photo is never enlarged", () => {
  assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600 });
});
