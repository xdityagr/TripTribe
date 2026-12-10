import test from "node:test";
import assert from "node:assert/strict";
import { mrzLines } from "./mrz.js";

test("surname first, given names after, padded with <", () => {
  const [a, b] = mrzLines({ name: "Aanya Sharma", code: "BLR", trips: 3, days: 7, cities: 3, year: 2026 });
  assert.equal(a, "TT<BLR<SHARMA<<AANYA<<<<<<<<<<");
  assert.equal(b, "3TRIPS<7DAYS<3CITIES<<2026<<<<");
  assert.equal(a.length, 30);
});

test("single names, accents, symbols and long names", () => {
  assert.equal(mrzLines({ name: "Rohan", code: "PNQ" }, 20)[0], "TT<PNQ<ROHAN<<<<<<<<");
  assert.equal(mrzLines({ name: "José María O'Neil", code: "DEL" }, 40)[0], "TT<DEL<NEIL<<JOSE<MARIA<O<<<<<<<<<<<<<<<");
  assert.equal(mrzLines({ name: "", code: "" }, 16)[0], "TT<IND<TRAVELLER");
  assert.equal(mrzLines({ name: "Venkata Subramanian Krishnamurthy", code: "MAA" })[0].length, 30);
});

test("custom fields on line two", () => {
  const [, b] = mrzLines({ name: "Kiran", code: "JAI", year: 2026, fields: [[4, "TRIPS"], [12, "TRIBE"], [null, "POSTS"]] });
  assert.equal(b, "4TRIPS<12TRIBE<0POSTS<<2026<<<");
});
