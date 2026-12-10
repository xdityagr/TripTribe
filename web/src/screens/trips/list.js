// Sorting trip summaries into what is coming up and what is a memory.
import { addDays, daysBetween } from "../../app/format.js";

const valid = (t) => t && /^\d{4}-\d{2}-\d{2}$/.test(t.date || "");

// Last day of a trip (inclusive).
export const tripEnd = (t) => addDays(t.date, Math.max(1, t.duration || 1) - 1);

// upcoming: trips not yet over (the one under way first), soonest first.
// past: trips that ended before today, most recent first.
export function splitTrips(trips = [], today) {
  const ok = trips.filter(valid);
  const upcoming = ok.filter((t) => tripEnd(t) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = ok.filter((t) => tripEnd(t) < today).sort((a, b) => tripEnd(b).localeCompare(tripEnd(a)));
  return { upcoming, past };
}

// The chip on the ticket's photo: { text, live }.
export function whenLabel(t, today) {
  const until = daysBetween(today, t.date);
  if (until > 1) return { text: `In ${until} days`, live: false };
  if (until === 1) return { text: "Tomorrow", live: false };
  if (until === 0) return { text: "Starts today", live: true };
  const day = 1 - until;
  const days = Math.max(1, t.duration || 1);
  if (day <= days) return { text: `Day ${day} of ${days}`, live: true };
  return { text: "Ended", live: false };
}

// Where a memory bubble goes: the shared story when there is one, else the trip's journal.
export const memoryRoute = (t) => (t.story ? `story/${t.story}` : `trip/${t.id}/journal`);

// "in 15 days" for the slim rows.
export function untilLabel(t, today) {
  const until = daysBetween(today, t.date);
  if (until > 1) return `in ${until} days`;
  if (until === 1) return "tomorrow";
  if (until === 0) return "today";
  return "under way";
}
