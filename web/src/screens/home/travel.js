// Distances and rough travel times between cities, from coordinates alone.
// Spec section 10: road under about 450 km, flight above, always shown with "about".
import { duration } from "../../app/format.js";

const EARTH_KM = 6371;
const ROAD_UNDER_KM = 450;
const ROAD_DETOUR = 1.2; // roads wind: about a fifth longer than the straight line
const ROAD_KMH = 50; // an Indian highway average, stops included
const FLIGHT_KMH = 750;
const FLIGHT_OVERHEAD_MIN = 35; // taxi, climb and descent

const rad = (d) => (d * Math.PI) / 180;

// Great-circle distance in km between two { lat, lon } points.
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// A city entry in either shape the API uses:
//   catalogue cities: [state, blurb, lat, lon]; home cities: { state, lat, lon, airport }.
export function coordsOf(entry) {
  if (Array.isArray(entry) && typeof entry[2] === "number" && typeof entry[3] === "number")
    return { lat: entry[2], lon: entry[3] };
  if (entry && typeof entry.lat === "number" && typeof entry.lon === "number") return { lat: entry.lat, lon: entry.lon };
  return null;
}

const roundTo = (min, step) => Math.max(step, Math.round(min / step) * step);

// { mode: "road" | "flight", minutes, label } for a straight-line distance.
export function travelEstimate(km) {
  if (km < ROAD_UNDER_KM) {
    const raw = ((km * ROAD_DETOUR) / ROAD_KMH) * 60;
    const minutes = roundTo(raw, raw >= 240 ? 30 : 15);
    return { mode: "road", minutes, label: `about ${duration(minutes)} by road` };
  }
  const minutes = roundTo(FLIGHT_OVERHEAD_MIN + (km / FLIGHT_KMH) * 60, 5);
  return { mode: "flight", minutes, label: `about ${duration(minutes)} flight` };
}

// The nearest city to a point: { name, km }, or null when none has coordinates.
export function nearestCity(point, cities = {}) {
  let best = null;
  for (const [name, entry] of Object.entries(cities)) {
    const c = coordsOf(entry);
    if (!c) continue;
    const km = haversine(point, c);
    if (!best || km < best.km) best = { name, km };
  }
  return best;
}

// "You're in": the nearest catalogue city, but only when it is within maxKm.
export function snapCity(point, cities, maxKm = 40) {
  const near = nearestCity(point, cities);
  return near && near.km <= maxKm ? near.name : null;
}

// Weekend rail: every catalogue city except home, nearest first, each with an estimate.
export function weekendRail(homePoint, catalogue = {}, exclude = []) {
  if (!homePoint) return [];
  const rows = [];
  for (const [city, entry] of Object.entries(catalogue)) {
    const c = coordsOf(entry);
    if (!c || exclude.includes(city)) continue;
    const km = haversine(homePoint, c);
    if (km < 40) continue; // home itself, or close enough to be a day out rather than a weekend
    rows.push({ city, km: Math.round(km), ...travelEstimate(km) });
  }
  return rows.sort((a, b) => a.km - b.km);
}
