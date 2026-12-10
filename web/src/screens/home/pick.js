// What Home shows, decided from the /api/home payload. Pure functions; `today` is an ISO date.
import { addDays, daysBetween, rangeLabel } from "../../app/format.js";

export const tripEnd = (t) => addDays(t.date, Math.max(1, t.duration || 1) - 1);
const hasDate = (t) => t && typeof t.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t.date);

// Trips not yet over, soonest first.
export function upcomingTrips(trips = [], today) {
  return (trips || []).filter((t) => hasDate(t) && tripEnd(t) >= today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
export const nextTrip = (trips, today) => upcomingTrips(trips, today)[0] || null;
// Trips already over, most recent first.
export function pastTrips(trips = [], today) {
  return (trips || []).filter((t) => hasDate(t) && tripEnd(t) < today).sort((a, b) => (a.date < b.date ? 1 : -1));
}

// "in 4 days", "tomorrow", "today", or "day 2 of 3" while it is on.
export function tripWhen(trip, today) {
  const n = daysBetween(today, trip.date);
  if (n > 1) return `in ${n} days`;
  if (n === 1) return "tomorrow";
  if (n === 0) return "today";
  return `day ${1 - n} of ${trip.duration || 1}`;
}
// The coral kicker on the next-trip card: "IN 4 DAYS · 13–15 DEC".
export function tripKicker(trip, today) {
  return `${tripWhen(trip, today)} · ${rangeLabel(trip.date, trip.duration || 1).replace(/ – /, "–")}`.toUpperCase();
}

const PLACEHOLDER_NAME = /^(friend|traveller|traveler|guest|person|member)\s*\d*$/i;
// "% ready": days with stops (most of it), plus dates, named people and a budget.
export function readiness(trip) {
  const days = Math.max(1, trip.duration || 1);
  const planned = trip.planned_days ?? (trip.stops === 0 ? 0 : days);
  const members = Array.isArray(trip.members) ? trip.members : null;
  const named = members && members.length ? members.filter((n) => !PLACEHOLDER_NAME.test(String(n).trim())).length / members.length : 0;
  const score =
    0.55 * Math.min(1, planned / days) + (hasDate(trip) ? 0.15 : 0) + 0.15 * named + (trip.budget > 0 ? 0.15 : 0);
  return Math.round(100 * Math.min(1, score));
}

// Cities in season this month, catalogue order. Without editorial data, every catalogue city.
export function seasonPicks(cityInfo, catalogue = {}, month, exclude = []) {
  const names = Object.keys(catalogue);
  const inSeason = cityInfo ? names.filter((c) => (cityInfo[c]?.best_months || []).includes(month)) : [];
  const list = inSeason.length ? inSeason : names;
  return [...list.filter((c) => !exclude.includes(c)), ...list.filter((c) => exclude.includes(c))];
}

// What the melt header shows: where you are, else your next trip, else the season's pick.
// What Home shows when it can't show where you are, for the note that says so.
export const insteadOfHere = (focus) =>
  ({ trip: "your next trip", home: "your home city", season: "the season's pick" })[focus.mode] || "the season's pick";

export function headerFocus({ here, home, trips, seasonCity, today }) {
  if (here) return { mode: "here", city: here };
  const trip = nextTrip(trips, today);
  if (trip) return { mode: "trip", city: trip.city, trip };
  if (home) return { mode: "home", city: home };
  return { mode: "season", city: seasonCity };
}

// Travel by mood. Each tile opens the city with the most matching places, and no two tiles
// open the same city while another city is a close match.
export const MOODS = [
  { key: "heritage", label: "Palaces & heritage", tags: ["Heritage", "History"] },
  { key: "nature", label: "Nature & gardens", tags: ["Nature"] },
  { key: "food", label: "Food trails", tags: ["Food"] },
  { key: "craft", label: "Crafts & markets", tags: ["Craft", "Shopping"] },
];
export function moodTiles(places = {}, cityOrder = []) {
  const list = Object.values(places || {});
  const used = new Set();
  return MOODS.map((mood) => {
    const matches = list.filter((p) => mood.tags.includes(p.tag));
    const byCity = cityOrder
      .map((city, i) => ({ city, i, n: matches.filter((p) => p.city === city).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n || a.i - b.i);
    const pick = byCity.find((x) => !used.has(x.city)) || byCity[0];
    if (pick) used.add(pick.city);
    return { ...mood, count: matches.length, city: pick?.city || cityOrder[0] || null };
  });
}

// Hidden gems: the cities you care about first (next trip, where you are), then the catalogue.
export function gemList(places = {}, firstCities = [], cityOrder = []) {
  const rank = (city) => {
    const i = firstCities.indexOf(city);
    return i >= 0 ? i : firstCities.length + Math.max(0, cityOrder.indexOf(city));
  };
  return Object.values(places || {})
    .filter((p) => p.gem)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p.city) - rank(b.p.city) || a.i - b.i)
    .map((x) => x.p);
}
// One gem per city first, so the list is not three stepwells in a row.
export function spreadByCity(list, n) {
  const out = [], seen = new Set();
  for (const p of list) if (!seen.has(p.city) && out.length < n) seen.add(p.city), out.push(p);
  for (const p of list) if (!out.includes(p) && out.length < n) out.push(p);
  return out;
}

// Join a day: upcoming "Join a day" posts from every city, soonest first.
export function joinDays(posts = [], today, n = 3) {
  return (posts || [])
    .filter((p) => p && p.kind === "Join a day" && typeof p.date === "string" && p.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, n);
}

// The trip city for a hidden gem's +: your next trip in that city, if any.
export const tripInCity = (trips, city, today) => upcomingTrips(trips, today).find((t) => t.city === city) || null;

// Stamps on the travel-style card: cities you have been, most recent first.
// The next trip is the empty dashed stamp still to collect.
export function styleStamps(trips = [], today, max = 3) {
  const past = pastTrips(trips, today);
  const next = nextTrip(trips, today);
  const seen = new Set();
  const stamps = [];
  for (const t of past) {
    if (seen.has(t.city) || stamps.length >= max) continue;
    seen.add(t.city);
    stamps.push({ city: t.city, date: t.date });
  }
  return { stamps, next, postmark: past[0]?.date || null };
}

// Weather: "24° Clear" and an icon name from the sprite.
const RAINY = (c) => (c >= 51 && c <= 67) || (c >= 71 && c <= 86) || c >= 95;
export function weatherLine(current) {
  if (!current || typeof current.temp !== "number") return null;
  const icon = RAINY(current.code) ? "rain" : current.is_day === false || current.is_day === 0 ? "moon" : "sun";
  const text = `${Math.round(current.temp)}°` + (current.condition ? ` ${current.condition}` : "");
  return { icon, text, temp: Math.round(current.temp), condition: current.condition || "" };
}
