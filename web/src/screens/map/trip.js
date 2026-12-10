// Which trip and day the Map shows, its stops and route. Pure functions.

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

// Legs under about 1 km are walked (the backend adds leg.mode; older trips lack it).
export function legMode(stop, tripMode = "Auto") {
  if (stop?.leg?.mode) return stop.leg.mode;
  return stop?.leg && stop.leg.km < 1 ? "Walk" : tripMode;
}

// The day's stops in visit order, numbered, each with its catalogue place. Unknown ids are left out.
export function dayStops(trip, day, places) {
  const stops = (trip?.days?.[day] || []).filter((s) => places?.[s.id]);
  return stops.map((s, i) => ({ ...s, n: i + 1, place: places[s.id] }));
}

// GeoJSON for the route: one straight line per leg, marked when it is walked.
export function routeLines(stops, tripMode) {
  const features = stops.slice(1).map((s, i) => ({
    type: "Feature",
    properties: { walk: legMode(s, tripMode) === "Walk" },
    geometry: { type: "LineString", coordinates: arc([stops[i].place.lon, stops[i].place.lat], [s.place.lon, s.place.lat]) },
  }));
  return { type: "FeatureCollection", features };
}

// A leg from a to b ([lon, lat]) as a gentle arc: it bends to the left of the way by BEND of its
// length at the middle, so a leg and the one coming back never lie on each other. POINTS + 1
// points; a leg with no length stays two points.
const BEND = 0.1;
const POINTS = 24;
export function arc(a, b) {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180); // a degree of longitude, in latitude degrees
  const dx = (b[0] - a[0]) * k;
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len === 0) return [a, b];
  // control point: the middle, pushed left of the way (-dy, dx) by 2 x BEND x length, so the
  // curve itself passes BEND x length from the chord
  const cx = (a[0] * k + b[0] * k) / 2 + (-dy / len) * 2 * BEND * len;
  const cy = (a[1] + b[1]) / 2 + (dx / len) * 2 * BEND * len;
  const out = [];
  for (let i = 0; i <= POINTS; i += 1) {
    const t = i / POINTS;
    const x = (1 - t) ** 2 * a[0] * k + 2 * (1 - t) * t * cx + t * t * b[0] * k;
    const y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * cy + t * t * b[1];
    out.push(i === 0 ? a : i === POINTS ? b : [+(x / k).toFixed(6), +y.toFixed(6)]);
  }
  return out;
}
