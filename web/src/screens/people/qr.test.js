import { test } from "node:test";
import assert from "node:assert/strict";
import { encode } from "uqr";
import { qrFor, qrPaths, roundRect, finderCorners } from "./qr.js";

test("roundRect closes a rounded rectangle", () => {
  const d = roundRect(0, 0, 7, 7, 2);
  assert.ok(d.startsWith("M2 0h3a2 2"));
  assert.ok(d.endsWith("z"));
  assert.equal((d.match(/a/g) || []).length, 4);
  assert.equal(roundRect(1, 2, 7, 7, 0), "M1 2h7v7h-7z");
});

test("finderCorners sit in three corners", () => {
  assert.deepEqual(finderCorners(25), [[0, 0], [18, 0], [0, 18]]);
});

test("qrPaths draws one dot per dark data module, markers apart", () => {
  const { data } = encode("https://example.com/#user/aanya.s", { ecc: "M", border: 0 });
  const p = qrPaths(data);
  let dark = 0;
  const size = data.length;
  const finder = (x, y) => finderCorners(size).some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[y][x] && !finder(x, y)) dark++;
  assert.equal(p.count, dark);
  assert.equal(p.size, size);
  assert.equal((p.dots.match(/M/g) || []).length, dark);
  assert.equal((p.markers.match(/M/g) || []).length, 9);
});

test("qrFor grows with the text and never throws on empty input", () => {
  const short = qrFor("https://tt.app/#user/kk");
  const long = qrFor("https://a-much-longer-host-name.example.com/#user/" + "a".repeat(20));
  assert.ok(long.size >= short.size);
  assert.ok(qrFor("").size >= 21);
});
