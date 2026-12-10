// Which trip and day the Map shows, its stops and route, and how the sheet snaps. Pure functions.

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

// The sheet rests at "peek" or "half". offset: px dragged down from half (0 = half,
// travel = peek). Released past the middle, or flicked, it goes that way.
export function snapSheet(offset, velocity, travel) {
  if (velocity > 500) return "peek";
  if (velocity < -500) return "half";
  return offset > travel / 2 ? "peek" : "half";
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
    geometry: { type: "LineString", coordinates: [[stops[i].place.lon, stops[i].place.lat], [s.place.lon, s.place.lat]] },
  }));
  return { type: "FeatureCollection", features };
}
