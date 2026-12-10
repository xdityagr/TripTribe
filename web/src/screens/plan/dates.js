// Date and duration maths for the plan flow. Dates are ISO "YYYY-MM-DD"; all UTC.
import { addDays, daysBetween, shortDate } from "../../app/format.js";

export const MAX_DAYS = 7;

const weekday = (iso) => new Date(iso + "T00:00:00Z").getUTCDay(); // Sunday = 0

// Days in the picked range: a start alone is a day trip.
export function tripDays({ date, end }) {
  if (!date) return 0;
  if (!end) return 1;
  return Math.max(1, Math.min(MAX_DAYS, daysBetween(date, end) + 1));
}

export function nightsLabel(days) {
  const n = days - 1;
  return n < 1 ? "Day trip" : `${n} night${n === 1 ? "" : "s"}`;
}

// "25–27 Dec", "30 Dec–1 Jan", "25 Dec"
export function compactRange(date, days) {
  if (!date) return "";
  if (days <= 1) return shortDate(date);
  const end = addDays(date, days - 1);
  return date.slice(0, 7) === end.slice(0, 7) ? `${+date.slice(8)}–${shortDate(end)}` : `${shortDate(date)}–${shortDate(end)}`;
}

// A known length (from the ask bar) laid onto the first date picked.
export function fitRange(date, days) {
  const n = Math.max(1, Math.min(MAX_DAYS, days || 1));
  return { date, end: addDays(date, n - 1) };
}

// Only days off are marked: festivals on the restricted list are working days.
export function holidayMarks(holidays) {
  const marks = {};
  for (const h of holidays || []) if (h?.date && (!h.kind || h.kind === "Public holiday")) marks[h.date] = "holiday";
  return marks;
}

export const leaveLabel = (n) => (n > 0 ? `take ${n} day${n === 1 ? "" : "s"} off` : "");

// Quick picks under the calendar: the coming weekend, then upcoming long weekends.
export function weekendChips(longWeekends, today, limit = 4) {
  const chips = [];
  for (const w of longWeekends || []) {
    if (!w?.start || !w?.end || w.end < today) continue;
    const date = w.start < today ? today : w.start;
    const end = daysBetween(date, w.end) + 1 > MAX_DAYS ? addDays(date, MAX_DAYS - 1) : w.end;
    const name = (w.holiday || "").split(" · ")[0] || "Long";
    // Leave counts bridge days from the real start; once under way it may no longer apply.
    const leave = date === w.start && w.leave > 0 ? w.leave : 0;
    chips.push({ key: w.start, label: `${name} weekend`, date, end, leave });
  }
  chips.sort((a, b) => (a.date < b.date ? -1 : 1));

  const wd = weekday(today);
  const sunday = wd === 0;
  const sat = sunday ? addDays(today, 6) : wd === 6 ? today : addDays(today, 6 - wd);
  const weekend = { key: "weekend", label: sunday ? "Next weekend" : "This weekend", date: sat, end: addDays(sat, 1), leave: 0 };
  const covered = chips.some((c) => c.date <= weekend.end && c.end >= weekend.date);
  return (covered ? chips : [weekend, ...chips]).slice(0, limit);
}
