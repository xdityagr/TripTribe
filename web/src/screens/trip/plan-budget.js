// What a day costs and what is left to book. Pure functions for the Plan tab.
import { inr } from "../../app/format.js";

const counts = (s) => s.status !== "Skipped";
const people = (trip) => Math.max(1, trip?.members?.length || 1);

// Fees are per person; a ride is shared, so its fare is split across the group.
export function dayCost(stops, places, headcount) {
  const n = Math.max(1, headcount || 1);
  let fees = 0, rides = 0;
  for (const s of stops || []) {
    if (!counts(s)) continue;
    fees += places[s.id]?.fee || 0;
    rides += s.leg?.cost || 0;
  }
  const group = fees * n + rides;
  return { fees, rides, group, each: Math.round(group / n) };
}

// Budget ÷ days ÷ people.
export function dailyBudget(trip) {
  const days = Math.max(1, trip?.duration || trip?.days?.length || 1);
  return Math.round((trip?.budget || 0) / days / people(trip));
}

// The ring and line under the day cards.
export function budgetLine(each, daily) {
  const ring = daily > 0 ? Math.min(1, each / daily) : 0;
  const diff = daily - each;
  let text;
  if (!daily) text = "Set a budget to see how the day compares";
  else if (Math.abs(diff) < 1) text = "Right on your daily budget";
  else if (diff > 0) text = `${inr(diff)} under your daily budget`;
  else text = `${inr(-diff)} over your daily budget`;
  return { ring, text, over: daily > 0 && diff < 0 };
}

// A booking belongs to a place when it names the place (new API) or starts with its name (older notes).
export function isBooked(bookings, day, place) {
  return (bookings || []).some(
    (b) => b.day === day && (b.place ? b.place === place.id : String(b.text || "").startsWith(place.name)),
  );
}
export const expenseName = (place) => `${place.name} tickets`;
export function inExpenses(expenses, day, place) {
  return (expenses || []).some((e) => e.day === day && e.name === expenseName(place));
}

// The "to book" ticket: the day's paid places, the people, and the total still to book.
export function toBook(trip, places, day) {
  const n = people(trip);
  const items = (trip?.days?.[day] || [])
    .filter((s) => counts(s) && (places[s.id]?.fee || 0) > 0)
    .map((s) => {
      const p = places[s.id];
      return {
        id: s.id, place: p, arrival: s.arrival, fee: p.fee, total: p.fee * n,
        booked: isBooked(trip.bookings, day, p),
        expensed: inExpenses(trip.expenses, day, p),
      };
    });
  const open = items.filter((i) => !i.booked);
  return {
    items, people: n,
    open: open.length,
    total: (open.length ? open : items).reduce((a, i) => a + i.total, 0),
    allBooked: items.length > 0 && !open.length,
  };
}

// "3 places, 4 people"
export const bookLine = (count, n) =>
  `${count} ${count === 1 ? "place" : "places"}, ${n} ${n === 1 ? "person" : "people"}`;
