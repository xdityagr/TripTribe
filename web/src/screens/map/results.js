// Search results and map spots. A "spot" is anything the map can pin and open a card for:
//   { id, source: "tribe" | "city" | "osm" | "google" | "saved", name, lat, lon, label, kind, icon,
//     color, area, city, state, hours, place? (catalogue place), gem?, catalogue? (a city we guide),
//     googleId?, photo? (a place's own photo from Google, see photoAt) }
// A Google spot (spotFromGoogle) also has type, rating, ratings, price, openNow, closesAt, address.
// Pure functions, no React.
import { haversineKm } from "../place/near.js";
import { KINDS, PLACE_COLOR, osmKind, tagKind } from "./kinds.js";
import { coordsOf } from "../home/travel.js";

export const fold = (s) =>
  String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’‘`]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();

export function spotFromPlace(p) {
  const { kind, icon } = tagKind(p.tag);
  return {
    id: "place:" + p.id, source: "tribe", name: p.name, lat: p.lat, lon: p.lon, label: p.tag, kind, icon,
    color: kind ? KINDS[kind].color : PLACE_COLOR, area: null, city: p.city, state: null, hours: null,
    gem: !!p.gem, place: p,
  };
}

export function spotFromCity(name, entry, catalogue) {
  const at = coordsOf(entry) || {};
  const state = Array.isArray(entry) ? entry[0] : entry?.state || null;
  return {
    id: "city:" + name, source: "city", name, lat: at.lat, lon: at.lon, label: "City", kind: null, icon: "city",
    color: PLACE_COLOR, area: null, city: name, state, hours: null, catalogue: !!catalogue,
  };
}

// A /api/geo result (search or nearby) -> a spot. `kind` is the layer it was asked for, if any.
// A spot already made from a Google place (useNearby hands those back) stays as it is.
export function spotFromOsm(r, kind = r.kind) {
  if (r?.source === "google") return r;
  const look = osmKind(r.tag, kind);
  return {
    id: "osm:" + r.id, source: "osm", name: r.name, lat: r.lat, lon: r.lon, label: r.category || "Place",
    kind: look.kind, icon: look.icon, color: look.color, area: r.area || null, city: r.city || null,
    state: r.state || null, hours: r.hours || null, notable: !!r.notable,
  };
}

// Our own cities and places whose names match, best first: whole name, then a word, then anywhere.
export function localMatches(query, { places, cities, homeCities }, limit = 6) {
  const q = fold(query);
  if (q.length < 2) return [];
  const score = (name) => {
    const n = fold(name);
    if (n.startsWith(q)) return 0;
    if (n.split(" ").some((w) => w.startsWith(q))) return 1;
    return n.replace(/ /g, "").includes(q.replace(/ /g, "")) ? 2 : -1;
  };
  const rows = [];
  const seen = new Set();
  for (const [name, entry] of Object.entries(cities || {})) {
    seen.add(name);
    rows.push({ spot: spotFromCity(name, entry, true), score: score(name), city: 0 });
  }
  for (const [name, entry] of Object.entries(homeCities || {})) {
    if (!seen.has(name)) rows.push({ spot: spotFromCity(name, entry, false), score: score(name), city: 0 });
  }
  for (const p of Object.values(places || {})) rows.push({ spot: spotFromPlace(p), score: score(p.name), city: 1 });
  return rows
    .filter((r) => r.score >= 0 && Number.isFinite(r.spot.lat))
    .sort((a, b) => a.score - b.score || a.city - b.city || a.spot.name.localeCompare(b.spot.name))
    .slice(0, limit)
    .map((r) => r.spot);
}

const CITYISH = new Set(["City", "Town", "Village"]);
// "Humayun’s Tomb" = "Humayun Tomb", "Lodhi Gardens" = "Lodhi Garden"; "Khan Market kitchens" ≠ "Khan Market".
const stem = (s) => fold(s).split(" ").map((w) => w.replace(/s$/, "")).join(" ");
const sameName = (a, b) => stem(a) === stem(b);

// Our results first, then the server's without anything we already show.
export function mergeResults(local, remote) {
  const out = [...local];
  const ids = new Set(local.map((s) => s.id));
  for (const r of remote || []) {
    const s = r.source ? r : spotFromOsm(r);
    if (ids.has(s.id)) continue;
    const dupe = out.some((o) => {
      if (!sameName(o.name, s.name)) return false;
      const cities = (o.source === "city") + CITYISH.has(s.label);
      if (cities === 1) return false; // a city and a place that share a name
      return haversineKm(o, s) < (cities ? 40 : 1.5);
    });
    if (dupe) continue;
    ids.add(s.id);
    out.push(s);
  }
  return out;
}

// ---- Google Places (backend/places.py) ----
// A place from /api/places/nearby or /search:
//   { id, name, kind, type, lat, lon, rating, ratings, price (1-4 | null), openNow, closesAt,
//     address, photo: { url: "/api/places/photo?name=…&w=800", width, height, author } | null }

// Google's place types (or their words) that have a glyph of their own; the rest take their kind's.
const TYPE_ICONS = {
  atm: "cash", bank: "cash", pharmacy: "pill", drugstore: "pill", chemist: "pill", hospital: "aid",
  doctor: "aid", medical_clinic: "aid", gas_station: "fuel", electric_vehicle_charging_station: "fuel",
  public_bathroom: "wc", toilet: "wc", bus_station: "bus", bus_stop: "bus", airport: "plane",
  international_airport: "plane", beach: "wave", fort: "fort", castle: "fort", museum: "scroll",
  art_gallery: "pot", hindu_temple: "landmark", mosque: "landmark", church: "landmark",
};
const typeKey = (t) => String(t || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
// "coffee_shop" -> "Coffee shop"; words already ("Coffee shop") stay as they are.
export function typeLabel(t) {
  const s = String(t || "").trim();
  if (!s) return null;
  if (!/_/.test(s) && s !== s.toLowerCase()) return s;
  const words = s.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// A Google place -> a spot. Its id is "g:<googleId>", so it never meets a catalogue or OSM id.
// `kind` is the layer it was asked for, when the place doesn't say. Null when it can't be pinned.
export function spotFromGoogle(p, kind = p?.kind) {
  if (!p || typeof p.id !== "string" || !p.id || !Number.isFinite(p.lat) || !Number.isFinite(p.lon)) return null;
  const k = KINDS[p.kind] ? p.kind : KINDS[kind] ? kind : null;
  const label = typeLabel(p.type) || (k ? KINDS[k].label : "Place");
  const num = (v) => (Number.isFinite(v) ? v : null);
  return {
    id: "g:" + p.id, source: "google", googleId: p.id, name: String(p.name || label), lat: p.lat, lon: p.lon,
    label, kind: k, icon: TYPE_ICONS[typeKey(p.type)] || (k ? KINDS[k].icon : "pin"), color: k ? KINDS[k].color : PLACE_COLOR,
    area: null, city: null, state: null, hours: null, notable: (num(p.ratings) || 0) >= 1000,
    type: p.type || null, rating: num(p.rating), ratings: num(p.ratings),
    price: Number.isInteger(p.price) && p.price >= 1 && p.price <= 4 ? p.price : null,
    openNow: typeof p.openNow === "boolean" ? p.openNow : null, closesAt: p.closesAt || null,
    address: p.address || null, photo: placePhoto(p.photo),
  };
}
export const spotsFromGoogle = (places, kind) => (Array.isArray(places) ? places : []).map((p) => spotFromGoogle(p, kind)).filter(Boolean);

// A photo's or review's author, as Google credits them: { name, uri } (either may be null), or null.
export function personOf(a) {
  if (!a || typeof a !== "object") return null;
  const name = typeof a.name === "string" && a.name.trim() ? a.name : null;
  const uri = typeof a.uri === "string" && /^https?:\/\//i.test(a.uri) ? a.uri : null;
  return name || uri ? { name, uri } : null;
}

// The place's own photo, only as the server serves it (/api/places/photo), or null.
export function placePhoto(ph) {
  if (!ph || typeof ph.url !== "string" || !/^\/api\/places\/photo\?/.test(ph.url)) return null;
  const author = personOf(ph.author);
  return { url: ph.url, width: Number(ph.width) || null, height: Number(ph.height) || null, author };
}

// The widths the photo endpoint is asked for, so the server and browser caches share them.
export const PHOTO_WIDTHS = [160, 400, 800, 1200];
// A place photo's url at a width (px): the smallest of PHOTO_WIDTHS at least that wide. Only
// the place's own photo; null when there is none.
export function photoAt(photo, width = 800) {
  const url = typeof photo === "string" ? photo : photo?.url;
  if (typeof url !== "string" || !url) return null;
  const w = PHOTO_WIDTHS.find((x) => x >= width) || PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1];
  return /([?&])w=[^&#]*/.test(url) ? url.replace(/([?&])w=[^&#]*/, `$1w=${w}`) : `${url}${url.includes("?") ? "&" : "?"}w=${w}`;
}

// The Google id of a spot: given, or read from a "g:" id (a saved spot keeps only its id).
export const googleIdOf = (spot) =>
  spot?.googleId || (typeof spot?.id === "string" && spot.id.startsWith("g:") && spot.id.length > 2 ? spot.id.slice(2) : null);

// The circle /api/places/nearby is asked about for a box [w, s, e, n]: its middle, and a radius
// (m) that reaches the corners, within what the server takes (200 m to 5 km).
export function nearbyCircle([w, s, e, n]) {
  const centre = { lat: (s + n) / 2, lon: (w + e) / 2 };
  const m = haversineKm(centre, { lat: n, lon: e }) * 1000;
  return { lat: centre.lat, lon: centre.lon, radius: Math.round(Math.max(200, Math.min(5000, m))) };
}

// ---- Tribe picks on Google ----
// Our guide's places learn their Google id and photo from one POST /api/places/picks for those
// in reach (the server takes 20 at a time, and links only catalogue ids: the key is the
// catalogue place's id, and the server reads its name and position from the catalogue). What
// was asked is remembered for the session (`memo`: key -> pick or null), so the same view never
// asks twice.
export const PICKS_MAX = 20;
export const pickKey = (spot) => (spot?.place?.id != null ? String(spot.place.id) : null);

// The items still to ask about: guide places not in `memo` nor in `asking`, once each, at most `max`.
export function picksToAsk(spots, memo, asking = new Set(), max = PICKS_MAX) {
  const out = [];
  const seen = new Set();
  for (const s of spots || []) {
    const key = pickKey(s);
    if (!key || seen.has(key) || memo.has(key) || asking.has(key) || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
    seen.add(key);
    out.push({ key, name: s.name, lat: s.lat, lon: s.lon });
    if (out.length >= max) break;
  }
  return out;
}

// Keeps the answer for every item asked: its pick { id, photo }, or null when Google has none.
export function recordPicks(memo, items, picks) {
  for (const { key } of items) {
    const p = picks?.[key];
    memo.set(key, p && typeof p.id === "string" && p.id ? { id: p.id, photo: placePhoto(p.photo) } : null);
  }
  return memo;
}

// A guide place with what Google knows of it, when it knows it.
export function withPick(spot, memo) {
  const pick = memo.get(pickKey(spot));
  return pick ? { ...spot, googleId: pick.id, photo: pick.photo } : spot;
}

// Adds km from `from` (where you are) to each spot, when we know it.
export function withDistance(spots, from) {
  if (!from || !Number.isFinite(from.lat)) return spots.map((s) => ({ ...s, km: undefined }));
  return spots.map((s) => ({ ...s, km: haversineKm(from, s) }));
}
