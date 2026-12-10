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
