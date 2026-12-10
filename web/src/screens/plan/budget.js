// Budget step: asked per person per day, sent to the API as the trip total in rupees.

export const DEFAULT_DAY_COST = 2500;
export const MIN_DAY = 100;
export const MAX_DAY = 200000;
const API_MAX = 10000000;

export function dayCost(data, city) {
  const v = data?.city_info?.[city]?.day_cost;
  return typeof v === "number" && v > 0 ? v : null;
}

const round = (v) => (v < 10000 ? Math.round(v / 100) * 100 : Math.round(v / 500) * 500);

export function presets(anchor) {
  const base = anchor || DEFAULT_DAY_COST;
  return [
    { key: "simple", label: "Simple", note: "Local food, shared rides", value: round(base) },
    { key: "comfort", label: "Comfort", note: "Good tables, cabs when tired", value: round(base * 1.6) },
    { key: "splurge", label: "Splurge", note: "The best of everything", value: round(base * 2.6) },
  ];
}

export function tripTotal(perDay, people, days) {
  return Math.max(1, Math.min(API_MAX, Math.round((perDay || 0) * (people || 1) * (days || 1))));
}

const stepOf = (v) => (v < 2000 ? 100 : v < 10000 ? 500 : 1000);

// One press of + or −, snapping to a round number.
export function nudge(value, dir) {
  const v = Math.max(MIN_DAY, Math.min(MAX_DAY, value || MIN_DAY));
  const s = stepOf(dir > 0 ? v : v - 1);
  const next = dir > 0 ? Math.floor(v / s) * s + s : Math.ceil(v / s) * s - s;
  return Math.max(MIN_DAY, Math.min(MAX_DAY, next));
}

export function parseAmount(text) {
  const digits = String(text || "").replace(/\D/g, "");
  if (!digits) return null;
  return Math.min(MAX_DAY, +digits);
}
