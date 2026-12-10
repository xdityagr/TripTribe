// The map's layers ("kinds" of place), and how an OpenStreetMap tag or a catalogue tag maps to
// one. Pure data and functions, no React. Colours are deep enough for a white icon on top.

export const KINDS = {
  sights: { label: "Sights", icon: "landmark", color: "#7048e8", noun: "sights" },
  food: { label: "Food", icon: "bowl", color: "#d97706", noun: "places to eat" },
  cafes: { label: "Cafés", icon: "cup", color: "#8b5e3c", noun: "cafés" },
  stays: { label: "Stays", icon: "bed", color: "#3b5bdb", noun: "places to stay" },
  nature: { label: "Nature", icon: "leaf", color: "#2e9c6a", noun: "parks and nature" },
  shopping: { label: "Shopping", icon: "bag", color: "#d6336c", noun: "shops and markets" },
  transit: { label: "Transit", icon: "transit", color: "#0b7d8c", noun: "metro, rail and bus stations" },
  essentials: { label: "Essentials", icon: "aid", color: "#e03131", noun: "ATMs, pharmacies and more" },
};
export const KIND_ORDER = ["sights", "food", "cafes", "stays", "nature", "shopping", "transit", "essentials"];
export const PLACE_COLOR = "#4d5260"; // cities, areas and addresses: no layer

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
