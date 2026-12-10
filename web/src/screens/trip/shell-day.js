// Which day of a trip to show. Pure helpers for the trip shell and the Today tab.
import { daysBetween } from "../../app/format.js";

const length = (trip) => Math.max(1, trip?.days?.length || trip?.duration || 1);

// The trip's day by the calendar (0-based), or -1 when today is outside the trip.
export function liveDayIndex(trip, today) {
  if (!trip?.date || !today) return -1;
  const i = daysBetween(trip.date, today);
  return i >= 0 && i < length(trip) ? i : -1;
}

export function tripPhase(trip, today) {
  if (!trip?.date || !today) return "before";
  const i = daysBetween(trip.date, today);
  return i < 0 ? "before" : i < length(trip) ? "live" : "after";
}

// A stored choice wins while it is a real day; else today's day on the road; else Day 1.
export function initialDay(trip, stored, today) {
  const n = length(trip);
  if (Number.isInteger(stored) && stored >= 0 && stored < n) return stored;
  const live = liveDayIndex(trip, today);
  return live >= 0 ? live : 0;
}

export const clampDay = (trip, d) => Math.min(Math.max(0, d | 0), length(trip) - 1);

export const dayStoreKey = (id) => `tt.trip.day.${id}`;
export function readDay(id) {
  try {
    const v = JSON.parse(sessionStorage.getItem(dayStoreKey(id)));
    return Number.isInteger(v) ? v : null;
  } catch {
    return null;
  }
}
export function writeDay(id, d) {
  try {
    sessionStorage.setItem(dayStoreKey(id), JSON.stringify(d));
  } catch {}
}
