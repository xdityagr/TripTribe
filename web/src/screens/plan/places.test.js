import test from "node:test";
import assert from "node:assert/strict";
import { goodIn, cityCode, travelEstimate, searchPlaces, coordsOf } from "./places.js";

const DATA = {
  cities: {
    Jaipur: ["Rajasthan", "Palaces, craft and the old city", 26.9239, 75.8267],
    Udaipur: ["Rajasthan", "Lakes, galleries and palace courtyards", 24.575, 73.681],
    Kochi: ["Kerala", "Harbour walks, art and coastal kitchens", 9.965, 76.242],
    Mysuru: ["Karnataka", "Royal architecture and market mornings", 12.307, 76.655],
  },
  places: {
    "udaipur-1": { id: "udaipur-1", city: "Udaipur", name: "City Palace", tag: "Heritage" },
    "jaipur-2": { id: "jaipur-2", city: "Jaipur", name: "City Palace", tag: "Heritage" },
    "kochi-1": { id: "kochi-1", city: "Kochi", name: "Fort Kochi beach", tag: "Nature" },
  },
  home_cities: {
    Bengaluru: { state: "Karnataka", lat: 12.9716, lon: 77.5946, airport: "BLR" },
    Udaipur: { state: "Rajasthan", lat: 24.575, lon: 73.681, airport: "UDR" },
  },
};

test("good in a month uses best_months, or every city without city_info", () => {
  assert.deepEqual(goodIn(DATA, 12), ["Jaipur", "Udaipur", "Kochi", "Mysuru"]);
  const info = { ...DATA, city_info: { Udaipur: { best_months: [10, 11, 12, 1] }, Kochi: { best_months: [12] }, Jaipur: { best_months: [11] } } };
  assert.deepEqual(goodIn(info, 12), ["Udaipur", "Kochi"]);
  assert.deepEqual(goodIn(info, 6), ["Jaipur", "Udaipur", "Kochi", "Mysuru"]);
});

test("airport codes from home_cities, then known codes, then the name", () => {
  assert.equal(cityCode("Udaipur", DATA.home_cities), "UDR");
  assert.equal(cityCode("Kochi", {}), "COK");
  assert.equal(cityCode("Shimla", undefined), "SHI");
  assert.equal(cityCode("", undefined), "");
});

test("coordinates from home_cities or the catalogue", () => {
  assert.deepEqual(coordsOf(DATA, "Bengaluru"), [12.9716, 77.5946]);
  assert.deepEqual(coordsOf(DATA, "Mysuru"), [12.307, 76.655]);
  assert.equal(coordsOf(DATA, "Atlantis"), null);
});

test("travel time: road under about 450 km, a flight above", () => {
  const road = travelEstimate(DATA, "Bengaluru", "Mysuru");
  assert.equal(road.mode, "road");
  assert.ok(road.minutes >= 150 && road.minutes <= 200, road.minutes);
  const air = travelEstimate(DATA, "Bengaluru", "Udaipur");
  assert.equal(air.mode, "flight");
  assert.ok(air.minutes >= 120 && air.minutes <= 150, air.minutes);
  assert.equal(air.minutes % 5, 0);
  assert.equal(travelEstimate(DATA, "Bengaluru", "Kochi").mode, "flight", "about 470 km of road");
  assert.equal(travelEstimate(DATA, "Udaipur", "Udaipur").mode, "here");
  assert.equal(travelEstimate(DATA, null, "Udaipur"), null);
});

test("search finds cities and places, cities first", () => {
  const r = searchPlaces(DATA, "pal");
  assert.equal(r[0].kind, "city");
  assert.ok(r.some((x) => x.kind === "place" && x.city === "Jaipur" && x.title === "City Palace"));
  assert.deepEqual(searchPlaces(DATA, "kerala").map((x) => x.city), ["Kochi"]);
  assert.deepEqual(searchPlaces(DATA, " "), []);
});
