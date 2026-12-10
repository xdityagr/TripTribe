// The words on the Today tab: the headline, progress and how the day is running.
import { clock, duration } from "../../app/format.js";

const MEALS = [
  [630, "Breakfast"],
  [930, "Lunch"],
  [1080, "Snack time"],
  [1440, "Dinner"],
];
const TAGS = {
  Heritage: "Sightseeing",
  History: "History",
  Craft: "Craft",
  Shopping: "Shopping",
  Nature: "Fresh air",
  Food: "Food",
};
const SHORT = 16; // names longer than this read better as their kind of stop

// "Lunch is / up next." from the next stop's tag and time.
export function headline(place, stop, { done = false, empty = false } = {}) {
  if (empty) return { lead: "A free day,", bold: "all yours." };
  if (done || !place || !stop) return { lead: "That's a wrap", bold: "for today." };
  let what;
  if (place.tag === "Food") what = MEALS.find(([until]) => stop.arrival < until)[1];
  else if (place.name.length <= SHORT) what = place.name;
  else what = TAGS[place.tag] || "Your next stop";
  return { lead: `${what} is`, bold: "up next." };
}

// One segment per stop: done, skip, next or todo.
export function progress(stops) {
  const next = stops.findIndex((s) => s.status === "Planned");
  return {
    total: stops.length,
    done: stops.filter((s) => s.status !== "Planned").length,
    next,
    segments: stops.map((s, i) =>
      s.status === "Visited" ? "done" : s.status === "Skipped" ? "skip" : i === next ? "next" : "todo"),
  };
}

export const leaveBy = (stop) => stop.arrival - (stop.leg?.minutes || 0);

// Minutes behind the plan (0 when on time). Only meaningful on the road.
export function lateBy(stop, now) {
  if (!stop || now == null) return 0;
  return Math.max(0, Math.round(now - leaveBy(stop)));
}

// A Change-the-day delay rounded up to the next quarter hour.
export const delayPreset = (late) => Math.min(240, Math.max(15, Math.ceil(late / 15) * 15));

// "2 of 5 done · on time" / "… · running 25 min late"
export function paceLine({ done, total }, late, live) {
  const count = `${done} of ${total} done`;
  if (!live) return count;
  return late >= 10 ? `${count} · running ${duration(late)} late` : `${count} · on time`;
}

// The glass chip on the next stop's photo.
export function nextChip(stop, now) {
  const by = leaveBy(stop);
  if (now == null) return `${clock(stop.arrival)} · leave by ${clock(by, { suffix: false })}`;
  if (now < by) return `In ${duration(Math.round(stop.arrival - now))} · leave by ${clock(by, { suffix: false })}`;
  if (now < stop.arrival) return `Leave now · there by ${clock(stop.arrival, { suffix: false })}`;
  if (now < stop.end) return `On now · until ${clock(stop.end, { suffix: false })}`;
  return `Was due at ${clock(stop.arrival, { suffix: false })}`;
}

// What the new day changes, for the before → after view.
export function compareDays(before, after) {
  const was = new Map(before.map((s) => [s.id, s]));
  const now = new Set(after.map((s) => s.id));
  const added = after.filter((s) => !was.has(s.id)).length;
  const dropped = before.filter((s) => !now.has(s.id)).length;
  const moved = after.filter((s) => was.has(s.id) && was.get(s.id).arrival !== s.arrival).length;
  const parts = [];
  if (added) parts.push(`${added} swapped in`);
  if (moved) parts.push(`${moved} re-timed`);
  if (dropped) parts.push(`${dropped} dropped`);
  return { was, now, summary: parts.join(" · ") || "Nothing needs to change" };
}

// The end-of-day line: "All 4 stops visited." or "3 visited, 1 skipped."
export function wrapLine(stops) {
  const seen = stops.filter((s) => s.status === "Visited").length;
  const skipped = stops.filter((s) => s.status === "Skipped").length;
  const n = stops.length;
  if (!skipped) return n === 1 ? "Your 1 stop is visited." : `All ${n} stops visited.`;
  if (!seen) return n === 1 ? "Your 1 stop was skipped." : n === 2 ? "Both stops skipped." : `All ${n} stops skipped.`;
  return `${seen} visited, ${skipped} skipped.`;
}
