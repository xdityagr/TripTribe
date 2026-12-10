// Where the Map opens. Pure ranking: the screen reads storage and the device, this decides.
//   1. a trip running today: its city
//   2. the city Home shows: picked by hand (tt.here.manual), else located (tt.here)
//   3. the device's position, when location is already allowed
//   4. the profile's home city
//   5. Delhi
import { coordsOf } from "../home/travel.js";
import { haversineKm } from "../place/near.js";
import { inIndia } from "./geom.js";

export const DELHI = { name: "Delhi", lat: 28.6139, lon: 77.209 };
export const DEVICE_ZOOM = 13.5; // a neighbourhood: streets, with room around them

// The map is built from where it should open, then takes a moment to load. If the device answered
// in between, the start changed after the map read it: where to go once it is ready, or null.
export function catchUp(built, wanted) {
  if (!built || !wanted) return null;
  const same = Math.abs(built.lat - wanted.lat) < 1e-7 && Math.abs(built.lon - wanted.lon) < 1e-7 && built.zoom === wanted.zoom;
  return same ? null : wanted;
}
const HERE_KEY = "tt.here";
const HERE_FRESH_MS = 30 * 60 * 1000; // as Home: a located city older than this is asked again

const DAY = 86400000;
const ms = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

// The trip whose dates include today, if any.
export function tripToday(trips, today) {
  return (trips || []).find((t) => {
    if (!t?.date) return false;
    const i = Math.round((ms(today) - ms(t.date)) / DAY);
    return i >= 0 && i < (t.duration || 1);
  }) || null;
}

// { lat, lon } for a catalogue city ([state, blurb, lat, lon]) or a home-list city ({ lat, lon }).
export function cityPoint(name, cities, homeCities) {
  if (!name) return null;
  return coordsOf(cities?.[name]) || coordsOf(homeCities?.[name]) || null;
}

// Our guide's cities nearest to p first; only those within maxKm when it is given.
export function nearestCities(p, cities, maxKm = Infinity) {
  if (!p || !Number.isFinite(p.lat)) return [];
  return Object.keys(cities || {})
    .map((name) => ({ name, at: cityPoint(name, cities) }))
    .filter((c) => c.at)
    .map((c) => ({ name: c.name, km: haversineKm(p, c.at) }))
    .filter((c) => c.km <= maxKm)
    .sort((a, b) => a.km - b.km)
    .map((c) => c.name);
}

// { source, city?, trip?, lat, lon, zoom }
export function openOn({ trips, today, manual, located, device, home, cities, homeCities, now = Date.now() }) {
  const trip = tripToday(trips, today);
  const tripAt = trip && cityPoint(trip.city, cities, homeCities);
  if (tripAt) return { source: "trip", trip, city: trip.city, ...tripAt, zoom: 13 };

  if (manual) {
    const at = cityPoint(manual, cities, homeCities);
    if (at) return { source: "picked", city: manual, ...at, zoom: 12.5 };
  }
  if (located?.status === "here" && located.city && now - (located.at || 0) < HERE_FRESH_MS) {
    const at = cityPoint(located.city, cities, homeCities);
    if (at) return { source: "located", city: located.city, ...at, zoom: 12.5 };
  }
  if (device && inIndia(device)) return { source: "device", lat: device.lat, lon: device.lon, zoom: DEVICE_ZOOM };

  const homeAt = cityPoint(home, cities, homeCities);
  if (homeAt) return { source: "home", city: home, ...homeAt, zoom: 12.5 };
  return { source: "default", city: DELHI.name, lat: DELHI.lat, lon: DELHI.lon, zoom: 12 };
}

// The city Home located, as it keeps it in session storage.
export function readLocated(store = globalThis.sessionStorage) {
  try {
    const v = JSON.parse(store.getItem(HERE_KEY));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}
