import test from "node:test";
import assert from "node:assert/strict";
import { fold, localMatches, mergeResults, spotFromCity, spotFromOsm, spotFromPlace, withDistance } from "./results.js";

const places = {
  "delhi-1": { id: "delhi-1", city: "Delhi", name: "Humayun’s Tomb", tag: "Heritage", lat: 28.593, lon: 77.251, gem: false },
  "delhi-4": { id: "delhi-4", city: "Delhi", name: "Lodhi Garden", tag: "Nature", lat: 28.593, lon: 77.219, gem: false },
  "delhi-5": { id: "delhi-5", city: "Delhi", name: "Lodhi Art District", tag: "Craft", lat: 28.581, lon: 77.221, gem: true },
  "jaipur-1": { id: "jaipur-1", city: "Jaipur", name: "Hawa Mahal", tag: "Heritage", lat: 26.9239, lon: 75.8267, gem: false },
};
const cities = { Delhi: ["Delhi", "Tombs", 28.593, 77.223], Jaipur: ["Rajasthan", "Palaces", 26.9239, 75.8267] };
const homeCities = { Bengaluru: { state: "Karnataka", lat: 12.9716, lon: 77.5946 }, Delhi: { state: "Delhi", lat: 28.593, lon: 77.223 } };
const data = { places, cities, homeCities };

const osm = (id, name, lat, lon, tag = "tourism=attraction", category = "Attraction") =>
  ({ id, name, category, tag, lat, lon, area: null, city: "New Delhi", state: "Delhi" });

test("fold ignores case, accents and apostrophes", () => {
  assert.equal(fold("Humayun’s  Tomb"), "humayuns tomb");
  assert.equal(fold("Café Coffee-Day"), "cafe coffee day");
  assert.equal(fold(null), "");
});

test("local matches: catalogue cities and places by name, best first", () => {
  assert.deepEqual(localMatches("hum", data).map((s) => s.name), ["Humayun’s Tomb"]);
  assert.deepEqual(localMatches("humayuns", data).map((s) => s.name), ["Humayun’s Tomb"]);
  assert.deepEqual(localMatches("lodhi", data).map((s) => s.name), ["Lodhi Art District", "Lodhi Garden"]);
  assert.deepEqual(localMatches("garden", data).map((s) => s.name), ["Lodhi Garden"]);
  assert.equal(localMatches("del", data)[0].name, "Delhi");
  assert.equal(localMatches("del", data)[0].source, "city");
  assert.equal(localMatches("beng", data)[0].name, "Bengaluru");
  assert.deepEqual(localMatches("h", data), []);
  assert.deepEqual(localMatches("zzz", data), []);
  assert.equal(localMatches("a", data).length, 0);
});

test("a place spot keeps the catalogue place for its photo and card", () => {
  const s = spotFromPlace(places["delhi-5"]);
  assert.equal(s.id, "place:delhi-5");
  assert.equal(s.source, "tribe");
  assert.equal(s.kind, "sights");
  assert.equal(s.icon, "pot");
  assert.equal(s.gem, true);
  assert.equal(s.place, places["delhi-5"]);
  assert.equal(s.label, "Craft");
});

test("a city spot says whether we have a guide for it", () => {
  assert.equal(spotFromCity("Delhi", cities.Delhi, true).catalogue, true);
  const b = spotFromCity("Bengaluru", homeCities.Bengaluru, false);
  assert.deepEqual([b.id, b.lat, b.lon, b.icon, b.catalogue, b.state], ["city:Bengaluru", 12.9716, 77.5946, "city", false, "Karnataka"]);
});

test("an OpenStreetMap result becomes a spot with its layer's icon and colour", () => {
  const s = spotFromOsm({ ...osm("n2", "Indian Coffee House", 28.63, 77.21, "amenity=cafe", "Cafe"), hours: "Mo-Su 09:00-21:00" });
  assert.equal(s.id, "osm:n2");
  assert.equal(s.kind, "cafes");
  assert.equal(s.icon, "cup");
  assert.match(s.color, /^#/);
  assert.equal(s.label, "Cafe");
  assert.equal(s.hours, "Mo-Su 09:00-21:00");
  assert.equal(spotFromOsm(osm("x1", "Odd", 28.6, 77.2, "amenity=new_thing", "New thing"), "food").kind, "food");
});

test("merged results: ours first, then the rest without repeats", () => {
  const local = localMatches("delhi", data).concat([spotFromPlace(places["delhi-1"]), spotFromPlace(places["delhi-4"])]);
  const remote = [
    osm("W1", "India Gate", 28.6129, 77.2295, "historic=monument", "Monument"),
    osm("W2", "Humayun's Tomb", 28.5933, 77.2507, "historic=tomb", "Tomb"), // ours, by another spelling
    osm("R3", "Delhi", 28.64, 77.21, "place=city", "City"), // our city
    osm("W4", "Lodhi Gardens", 28.5931, 77.2195, "leisure=park", "Park"), // ours, a few metres away
    osm("W5", "Lodhi Garden", 19.07, 72.87, "leisure=park", "Park"), // same words, another city
    osm("W1", "India Gate", 28.6129, 77.2295, "historic=monument", "Monument"), // the server sent it twice
  ];
  const merged = mergeResults(local, remote);
  assert.deepEqual(merged.map((s) => s.id), ["city:Delhi", "place:delhi-1", "place:delhi-4", "osm:W1", "osm:W5"]);
});

test("distance is added when we know where you are", () => {
  const [a] = withDistance([spotFromPlace(places["delhi-4"])], { lat: 28.6139, lon: 77.209 });
  assert.ok(a.km > 2 && a.km < 3);
  const [b] = withDistance([spotFromPlace(places["delhi-4"])], null);
  assert.equal(b.km, undefined);
});
