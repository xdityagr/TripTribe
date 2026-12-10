import test from "node:test";
import assert from "node:assert/strict";
import { directionsUrl, shareFor, toggleSaved, readSaved, writeSaved } from "./links.js";

test("directions open Google Maps to the exact spot", () => {
  assert.equal(directionsUrl({ lat: 28.6129332, lon: 77.2294928 }),
    "https://www.google.com/maps/dir/?api=1&destination=28.612933,77.229493");
});

test("sharing a catalogue place links to its TripTribe page", () => {
  const s = shareFor({ name: "Lodhi Garden", city: "Delhi", place: { id: "delhi-4" }, lat: 28.593, lon: 77.219 }, "https://tt.example");
  assert.equal(s.title, "Lodhi Garden");
  assert.equal(s.url, "https://tt.example/#place/delhi-4");
  assert.match(s.text, /Lodhi Garden, Delhi/);
});

test("sharing any other spot links to the map at its coordinates", () => {
  const s = shareFor({ name: "Indian Coffee House", area: "Connaught Place", city: "New Delhi", lat: 28.6328, lon: 77.2197 }, "https://tt.example");
  assert.equal(s.url, "https://www.google.com/maps/search/?api=1&query=28.632800,77.219700");
  assert.equal(s.text, "Indian Coffee House, Connaught Place, New Delhi");
});

const spot = (id, name = id) => ({ id, name, lat: 28.6, lon: 77.2, label: "Cafe", kind: "cafes", icon: "cup", source: "osm", extra: "dropped" });

test("saved map spots toggle and keep only what the map needs", () => {
  let list = toggleSaved([], spot("osm:n1", "Corner Chai"));
  assert.deepEqual(list, [{ id: "osm:n1", name: "Corner Chai", lat: 28.6, lon: 77.2, label: "Cafe", kind: "cafes", icon: "cup",
    area: null, city: null, state: null, hours: null }]);
  list = toggleSaved(list, spot("osm:n2"));
  assert.deepEqual(list.map((s) => s.id), ["osm:n1", "osm:n2"]);
  assert.deepEqual(toggleSaved(list, spot("osm:n1")).map((s) => s.id), ["osm:n2"]);
});

test("saved spots survive a reload and bad storage", () => {
  const box = {};
  const store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) };
  writeSaved([spot("osm:n1")], store);
  assert.deepEqual(readSaved(store).map((s) => s.id), ["osm:n1"]);
  box["tt.map.saved"] = "{not json";
  assert.deepEqual(readSaved(store), []);
  box["tt.map.saved"] = JSON.stringify([{ id: "x" }, spot("osm:n3"), { id: "y", name: "No place", lat: "north", lon: 1 }]);
  assert.deepEqual(readSaved(store).map((s) => s.id), ["osm:n3"]);
  assert.deepEqual(readSaved({ getItem: () => { throw new Error("blocked"); } }), []);
});
