import test from "node:test";
import assert from "node:assert/strict";
import { SYMBOLS } from "../../kit/icon-data.js";
import { CHIP_ORDER, KINDS, KIND_ORDER, PALETTE, TYPES, darkOf, kindVars, osmKind, tagKind, typeLook } from "./kinds.js";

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
  assert.equal(osmKind("amenity=something_new", "food").icon, KINDS.food.icon);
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

test("the chips' colours are the agreed ones: solid, tint and deep for every chip", () => {
  assert.deepEqual(PALETTE.picks, { solid: "#ff6a3d", tint: "#ffebe3", deep: "#d4461a" });
  assert.deepEqual(PALETTE.cafes, { solid: "#8b5e3c", tint: "#f3e9e0", deep: "#7a5232" });
  assert.deepEqual(PALETTE.food, { solid: "#e08a1e", tint: "#fdefd9", deep: "#b86a00" });
  assert.deepEqual(PALETTE.sights, { solid: "#5b5bd6", tint: "#ebeafb", deep: "#4b45c2" });
  assert.deepEqual(PALETTE.nature, { solid: "#2f8a5b", tint: "#e2f1e8", deep: "#23744a" });
  assert.deepEqual(PALETTE.stays, { solid: "#2f7fb8", tint: "#e3f0f9", deep: "#1f6698" });
  assert.deepEqual(PALETTE.shopping, { solid: "#c2457a", tint: "#fbe8f0", deep: "#a32a5c" });
  assert.deepEqual(PALETTE.transit, { solid: "#4d5260", tint: "#eceef1", deep: "#3c414c" });
  assert.deepEqual(PALETTE.essentials, { solid: "#d23f3f", tint: "#fde8e8", deep: "#b42f2f" });
  for (const k of KIND_ORDER) assert.equal(KINDS[k].color, PALETTE[k].solid, k);
  assert.deepEqual([...CHIP_ORDER].sort(), [...KIND_ORDER].sort());
});

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test("dark theme: tints glow at low alpha and deep colours stay legible on the dark card", () => {
  for (const [key, p] of Object.entries(PALETTE)) {
    const d = darkOf(p);
    assert.match(d.tint, /^rgba\(\d+, \d+, \d+, 0\.22\)$/, key);
    assert.match(d.deep, /^#[0-9a-f]{6}$/, key);
    assert.ok(contrast(d.deep, "#1d1c1a") >= 4.5, `${key} deep on dark card: ${contrast(d.deep, "#1d1c1a").toFixed(2)}`);
    // the agreed light colours: icons on their tint, so the 3:1 bar for graphics
    assert.ok(contrast(p.deep, p.tint) >= 3, `${key} deep on its tint: ${contrast(p.deep, p.tint).toFixed(2)}`);
  }
});

test("kindVars hands CSS both themes' colours, and unknown keys fall back to the neutral palette", () => {
  const v = kindVars("cafes");
  assert.equal(v["--k-solid"], "#8b5e3c");
  assert.equal(v["--k-tint"], "#f3e9e0");
  assert.equal(v["--k-deep"], "#7a5232");
  assert.equal(v["--k-tint-dk"], darkOf(PALETTE.cafes).tint);
  assert.equal(kindVars("nonsense")["--k-solid"], PALETTE.place.solid);
});

test("a Google type picks the pin's glyph and colour, before the layer does", () => {
  const t = (type, kind) => typeLook({ type, kind });
  assert.deepEqual(t("South Indian restaurant", "cafes"), { type: "restaurant", icon: "restaurant", palette: "food" });
  assert.equal(t("Coffee shop").type, "coffee");
  assert.equal(t("Café").type, "coffee");
  assert.equal(t("Tea house").type, "tea");
  assert.equal(t("Bakery").type, "bakery");
  assert.equal(t("Ice cream shop").type, "dessert");
  assert.equal(t("Heritage site").type, "sight");
  assert.equal(t("Park").type, "park");
  assert.equal(t("Parking", "transit").type, "transit"); // "parking" is not a park
  assert.equal(t("Shopping mall").type, "shop");
  assert.equal(t("Hotel").type, "stay");
  assert.equal(t("Train station").type, "transit");
  assert.deepEqual(t("Pharmacy"), { type: "essentials", icon: "pill", palette: "essentials" });
  assert.equal(t("Gas station").icon, "fuel"); // an essential, not a station to ride from
  assert.equal(t("ATM").icon, "cash");
  assert.equal(t("Bus station").icon, "bus");
});

test("without a type the layer decides, keeping a finer glyph it already has; cities stay neutral", () => {
  assert.deepEqual(typeLook({ kind: "cafes", icon: "cup" }), { type: "coffee", icon: "cup", palette: "cafes" });
  assert.deepEqual(typeLook({ kind: "sights", icon: "fort" }), { type: "sight", icon: "fort", palette: "sights" });
  assert.deepEqual(typeLook({ kind: "essentials", icon: "pill" }), { type: "essentials", icon: "pill", palette: "essentials" });
  assert.deepEqual(typeLook({ kind: "food", icon: "bowl" }), { type: "restaurant", icon: "restaurant", palette: "food" });
  assert.deepEqual(typeLook({ kind: null, icon: "city" }), { type: null, icon: "city", palette: "place" });
  assert.deepEqual(typeLook(null), { type: null, icon: "pin", palette: "place" });
});

test("every type's glyph is drawn in the sprite", () => {
  for (const [type, t] of Object.entries(TYPES)) {
    assert.ok(SYMBOLS[t.icon], type);
    for (const f of t.fine || []) assert.ok(SYMBOLS[f], `${type}: ${f}`);
    assert.ok(PALETTE[t.palette], type);
  }
  for (const id of ["calplus", "camera", "walk", "auto", "chevl", "down", "phone", "globe", "arrowne", "check"]) assert.ok(SYMBOLS[id], id);
});

test("a place the server could not sort is a plain pin; a Google place with no kind keeps a type it names", () => {
  const plain = { type: null, icon: "pin", palette: "place" };
  assert.deepEqual(typeLook({ source: "google", kind: "other", type: "Coffee shop", icon: "cup" }), plain);
  assert.deepEqual(typeLook({ source: "google", kind: null, type: "Corporate office", icon: "pin" }), plain);
  assert.equal(typeLook({ source: "google", kind: null, type: "Book store", icon: "pin" }).type, "shop");
});
