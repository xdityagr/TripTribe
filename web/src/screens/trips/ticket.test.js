import test from "node:test";
import assert from "node:assert/strict";
import { cityCode, barcode, ticketCode } from "./ticket.js";

const HOME = { Bengaluru: { airport: "BLR" }, Panaji: { airport: "goi" }, Mysuru: { airport: null } };

test("airport code from home_cities, else three letters of the name", () => {
  assert.equal(cityCode("Bengaluru", HOME), "BLR");
  assert.equal(cityCode("Panaji", HOME), "GOI");
  assert.equal(cityCode("Mysuru", HOME), "MYS");
  assert.equal(cityCode("Udaipur", undefined), "UDA");
  assert.equal(cityCode("Jo", {}), "JOX");
  assert.equal(cityCode("", {}), "---");
});

test("barcode is deterministic, fills the width and never overflows", () => {
  const a = barcode("trip-1"), b = barcode("trip-1"), c = barcode("trip-2");
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  const last = a[a.length - 1];
  assert.ok(last.x + last.w <= 88);
  assert.ok(last.x + last.w > 80, "the bars reach the far end");
  assert.ok(a.every((bar, i) => i === 0 || bar.x > a[i - 1].x + a[i - 1].w), "bars never touch");
  assert.ok(a.length > 15);
});

test("ticket code is destination plus DDMM", () => {
  assert.equal(ticketCode({ city: "Panaji", date: "2026-12-13" }, HOME), "TT·GOI·1312");
  assert.equal(ticketCode({ city: "Udaipur", date: "" }, HOME), "TT·UDA·0000");
});
