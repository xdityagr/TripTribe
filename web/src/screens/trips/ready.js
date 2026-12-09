// How ready a trip's plan is, as a percentage for the ticket ("70% ready").
//
// The formula (spec section 10, the builder's call):
//   days with stops   60  (planned_days / duration)
//   dates set         10
//   people set        15  (every traveller has a real name, not "Friend 2")
//   budget set        15
// The total is rounded to the nearest 5, never shows 100 until everything is done,
// and never shows 0 once something is set.
//
// Returns null when the summary has no plan fields yet (trip summaries from before
// the backend added them), so the ticket can show something else instead.

const WEIGHTS = { days: 60, dates: 10, people: 15, budget: 15 };
const PLACEHOLDER = /^(friend|traveller|traveler|guest|person|member)\s*\d+$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function readyParts(trip) {
  if (!trip || typeof trip.planned_days !== "number") return null;
  const days = Math.max(1, trip.duration || 1);
  const members = Array.isArray(trip.members) ? trip.members : [];
  return {
    days: Math.min(1, Math.max(0, trip.planned_days / days)),
    dates: ISO.test(trip.date || "") ? 1 : 0,
    people: members.length > 0 && members.every((n) => typeof n === "string" && n.trim() && !PLACEHOLDER.test(n.trim())) ? 1 : 0,
    budget: trip.budget > 0 ? 1 : 0,
  };
}

export function readiness(trip) {
  const parts = readyParts(trip);
  if (!parts) return null;
  const total = Object.keys(WEIGHTS).reduce((sum, k) => sum + WEIGHTS[k] * parts[k], 0);
  if (total >= 100) return 100;
  if (total <= 0) return 0;
  const rounded = Math.round(total / 5) * 5;
  return Math.min(95, Math.max(5, rounded));
}

// The one thing that would raise readiness the most, as a short hint, or null when done.
export function nextStep(trip) {
  const parts = readyParts(trip);
  if (!parts) return null;
  if (parts.days < 1) return "Add places to every day";
  if (!parts.people) return "Name your travellers";
  if (!parts.budget) return "Set a budget";
  if (!parts.dates) return "Pick your dates";
  return null;
}
