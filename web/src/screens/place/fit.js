// Where a place fits into a trip. Pure functions, no React.
import { haversineKm } from "./near.js";

const DAY = 86400000;
const ms = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const between = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

// Trips in `city` that have not ended yet, soonest first.
export function tripsInCity(trips, city, today) {
  return (trips || [])
    .filter((t) => t.city === city && t.date && between(today, t.date) + (t.duration || 1) - 1 >= 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// The first day of the trip that is still ahead (today's index while the trip runs).
export function firstOpenDay(trip, today) {
  const i = between(trip.date, today);
  return i > 0 ? Math.min(i, (trip.duration || 1) - 1) : 0;
}

// { day, stop } when the place is already planned, else null.
export function placeInTrip(trip, id) {
  for (let d = 0; d < (trip?.days || []).length; d++) {
    const stop = trip.days[d].find((s) => s.id === id);
    if (stop) return { day: d, stop };
  }
  return null;
}

export function partOfDay(min) {
  return min < 720 ? "morning" : min < 1020 ? "afternoon" : "evening";
}

// Cheapest place to insert `place` into a day's stops by added distance, and a rough arrival time.
// base: { lat, lon } where the day starts and ends; start: minutes the day starts.
export function bestSlot(day, place, places, base, start = 540) {
  const at = (i) => (i < 0 || i >= day.length ? base : places[day[i].id] || base);
  let best = { index: 0, extra: Infinity };
  for (let i = 0; i <= day.length; i++) {
    const prev = at(i - 1), next = at(i);
    const extra = haversineKm(prev, place) + haversineKm(place, next) - haversineKm(prev, next);
    if (extra < best.extra - 1e-9) best = { index: i, extra };
  }
  const ready = best.index === 0 ? start + 15 : day[best.index - 1].end + 20;
  return { index: best.index, minutes: Math.max(ready, place.opens ?? 0) };
}

// fits[d] is the radar answer for day d: { placeId: extra travel minutes } for places that fit.
// The best day is the one that adds the least travel, then the lighter day, then the earlier one.
export function pickBestDay(trip, fits, placeId, today) {
  const from = firstOpenDay(trip, today);
  let best = null;
  for (let d = from; d < (trip.days || []).length; d++) {
    const extra = fits?.[d]?.[placeId];
    if (extra === undefined || extra === null) continue;
    const stops = trip.days[d].length;
    if (!best || extra < best.extra || (extra === best.extra && stops < best.stops)) best = { day: d, extra, stops };
  }
  return best && { day: best.day, extra: best.extra };
}
