// The plan-flow draft: steps and routes, storage, prefill merging and the API payload.
import { addDays } from "../../app/format.js";
import { tripDays, MAX_DAYS } from "./dates.js";
import { members, organiserName, groupFor, GROUPS, MAX_PEOPLE } from "./people.js";
import { dayCost, presets, tripTotal } from "./budget.js";

export const STEPS = ["where", "when", "who", "vibe", "budget"];
export const DRAFT_KEY = "tt.plan.draft";
export const PREFILL_KEY = "tt.plan.prefill";
export const INTERESTS = ["Heritage", "Food", "Nature", "History", "Craft", "Shopping"];
const PACES = ["Easy", "Balanced", "Packed"];
const ENGINE_MODES = ["Walk", "Auto", "Taxi", "Private car", "Bus / metro"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function stepOf(route) {
  const s = (route || "").split("/")[1];
  return STEPS.includes(s) || s === "building" ? s : "where";
}
export const routeOf = (step) => (step === "where" ? "plan" : "plan/" + step);
export const nextOf = (step) => STEPS[STEPS.indexOf(step) + 1] || "building";

const uiPace = (p) => (p === "Relaxed" ? "Easy" : PACES.includes(p) ? p : null);

export function freshDraft(data) {
  const style = data?.style || data?.dna || {};
  const interests = (style.interests || []).filter((x) => INTERESTS.includes(x));
  return {
    id: Math.random().toString(36).slice(2, 10),
    city: null,
    date: null,
    end: null,
    daysHint: null,
    group: null,
    count: 1,
    names: {},
    together: false,
    interests: interests.length ? interests : ["Heritage", "Food"],
    pace: uiPace(style.pace) || "Balanced",
    perDay: null,
    answered: [],
  };
}

export const answer = (draft, step) =>
  draft.answered.includes(step) ? draft : { ...draft, answered: [...draft.answered, step] };

const valid = (step, d, today) =>
  step === "where" ? !!d.city : step === "when" ? !!d.date && d.date >= today : true;

export function firstUnanswered(draft, today) {
  return STEPS.find((s) => !draft.answered.includes(s) || !valid(s, draft, today)) || null;
}

// Prefill from the ask bar, a city guide or a story: { city?, days?, date?, interests?, pace?, group?, count? }
export function mergePrefill(draft, p, data, today) {
  let d = { ...draft };
  if (!p || typeof p !== "object") return d;
  if (p.city && data?.cities?.[p.city]) d = answer({ ...d, city: p.city }, "where");
  const days = Number.isInteger(p.days) ? Math.max(1, Math.min(MAX_DAYS, p.days)) : null;
  if (typeof p.date === "string" && ISO.test(p.date) && p.date >= today) {
    d = answer({ ...d, date: p.date, end: addDays(p.date, (days || 1) - 1) }, "when");
  } else if (days) d.daysHint = days;
  const group = GROUPS.some((g) => g.value === p.group) ? p.group : null;
  const count = Number.isInteger(p.count) ? Math.max(1, Math.min(MAX_PEOPLE, p.count)) : null;
  if (group || count) {
    const n = count || (group === "Solo" ? 1 : group === "Couple" ? 2 : 3);
    d = answer({ ...d, group: group || groupFor(n), count: n }, "who");
  }
  const interests = Array.isArray(p.interests) ? p.interests.filter((x) => INTERESTS.includes(x)) : [];
  if (interests.length) d = answer({ ...d, interests }, "vibe");
  if (uiPace(p.pace)) d = answer({ ...d, pace: uiPace(p.pace) }, "vibe");
  return d;
}

export const perDayOf = (draft, data) => draft.perDay || presets(dayCost(data, draft.city))[1].value;

export function buildPayload(draft, data) {
  const duration = tripDays(draft);
  const people = members(organiserName(data), draft.count, draft.names);
  const modes = data?.modes || ENGINE_MODES;
  const mode = data?.city_info?.[draft.city]?.mode;
  const payload = {
    city: draft.city,
    date: draft.date,
    duration,
    members: people,
    group: draft.group || groupFor(people.length),
    pace: draft.pace === "Easy" ? "Relaxed" : draft.pace,
    interests: draft.interests.filter((x) => INTERESTS.includes(x)),
    budget: tripTotal(perDayOf(draft, data), people.length, duration),
  };
  if (mode && modes.includes(mode)) payload.mode = mode;
  return payload;
}

// Which step to send someone back to for an API error message.
export function errorStep(message) {
  const m = (message || "").toLowerCase();
  if (m.includes("destination") || m.includes("starting point")) return "where";
  if (m.includes("date") || m.includes("between 1 and 7")) return "when";
  if (m.includes("traveller") || m.includes("name") || m.includes("text")) return "who";
  if (m.includes("interest") || m.includes("pace")) return "vibe";
  if (m.includes("10000000") || m.includes("budget")) return "budget";
  return null;
}

export function vibeLabel(interests, pace) {
  if (!interests?.length) return `${pace} pace`;
  const first = INTERESTS.find((x) => interests.includes(x)) || interests[0];
  return interests.length > 1 ? `${first} +${interests.length - 1}` : first;
}

export function interestsText(interests) {
  const words = INTERESTS.filter((x) => interests?.includes(x)).map((x) => x.toLowerCase());
  if (!words.length) return "a bit of everything";
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

// Storage (sessionStorage in the app; injected so it can be tested).
const read = (s, key) => {
  try {
    return JSON.parse(s.getItem(key));
  } catch {
    return null;
  }
};

export function loadDraft(s, data, today) {
  const saved = read(s, DRAFT_KEY);
  const d = { ...freshDraft(data), ...(saved && typeof saved === "object" ? saved : {}) };
  if (!Array.isArray(d.answered)) d.answered = [];
  if (d.city && !data?.cities?.[d.city]) d.city = null;
  if (!d.city) d.answered = d.answered.filter((x) => x !== "where");
  if (d.date && (!ISO.test(d.date) || d.date < today)) {
    d.date = d.end = null;
    d.answered = d.answered.filter((x) => x !== "when");
  }
  return d;
}

export function saveDraft(s, draft) {
  try {
    s.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {}
}

export function clearDraft(s) {
  try {
    s.removeItem(DRAFT_KEY);
  } catch {}
}

export function takePrefill(s) {
  let raw = null;
  try {
    raw = s.getItem(PREFILL_KEY);
    s.removeItem(PREFILL_KEY);
  } catch {}
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return p && typeof p === "object" ? p : null;
  } catch {
    return null;
  }
}
