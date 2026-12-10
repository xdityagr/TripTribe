import test from "node:test";
import assert from "node:assert/strict";
import { homeCityList, searchCities } from "./cities.js";

const HOME = {
  Mumbai: { state: "Maharashtra", lat: 19.07, lon: 72.87, airport: "BOM" },
  Bengaluru: { state: "Karnataka", lat: 12.97, lon: 77.59, airport: "BLR" },
  Pune: { state: "Maharashtra", lat: 18.52, lon: 73.85, airport: "PNQ" },
  Kochi: { state: "Kerala", lat: 9.96, lon: 76.24, airport: "COK" },
};
const CATALOGUE = { Kochi: ["Kerala", "Harbour walks", 9.965, 76.242], Jaipur: ["Rajasthan", "Palaces", 26.92, 75.82] };

test("home cities, sorted, with codes and coordinates", () => {
  const list = homeCityList(HOME, CATALOGUE);
  assert.deepEqual(list.map((c) => c.name), ["Bengaluru", "Kochi", "Mumbai", "Pune"]);
  assert.deepEqual(list[0], { name: "Bengaluru", state: "Karnataka", code: "BLR", lat: 12.97, lon: 77.59 });
});

test("falls back to the catalogue when the server sends no home cities", () => {
  const list = homeCityList(undefined, CATALOGUE);
  assert.deepEqual(list.map((c) => c.name), ["Jaipur", "Kochi"]);
  assert.equal(list[0].code, null);
  assert.equal(list[0].state, "Rajasthan");
  assert.equal(list[1].lat, 9.965);
  assert.deepEqual(homeCityList({}, {}), []);
});

test("search by name, old name, state or airport code", () => {
  const list = homeCityList(HOME);
  assert.deepEqual(searchCities(list, "").length, 4);
  assert.deepEqual(searchCities(list, "pu").map((c) => c.name), ["Pune"]);
  assert.deepEqual(searchCities(list, "bangalore").map((c) => c.name), ["Bengaluru"]);
  assert.deepEqual(searchCities(list, "BOM").map((c) => c.name), ["Mumbai"]);
  assert.deepEqual(searchCities(list, "maha").map((c) => c.name), ["Mumbai", "Pune"]);
  assert.deepEqual(searchCities(list, "  KOCHI ").map((c) => c.name), ["Kochi"]);
  assert.deepEqual(searchCities(list, "zzz"), []);
});
