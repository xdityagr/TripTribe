// Which trip and day the Map shows, and how the stops sheet snaps. Pure functions, no React.

const DAY = 86400000;
const ms = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const between = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

// The trip happening now, else the next one coming up. Past trips never.
export function activeTrip(trips, today) {
  const live = (trips || []).filter((t) => t.date);
  const now = live.find((t) => between(t.date, today) >= 0 && between(t.date, today) < (t.duration || 1));
  if (now) return now;
  return live.filter((t) => t.date > today).sort((a, b) => (a.date < b.date ? -1 : 1))[0] || null;
}

// Today's index while the trip runs, else Day 1.
export function dayFor(trip, today) {
  const i = between(trip.date, today);
  return i >= 0 && i < (trip.duration || 1) ? i : 0;
}

// The city to show without a trip: home when it is in the catalogue, else the first city.
export function fallbackCity(cities, home) {
  const names = Object.keys(cities || {});
  return names.includes(home) ? home : names[0] || null;
}

// Legs under about 1 km are walked (the backend adds leg.mode; older trips lack it).
export function legMode(stop, tripMode = "Auto") {
  if (stop?.leg?.mode) return stop.leg.mode;
  return stop?.leg && stop.leg.km < 1 ? "Walk" : tripMode;
}

// The sheet rests at "peek" or "half". offset: px dragged down from half (0 = half,
// travel = peek). Released past the middle, or flicked, it goes that way.
export function snapSheet(offset, velocity, travel) {
  if (velocity > 500) return "peek";
  if (velocity < -500) return "half";
  return offset > travel / 2 ? "peek" : "half";
}

// Filter chips on the map: a category shows matching places in the city as suggestions.
export const FILTERS = [
  { key: "gems", label: "Hidden gems", icon: "spark", match: (p) => p.gem },
  { key: "Food", label: "Food", icon: "bowl", match: (p) => p.tag === "Food" },
  { key: "indoor", label: "Indoor", icon: "roof", match: (p) => p.indoor },
  { key: "Heritage", label: "Heritage", icon: "fort", match: (p) => p.tag === "Heritage" || p.tag === "History" },
  { key: "Nature", label: "Nature", icon: "leaf", match: (p) => p.tag === "Nature" },
  { key: "Shopping", label: "Shops & craft", icon: "bag", match: (p) => p.tag === "Shopping" || p.tag === "Craft" },
];

export const TAG_ICON = { Heritage: "fort", History: "scroll", Nature: "leaf", Food: "bowl", Craft: "pot", Shopping: "bag" };

// Places matching any of the selected filters, minus those already on the day.
export function suggestions(places, city, selected, exclude = []) {
  if (!selected.length) return [];
  const chosen = FILTERS.filter((f) => selected.includes(f.key));
  return Object.values(places || {}).filter(
    (p) => p.city === city && !exclude.includes(p.id) && chosen.some((f) => f.match(p)),
  );
}
