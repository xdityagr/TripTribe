// The home-city list for onboarding: data.home_cities, or the catalogue cities when the
// server does not send home cities yet.
import { coordsOf } from "./travel.js";

// [{ name, state, code, lat, lon }] sorted by name. code is the airport code, when known.
export function homeCityList(homeCities, catalogue = {}) {
  const source = homeCities && Object.keys(homeCities).length ? homeCities : catalogue || {};
  return Object.entries(source)
    .map(([name, entry]) => {
      const c = coordsOf(entry);
      const state = Array.isArray(entry) ? entry[0] : entry?.state || "";
      const code = !Array.isArray(entry) && typeof entry?.airport === "string" ? entry.airport : null;
      return { name, state, code, lat: c?.lat ?? null, lon: c?.lon ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const ALIASES = { bangalore: "Bengaluru", bombay: "Mumbai", madras: "Chennai", calcutta: "Kolkata", cochin: "Kochi", mysore: "Mysuru", "new delhi": "Delhi", gurgaon: "Delhi", gurugram: "Delhi", noida: "Delhi", panjim: "Panaji", goa: "Panaji", poona: "Pune" };

// Search by name, old name, state or airport code. Names that start with the query come first.
export function searchCities(list, query) {
  const q = fold(query).trim();
  if (!q) return list;
  const alias = Object.entries(ALIASES).filter(([k]) => k.startsWith(q)).map(([, v]) => v);
  const scored = list
    .map((c) => {
      const n = fold(c.name);
      const score = n.startsWith(q) ? 0 : alias.includes(c.name) ? 1 : fold(c.code) === q ? 1 : n.includes(q) ? 2 : fold(c.state).includes(q) ? 3 : -1;
      return { c, score };
    })
    .filter((x) => x.score >= 0);
  return scored.sort((a, b) => a.score - b.score || a.c.name.localeCompare(b.c.name)).map((x) => x.c);
}
