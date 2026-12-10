import test from "node:test";
import assert from "node:assert/strict";
import { ATTRIBUTION, ENGLISH, PALETTE, STYLE_URL, restyle } from "./style.js";

const nameField = ["case", ["has", "name:nonlatin"], ["concat", ["get", "name:latin"], "\n", ["get", "name:nonlatin"]],
  ["coalesce", ["get", "name_en"], ["get", "name"]]];
const source = () => ({
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: { openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
  layers: [
    { id: "background", type: "background", paint: { "background-color": "rgb(242,243,240)" } },
    { id: "water", type: "fill", "source-layer": "water", paint: { "fill-color": "rgb(194, 200, 202)" } },
    { id: "park", type: "fill", "source-layer": "park", paint: { "fill-color": "rgb(230, 233, 229)" } },
    { id: "highway_major_inner", type: "line", paint: { "line-color": "#fff", "line-width": 2 } },
    { id: "boundary_2", type: "line", paint: { "line-color": "hsl(0,0%,70%)" } },
    { id: "boundary_disputed", type: "line", paint: { "line-color": "hsl(0,0%,70%)" } },
    { id: "boundary_3", type: "line", paint: { "line-color": "hsl(0,0%,70%)" } },
    { id: "label_city", type: "symbol", layout: { "text-field": nameField, "text-font": ["Noto Sans Regular"] }, paint: { "text-color": "#000" } },
    { id: "highway-shield-non-us", type: "symbol", layout: { "text-field": ["to-string", ["get", "ref"]] }, paint: {} },
  ],
});

test("the light OpenFreeMap style, from their server", () => {
  assert.equal(STYLE_URL, "https://tiles.openfreemap.org/styles/positron");
});

test("labels are in English, falling back to the local name", () => {
  const out = restyle(source());
  const city = out.layers.find((l) => l.id === "label_city");
  assert.deepEqual(city.layout["text-field"], ENGLISH);
  assert.deepEqual(ENGLISH.slice(0, 2), ["coalesce", ["get", "name:en"]]);
  assert.deepEqual(ENGLISH[ENGLISH.length - 1], ["get", "name"]);
  assert.deepEqual(city.layout["text-font"], ["Noto Sans Regular"]); // fonts the glyph server has
  const shield = out.layers.find((l) => l.id === "highway-shield-non-us");
  assert.deepEqual(shield.layout["text-field"], ["to-string", ["get", "ref"]]);
});

test("TripTribe's palette replaces the grey", () => {
  const out = restyle(source());
  const paint = (id) => out.layers.find((l) => l.id === id).paint;
  assert.equal(paint("background")["background-color"], PALETTE.land);
  assert.equal(paint("water")["fill-color"], PALETTE.water);
  assert.equal(paint("park")["fill-color"], PALETTE.park);
  assert.equal(paint("label_city")["text-color"], PALETTE.label);
  assert.equal(paint("highway_major_inner")["line-width"], 2); // only colours change
});

test("international and disputed boundary lines are not drawn; state lines are", () => {
  const out = restyle(source());
  const vis = (id) => out.layers.find((l) => l.id === id).layout?.visibility;
  assert.equal(vis("boundary_2"), "none");
  assert.equal(vis("boundary_disputed"), "none");
  assert.notEqual(vis("boundary_3"), "none");
});

test("the source style is left untouched and its sources kept", () => {
  const before = source();
  const out = restyle(before);
  assert.deepEqual(before, source());
  assert.deepEqual(out.sources, before.sources);
  assert.equal(out.glyphs, before.glyphs);
});

test("attribution names OpenFreeMap, OpenMapTiles and OpenStreetMap", () => {
  const text = ATTRIBUTION.map((a) => a.label).join(" ");
  for (const name of ["OpenFreeMap", "OpenMapTiles", "OpenStreetMap contributors"]) assert.ok(text.includes(name), name);
  for (const a of ATTRIBUTION) assert.match(a.href, /^https:\/\//);
});
