// Which of your trips someone can still be added to. Pure.
import { addDays } from "../../app/format.js";

// Trips that haven't ended by `today`, soonest first; undated ones last.
export function openTrips(trips = [], today) {
  return (Array.isArray(trips) ? trips : [])
    .filter((t) => t && t.id && (!t.date || addDays(t.date, Math.max(0, (t.duration || 1) - 1)) >= today))
    .sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
}
