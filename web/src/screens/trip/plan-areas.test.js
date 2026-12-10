import test from "node:test";
import assert from "node:assert/strict";
import { areaOf, areasFor, baseLabel, stepEnd, stepStart } from "./plan-areas.js";

const places = {
  "udaipur-1": { id: "udaipur-1", name: "City Palace Udaipur" },
  "udaipur-2": { id: "udaipur-2", name: "Gangaur Ghat" },
  "udaipur-3": { id: "udaipur-3", name: "Bagore Ki Haveli" },
  "udaipur-4": { id: "udaipur-4", name: "Shilpgram" },
  "udaipur-5": { id: "udaipur-5", name: "Bada Bazaar" },
  "udaipur-6": { id: "udaipur-6", name: "Old city food walk" },
};

test("areas list their places, anchor first", () => {
  const areas = areasFor("Udaipur", places);
  assert.deepEqual(areas.map((a) => a.name), ["Lakefront", "Old city", "Shilpgram"]);
  assert.equal(areas[0].anchor, "udaipur-2");
  assert.deepEqual(areas[0].places.map((p) => p.id), ["udaipur-2", "udaipur-3", "udaipur-1"]);
  assert.deepEqual(areasFor("Atlantis", places), []);
});

test("base label names the area, and the place when it is not the anchor", () => {
  assert.equal(areaOf("udaipur-5", "Udaipur", places).name, "Old city");
  assert.equal(baseLabel({ city: "Udaipur", origin_id: "udaipur-2" }, places), "Lakefront");
  assert.equal(baseLabel({ city: "Udaipur", origin_id: "udaipur-3" }, places), "Lakefront · near Bagore Ki Haveli");
  assert.equal(baseLabel({ city: "Udaipur", origin_id: null }, places), null);
});

test("day window steps stay valid", () => {
  assert.deepEqual(stepStart(540, 1080, 1), { start: 570, end: 1080 });
  assert.deepEqual(stepStart(1080, 1100, 1), { start: 1080, end: 1140 });
  assert.deepEqual(stepStart(1050, 1080, 1), { start: 1080, end: 1140 });
  assert.deepEqual(stepStart(360, 1080, -1), { start: 360, end: 1080 });
  assert.deepEqual(stepEnd(540, 600, -1), { start: 540, end: 600 });
  assert.deepEqual(stepEnd(540, 1380, 1), { start: 540, end: 1380 });
});
