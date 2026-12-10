// Directions, sharing and saved map spots. Pure functions (storage is passed in).

const fixed = (v) => Number(v).toFixed(6);

// Google Maps turn-by-turn to the spot, in a new tab (or the Maps app on a phone).
export const directionsUrl = (spot) =>
  `https://www.google.com/maps/dir/?api=1&destination=${fixed(spot.lat)},${fixed(spot.lon)}`;

// { title, text, url } for navigator.share, or the url alone to copy.
export function shareFor(spot, origin = globalThis.location?.origin || "") {
  const words = [spot.name, spot.area, spot.city].filter((x, i, all) => x && all.indexOf(x) === i);
  const url = spot.place
    ? `${origin}/#place/${spot.place.id}`
    : `https://www.google.com/maps/search/?api=1&query=${fixed(spot.lat)},${fixed(spot.lon)}`;
  return { title: spot.name, text: words.join(", "), url };
}

// Places saved from the map that are not in our catalogue live here, whole, so the map can
// show them again. (Catalogue places are saved by id with the rest of the app's saves.)
const KEY = "tt.map.saved";
const FIELDS = ["id", "name", "lat", "lon", "label", "kind", "icon", "area", "city", "state", "hours"];
const keep = (s) => Object.fromEntries(FIELDS.map((k) => [k, s[k] ?? null]));
const valid = (s) => s && typeof s.id === "string" && typeof s.name === "string" && Number.isFinite(s.lat) && Number.isFinite(s.lon);

export function toggleSaved(list, spot) {
  return list.some((s) => s.id === spot.id) ? list.filter((s) => s.id !== spot.id) : [...list, keep(spot)];
}

export function readSaved(store = globalThis.localStorage) {
  try {
    const v = JSON.parse(store.getItem(KEY) || "[]");
    return Array.isArray(v) ? v.filter(valid).map(keep) : [];
  } catch {
    return [];
  }
}

export function writeSaved(list, store = globalThis.localStorage) {
  try {
    store.setItem(KEY, JSON.stringify(list));
  } catch {}
}
