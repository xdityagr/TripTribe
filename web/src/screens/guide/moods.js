// City guide: moods, categories and the best-months ribbon. Pure functions, no React.

export const MOODS = [
  { key: "all", label: "Everything", icon: "spark", match: () => true },
  { key: "heritage", label: "Palaces & heritage", icon: "fort", match: (p) => p.tag === "Heritage" || p.tag === "History" },
  { key: "nature", label: "Nature & gardens", icon: "leaf", match: (p) => p.tag === "Nature" },
  { key: "food", label: "Food trails", icon: "bowl", match: (p) => p.tag === "Food" },
  { key: "craft", label: "Crafts & markets", icon: "bag", match: (p) => p.tag === "Craft" || p.tag === "Shopping" },
  { key: "gems", label: "Hidden gems", icon: "spark", match: (p) => !!p.gem },
  { key: "indoor", label: "Rainy day", icon: "umb", match: (p) => !!p.indoor },
];

export const moodOf = (key) => MOODS.find((m) => m.key === key) || MOODS[0];

// Moods with at least one place in this city ("Everything" always).
export function moodsFor(places) {
  return MOODS.filter((m) => m.key === "all" || places.some(m.match));
}

const ORDER = ["Heritage", "History", "Nature", "Food", "Craft", "Shopping"];
const TITLES = {
  Heritage: "Palaces & heritage", History: "History", Nature: "Gardens & open air",
  Food: "Where to eat", Craft: "Craft", Shopping: "Markets & shops",
};

// [{ tag, title, places }] in a steady order; empty groups dropped.
export function groupByCategory(places) {
  const tags = [...new Set(places.map((p) => p.tag))].sort((a, b) => {
    const i = ORDER.indexOf(a), j = ORDER.indexOf(b);
    return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b);
  });
  return tags.map((tag) => ({ tag, title: TITLES[tag] || tag, places: places.filter((p) => p.tag === tag) }));
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// [10,11,12,1,2,3] -> "Oct – Mar"; [2,3,10,11] -> "Feb – Mar, Oct – Nov"; all -> "All year".
export function monthsLabel(best = []) {
  const on = Array.from({ length: 12 }, (_, i) => best.includes(i + 1));
  if (on.every(Boolean)) return "All year";
  if (!on.some(Boolean)) return "";
  const runs = [];
  for (let i = 0; i < 12; i++) {
    if (!on[i] || on[(i + 11) % 12]) continue;
    let j = i;
    while (on[(j + 1) % 12]) j = (j + 1) % 12;
    runs.push(i === j ? MON[i] : `${MON[i]} – ${MON[j]}`);
  }
  return runs.join(", ");
}

// Twelve cells for the ribbon: { label, best, now }.
export function monthRibbon(best = [], month) {
  return MON.map((m, i) => ({ label: m[0], name: m, best: best.includes(i + 1), now: i + 1 === month }));
}

const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// One line under the ribbon: is now a good time, or when does the season start.
export function seasonLine(best = [], month) {
  if (!best.length) return "";
  if (best.length === 12) return "Good to visit all year";
  if (best.includes(month)) return `${LONG[month - 1]} is a good month to go`;
  for (let i = 1; i < 12; i++) {
    const m = ((month - 1 + i) % 12) + 1;
    if (best.includes(m)) return `Best from ${LONG[m - 1]}`;
  }
  return "";
}

// The place to open the guide with: a sight people plan a day around (longest visit,
// not a hidden gem), falling back to the first place in the list.
export function startHere(places) {
  const pool = places.filter((p) => !p.gem);
  return [...(pool.length ? pool : places)].sort((a, b) => b.minutes - a.minutes)[0] || null;
}

// The usual way of getting around, as a sprite icon.
export const MODE_ICON = { Auto: "auto", Taxi: "car", "Bus / metro": "car2", Walk: "walk" };
