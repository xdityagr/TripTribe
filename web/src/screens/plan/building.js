// The building screen's live checklist and Day 1 preview, plus nav-stack maths.
import { clock, duration } from "../../app/format.js";
import { interestsText } from "./draft.js";

const RIDES = { Walk: "walking routes", Auto: "auto rides", Taxi: "taxi rides", "Private car": "drives", "Bus / metro": "bus and metro hops" };

// Four steps, each with words while it runs and once it is done.
export function checklist(trip, draft, data) {
  const what = interestsText(draft?.interests);
  const day1 = trip?.days?.[0] || [];
  const count = (trip?.days || []).reduce((n, d) => n + d.length, 0);
  const name = (s) => data?.places?.[s?.id]?.name;
  const first = name(day1[0]);
  const last = day1.length > 1 ? day1.at(-1) : null;
  const rides = RIDES[trip?.mode] || "rides";
  return [
    {
      run: `Picking places for ${what}`,
      done: count ? `Picked ${count} ${count === 1 ? "place" : "places"} for ${what}` : `Looked through every place for ${what}`,
    },
    {
      run: "Finding the best hour for each stop",
      done: last && name(last) ? `Fitted in ${name(last)}` : "Found the best hour for each stop",
      em: last && name(last) ? clock(last.arrival) : "",
    },
    {
      run: first ? `Checking ${first} opening hours` : "Checking opening hours",
      done: first ? `Checked ${first} opening hours` : "Checked opening hours",
    },
    { run: "Planning rides between stops", done: `Planned ${rides} between stops` },
  ];
}

export function dayOneRows(trip, data, max = 3) {
  return (trip?.days?.[0] || []).slice(0, max).flatMap((s) => {
    const place = data?.places?.[s.id];
    if (!place) return [];
    return [{ id: s.id, place, name: place.name, meta: `${clock(s.arrival)} · ${duration(s.end - s.arrival)} · ${place.indoor ? "indoor" : "outdoor"}` }];
  });
}

const isPlan = (r) => String(r).split("/")[0] === "plan";

// How many plan routes sit on top of the screen stack (tt.navstack).
export function planDepth(stack) {
  let k = 0;
  while (k < stack.length && isPlan(stack[stack.length - 1 - k])) k++;
  return k;
}

// History steps back to `route` within the current plan block, or -1.
export function stepsBack(stack, route) {
  const top = stack.length - 1;
  const i = stack.lastIndexOf(route);
  return i >= 0 && top - i < planDepth(stack) ? top - i : -1;
}
