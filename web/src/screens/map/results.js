// Search results and map spots. A "spot" is anything the map can pin and open a card for:
//   { id, source: "tribe" | "city" | "osm" | "saved", name, lat, lon, label, kind, icon, color,
//     area, city, state, hours, place? (catalogue place), gem?, catalogue? (a city we guide) }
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
export function spotFromOsm(r, kind = r.kind) {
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

// Adds km from `from` (where you are) to each spot, when we know it.
export function withDistance(spots, from) {
  if (!from || !Number.isFinite(from.lat)) return spots.map((s) => ({ ...s, km: undefined }));
  return spots.map((s) => ({ ...s, km: haversineKm(from, s) }));
}
