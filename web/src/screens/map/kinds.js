// The map's layers ("kinds" of place), their colours, and what type of place a spot is (its
// pin's glyph). Pure data and functions, no React.

// Each layer's colours: `solid` fills a picked chip's disc and a pin badge, `tint` an unpicked
// chip's disc and a place's tile, and `deep` draws icons and small caps on the tint. Colour sits
// in these accents, never in big fills.
export const PALETTE = {
  picks: { solid: "#ff6a3d", tint: "#ffebe3", deep: "#d4461a" },
  cafes: { solid: "#8b5e3c", tint: "#f3e9e0", deep: "#7a5232" },
  food: { solid: "#e08a1e", tint: "#fdefd9", deep: "#b86a00" },
  sights: { solid: "#5b5bd6", tint: "#ebeafb", deep: "#4b45c2" },
  nature: { solid: "#2f8a5b", tint: "#e2f1e8", deep: "#23744a" },
  stays: { solid: "#2f7fb8", tint: "#e3f0f9", deep: "#1f6698" },
  shopping: { solid: "#c2457a", tint: "#fbe8f0", deep: "#a32a5c" },
  transit: { solid: "#4d5260", tint: "#eceef1", deep: "#3c414c" },
  essentials: { solid: "#d23f3f", tint: "#fde8e8", deep: "#b42f2f" },
  saved: { solid: "#d6336c", tint: "#fce6ee", deep: "#b02a5b" },
  place: { solid: "#4d5260", tint: "#eceef1", deep: "#3c414c" }, // cities, areas, addresses
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));

// On the dark theme the same hue, turned for a dark surface: the tint becomes the solid colour at
// low alpha (it glows faintly instead of glaring), and the deep colour lifts towards the light
// ink so icons and caps stay legible on it. Solid keeps its hue, a touch lighter.
export function darkOf({ solid, deep }) {
  return {
    solid: mix(solid, "#ffffff", 0.08),
    tint: `rgba(${rgb(solid).join(", ")}, 0.22)`,
    deep: mix(deep, "#f3f2ef", 0.52),
  };
}

// CSS custom properties for a palette key, both themes. A `.tt-k` element picks the pair that
// matches the theme into --solid, --tint and --deep (see map.css).
export function kindVars(key) {
  const p = PALETTE[key] || PALETTE.place;
  const d = darkOf(p);
  return {
    "--k-solid": p.solid, "--k-tint": p.tint, "--k-deep": p.deep,
    "--k-solid-dk": d.solid, "--k-tint-dk": d.tint, "--k-deep-dk": d.deep,
  };
}

export const KINDS = {
  sights: { label: "Sights", icon: "landmark", color: PALETTE.sights.solid, noun: "sights", kicker: "Most loved nearby" },
  food: { label: "Food", icon: "restaurant", color: PALETTE.food.solid, noun: "places to eat", kicker: "Popular nearby" },
  cafes: { label: "Cafés", icon: "cup", color: PALETTE.cafes.solid, noun: "cafés", kicker: "Popular nearby" },
  stays: { label: "Stays", icon: "bed", color: PALETTE.stays.solid, noun: "places to stay", kicker: "Well rated nearby" },
  nature: { label: "Nature", icon: "park", color: PALETTE.nature.solid, noun: "parks and nature", kicker: "Green spaces nearby" },
  shopping: { label: "Shopping", icon: "bag", color: PALETTE.shopping.solid, noun: "shops and markets", kicker: "Markets and shops nearby" },
  transit: { label: "Transit", icon: "transit", color: PALETTE.transit.solid, noun: "metro, rail and bus stations", kicker: "Getting around" },
  essentials: { label: "Essentials", icon: "aid", color: PALETTE.essentials.solid, noun: "ATMs, pharmacies and more", kicker: "Close at hand" },
};
export const KIND_ORDER = ["sights", "food", "cafes", "stays", "nature", "shopping", "transit", "essentials"];
// The chips, left to right: Tribe picks first, then the layers in the order people reach for them.
export const CHIP_ORDER = ["cafes", "food", "sights", "nature", "stays", "shopping", "transit", "essentials"];
export const PLACE_COLOR = PALETTE.place.solid; // cities, areas and addresses: no layer

// [key, values (null: any value), kind, icon], most specific first.
const RULES = [
  ["station", ["subway"], "transit", "transit"],
  ["amenity", ["cafe"], "cafes", "cup"],
  ["shop", ["coffee", "tea"], "cafes", "cup"],
  ["amenity", ["restaurant", "fast_food", "food_court", "ice_cream", "bbq", "pub", "bar", "biergarten"], "food", "bowl"],
  ["amenity", ["atm", "bank", "bureau_de_change"], "essentials", "cash"],
  ["amenity", ["pharmacy"], "essentials", "pill"],
  ["shop", ["chemist"], "essentials", "pill"],
  ["amenity", ["hospital", "clinic", "doctors"], "essentials", "aid"],
  ["amenity", ["fuel", "charging_station"], "essentials", "fuel"],
  ["amenity", ["toilets"], "essentials", "wc"],
  ["amenity", ["bus_station"], "transit", "bus"],
  ["highway", ["bus_stop"], "transit", "bus"],
  ["amenity", ["ferry_terminal"], "transit", "transit"],
  ["amenity", ["marketplace"], "shopping", "bag"],
  ["amenity", ["place_of_worship"], "sights", "landmark"],
  ["railway", ["station", "halt", "tram_stop", "subway_entrance"], "transit", "transit"],
  ["public_transport", ["station"], "transit", "transit"],
  ["aeroway", ["aerodrome", "terminal"], "transit", "plane"],
  ["tourism", ["hotel", "hostel", "guest_house", "motel", "apartment", "chalet", "camp_site", "resort"], "stays", "bed"],
  ["tourism", null, "sights", "landmark"],
  ["historic", ["fort", "castle", "city_gate"], "sights", "fort"],
  ["historic", null, "sights", "landmark"],
  ["natural", ["beach", "bay", "water"], "nature", "wave"],
  ["leisure", ["park", "garden", "nature_reserve"], "nature", "leaf"],
  ["natural", null, "nature", "leaf"],
  ["boundary", ["national_park", "protected_area"], "nature", "leaf"],
  ["shop", null, "shopping", "bag"],
  ["place", ["city", "town"], null, "city"],
];

const look = (kind, icon) => ({ kind, icon, color: kind ? KINDS[kind].color : PLACE_COLOR });

// "amenity=cafe" -> { kind: "cafes", icon: "cup", color }. A kind the server already knows
// (what's around asks for one) is used when the tag itself is not recognised.
export function osmKind(tag, fallback = null) {
  const [key, value] = String(tag || "").split("=");
  for (const [k, values, kind, icon] of RULES) {
    if (k === key && value && (!values || values.includes(value))) return look(kind, icon);
  }
  if (fallback && KINDS[fallback]) return look(fallback, KINDS[fallback].icon);
  return look(null, "pin");
}

const TAGS = {
  Heritage: ["sights", "fort"], History: ["sights", "scroll"], Craft: ["sights", "pot"],
  Food: ["food", "bowl"], Nature: ["nature", "leaf"], Shopping: ["shopping", "bag"],
};
// A catalogue place's tag ("Heritage") -> { kind, icon }.
export function tagKind(tag) {
  const hit = TAGS[tag];
  return hit ? { kind: hit[0], icon: hit[1] } : { kind: null, icon: "pin" };
}

// ---- types: what a place is, for its pin's glyph and colour ----
// Each type draws its own glyph in its own colour (the palette key). Essentials, transit and
// sights keep a finer glyph when one is known (a pharmacy's pill, a fort).
export const TYPES = {
  coffee: { icon: "cup", palette: "cafes" },
  tea: { icon: "tea", palette: "cafes" },
  bakery: { icon: "bakery", palette: "food" },
  dessert: { icon: "dessert", palette: "shopping" },
  restaurant: { icon: "restaurant", palette: "food" },
  sight: { icon: "landmark", palette: "sights", fine: ["fort", "scroll", "pot"] },
  park: { icon: "park", palette: "nature" },
  shop: { icon: "bag", palette: "shopping" },
  stay: { icon: "bed", palette: "stays" },
  transit: { icon: "transit", palette: "transit", fine: ["bus", "plane"] },
  essentials: { icon: "aid", palette: "essentials", fine: ["cash", "pill", "fuel", "wc"] },
};
const KIND_TYPE = {
  cafes: "coffee", food: "restaurant", sights: "sight", nature: "park", shopping: "shop",
  stays: "stay", transit: "transit", essentials: "essentials",
};
// A Google type ("South Indian restaurant", "Tea house") -> a type, first match wins.
const TYPE_WORDS = [
  ["dessert", /ice cream|dessert|gelato|sweet|mithai|chocolate|kulfi|falooda|confection|donut|doughnut/],
  ["bakery", /baker|patisserie|pastry|bagel|cake/],
  ["tea", /\btea\b|\bchai\b|teahouse/],
  ["coffee", /coffee|caf[eé]|espresso|roaster/],
  ["essentials", /\batm\b|\bbank\b|pharmacy|chemist|hospital|clinic|doctor|medical|petrol|gas station|fuel|charging|toilet|restroom|bathroom|police/],
  ["transit", /station|airport|terminal|bus stop|\bmetro\b|railway|ferry|transit|depot/],
  ["stay", /hotel|hostel|guest ?house|homestay|resort|lodge|motel|\binn\b|bed and breakfast|accommodation/],
  ["restaurant", /restaurant|food|dhaba|diner|eatery|kitchen|thali|biryani|pizza|burger|grill|\bbar\b|\bpub\b|brew|canteen|tiffin|bistro|meal|takeaway|seafood|noodle|dosa/],
  ["park", /\bparks?\b|garden|lake|beach|forest|nature|reserve|trail|waterfall|\bzoo\b|sanctuary/],
  ["sight", /museum|monument|tomb|fort|palace|temple|mosque|church|gurudwara|gurdwara|shrine|histor|heritage|landmark|attraction|memorial|gallery|ruins|stepwell|cathedral|mausoleum|observatory|craft/],
  ["shop", /shop|store|market|\bmall\b|bazaar|boutique|emporium/],
];
const FINE_WORDS = [
  ["cash", /\batm\b|\bbank\b/], ["pill", /pharmacy|chemist/], ["fuel", /petrol|gas station|fuel|charging/],
  ["wc", /toilet|restroom|bathroom/], ["bus", /\bbus\b/], ["plane", /airport/], ["fort", /\bfort\b/],
];

// -> { type, icon, palette }. A spot with neither a type nor a layer (a city, an address) keeps
// its own icon in the neutral palette, with type null.
export function typeLook(spot) {
  // a place the server could not sort ("other") is a plain pin, whatever its words say
  if (spot?.kind === "other") return { type: null, icon: "pin", palette: "place" };
  const words = String(spot?.type || "").toLowerCase();
  let type = words ? TYPE_WORDS.find(([, re]) => re.test(words))?.[0] : null;
  type ||= KIND_TYPE[spot?.kind] || null;
  if (!type) return { type: null, icon: spot?.icon || "pin", palette: "place" };
  const t = TYPES[type];
  const fineWord = words ? FINE_WORDS.find(([icon, re]) => t.fine?.includes(icon) && re.test(words))?.[0] : null;
  const icon = fineWord || (t.fine?.includes(spot?.icon) ? spot.icon : t.icon);
  return { type, icon, palette: t.palette };
}
