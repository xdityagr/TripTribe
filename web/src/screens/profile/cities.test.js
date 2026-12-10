import test from "node:test";
import assert from "node:assert/strict";
import { homeCityList, searchCities } from "./cities.js";

const data = {
  cities: { Jaipur: ["Rajasthan", "Palaces"], Kochi: ["Kerala", "Harbour"] },
  home_cities: {
    Bengaluru: { state: "Karnataka", airport: "BLR" },
    Mumbai: { state: "Maharashtra", airport: "BOM" },
    "New Delhi": { state: "Delhi", airport: "DEL" },
    Pune: { state: "Maharashtra", airport: "PNQ" },
    Kochi: { state: "Kerala", airport: "COK" },
  },
};

test("uses home_cities, sorted, and falls back to the catalogue", () => {
  assert.deepEqual(homeCityList(data).map((c) => c.name), ["Bengaluru", "Kochi", "Mumbai", "New Delhi", "Pune"]);
  assert.deepEqual(homeCityList({ cities: data.cities }), [
    { name: "Jaipur", state: "Rajasthan", airport: "" },
    { name: "Kochi", state: "Kerala", airport: "" },
  ]);
  assert.deepEqual(homeCityList(null), []);
});

test("search ranks name prefix, then word, then state", () => {
  const list = homeCityList(data);
  assert.deepEqual(searchCities(list, "").length, 5);
  assert.deepEqual(searchCities(list, "pu").map((c) => c.name), ["Pune"]);
  assert.deepEqual(searchCities(list, "del").map((c) => c.name), ["New Delhi"]);
  assert.deepEqual(searchCities(list, "maha").map((c) => c.name), ["Mumbai", "Pune"]);
  assert.deepEqual(searchCities(list, "bom").map((c) => c.name), ["Mumbai"]);
  assert.deepEqual(searchCities(list, "  KOCHI ").map((c) => c.name), ["Kochi"]);
  assert.deepEqual(searchCities(list, "zzz"), []);
});
