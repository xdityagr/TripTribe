// Trip Brain gap slots: free windows inside a day where another stop could fit.
// Pure functions shared by the Plan and Today tabs.
import { clock, duration } from "../../app/format.js";

export const MIN_GAP = 30; // minutes of free time before a slot is offered
export const BUFFER = 10; // the engine leaves 10 minutes after each visit
export const BACK = 30; // rough time to get back to base at the end of the day

// stops: the day's stops in order ({ arrival, end, leg: { minutes } }).
// start / end: the trip's day window in minutes. now: optional, ignores time already gone.
// Returns [{ index, at, minutes }]: index is the position a new stop would take.
export function findGaps(stops, { start = 540, end = 1080, now = null, min = MIN_GAP } = {}) {
  const windows = [];
  if (!stops.length) windows.push({ index: 0, at: start, until: end - BACK });
  else {
    windows.push({ index: 0, at: start, until: stops[0].arrival - legMinutes(stops[0]) });
    for (let i = 1; i < stops.length; i++)
      windows.push({ index: i, at: stops[i - 1].end + BUFFER, until: stops[i].arrival - legMinutes(stops[i]) });
    const last = stops[stops.length - 1];
    windows.push({ index: stops.length, at: last.end + BUFFER, until: end - BACK });
  }
  return windows
    .map(({ index, at, until }) => {
      const from = now == null ? at : Math.max(at, now);
      return { index, at: from, minutes: Math.round(until - from) };
    })
    .filter((g) => g.minutes >= min);
}

const legMinutes = (stop) => stop?.leg?.minutes || 0;

// "40 free min at 2:05", "2 h 30 free at 11:10" (shown as an uppercase kicker).
export function gapLabel(gap, { whole = false } = {}) {
  if (whole) return "Free day";
  const time = clock(gap.at, { suffix: false });
  if (gap.minutes < 60) return `${gap.minutes} free min at ${time}`;
  return `${duration(roundTo(gap.minutes, 15)).replace(/ m$/, "")} free at ${time}`;
}
const roundTo = (n, step) => Math.floor(n / step) * step;

// Query string for GET /api/trips/<id>/options.
export const optionsQuery = (day, gap) => `day=${day}&at=${Math.round(gap.at)}&window=${Math.max(1, Math.min(720, gap.minutes))}`;

// The first suggested place that is not already somewhere in the trip, or not offered elsewhere.
export function pickSuggestion(options, taken) {
  if (!Array.isArray(options)) return null;
  return options.find((o) => o && o.place && !taken.has(o.place)) || null;
}

// Place ids anywhere in the trip.
export const tripPlaceIds = (days) => new Set((days || []).flat().map((s) => s.id));
