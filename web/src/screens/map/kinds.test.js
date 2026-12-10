import test from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS } from "../../kit/icon-data.js";
import { KINDS, KIND_ORDER, osmKind, tagKind } from "./kinds.js";

const kindOf = (tag) => osmKind(tag).kind;
const iconOf = (tag) => osmKind(tag).icon;

test("eight layers, each with its own icon and colour", () => {
  assert.deepEqual(KIND_ORDER, ["sights", "food", "cafes", "stays", "nature", "shopping", "transit", "essentials"]);
  const icons = KIND_ORDER.map((k) => KINDS[k].icon);
  const colours = KIND_ORDER.map((k) => KINDS[k].color);
  assert.equal(new Set(icons).size, 8);
  assert.equal(new Set(colours).size, 8);
  for (const k of KIND_ORDER) {
    assert.match(KINDS[k].color, /^#[0-9a-f]{6}$/);
    assert.ok(KINDS[k].label);
  }
});

test("OpenStreetMap tags map to layers", () => {
  const cases = {
    "amenity=cafe": "cafes", "shop=coffee": "cafes", "shop=tea": "cafes",
    "amenity=restaurant": "food", "amenity=fast_food": "food", "amenity=food_court": "food", "amenity=ice_cream": "food",
    "tourism=hotel": "stays", "tourism=guest_house": "stays", "tourism=hostel": "stays",
    "tourism=museum": "sights", "tourism=attraction": "sights", "historic=monument": "sights", "historic=fort": "sights",
    "amenity=place_of_worship": "sights", "tourism=viewpoint": "sights",
    "leisure=park": "nature", "leisure=garden": "nature", "natural=beach": "nature", "boundary=national_park": "nature",
    "shop=mall": "shopping", "amenity=marketplace": "shopping", "shop=books": "shopping",
    "railway=station": "transit", "station=subway": "transit", "highway=bus_stop": "transit", "amenity=bus_station": "transit",
    "aeroway=aerodrome": "transit", "public_transport=station": "transit",
    "amenity=atm": "essentials", "amenity=bank": "essentials", "amenity=pharmacy": "essentials", "amenity=hospital": "essentials",
    "amenity=clinic": "essentials", "amenity=fuel": "essentials", "amenity=toilets": "essentials",
  };
  for (const [tag, kind] of Object.entries(cases)) assert.equal(kindOf(tag), kind, tag);
});

test("essentials and transit get an icon for what each one is", () => {
  assert.equal(iconOf("amenity=atm"), "cash");
  assert.equal(iconOf("amenity=pharmacy"), "pill");
  assert.equal(iconOf("amenity=hospital"), "aid");
  assert.equal(iconOf("amenity=fuel"), "fuel");
  assert.equal(iconOf("amenity=toilets"), "wc");
  assert.equal(iconOf("highway=bus_stop"), "bus");
  assert.equal(iconOf("station=subway"), "transit");
  assert.equal(iconOf("aeroway=aerodrome"), "plane");
  assert.equal(iconOf("historic=fort"), "fort");
});

test("cities, areas, streets and unknown tags are places, not a layer", () => {
  assert.deepEqual(osmKind("place=city"), { kind: null, icon: "city", color: osmKind("place=city").color });
  for (const tag of ["place=suburb", "highway=residential", "building=yes", "", undefined, "nonsense"]) {
    assert.equal(kindOf(tag), null, String(tag));
    assert.equal(iconOf(tag), "pin", String(tag));
  }
});

test("a kind passed by the server wins when the tag is not recognised", () => {
  assert.equal(osmKind("amenity=something_new", "food").kind, "food");
  assert.equal(osmKind("amenity=something_new", "food").icon, "bowl");
  assert.equal(osmKind("amenity=cafe", "food").kind, "cafes");
});

test("catalogue tags map to layers and icons", () => {
  assert.deepEqual(tagKind("Heritage"), { kind: "sights", icon: "fort" });
  assert.deepEqual(tagKind("History"), { kind: "sights", icon: "scroll" });
  assert.deepEqual(tagKind("Food"), { kind: "food", icon: "bowl" });
  assert.deepEqual(tagKind("Nature"), { kind: "nature", icon: "leaf" });
  assert.deepEqual(tagKind("Shopping"), { kind: "shopping", icon: "bag" });
  assert.deepEqual(tagKind("Craft"), { kind: "sights", icon: "pot" });
  assert.deepEqual(tagKind("Unknown"), { kind: null, icon: "pin" });
});

test("every icon the map uses is drawn in the sprite", () => {
  const used = new Set([
    ...KIND_ORDER.map((k) => KINDS[k].icon),
    ...["amenity=atm", "amenity=pharmacy", "amenity=hospital", "amenity=fuel", "amenity=toilets", "highway=bus_stop",
      "station=subway", "aeroway=aerodrome", "place=city", "place=suburb", "natural=beach", "historic=fort"].map(iconOf),
    "compass", "dir", "spark", "locate", "search2", "mapoff", "retry", "trips", "heart", "heartf", "share", "clock", "x",
  ]);
  for (const id of used) assert.ok(SYMBOLS[id], id);
});

test("the transport layer promises only what the server looks for: stations, not bus stops", () => {
  assert.doesNotMatch(KINDS.transit.noun, /stop/);
  assert.match(KINDS.transit.noun, /station/);
});
