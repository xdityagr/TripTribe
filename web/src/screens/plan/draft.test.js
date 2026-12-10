import test from "node:test";
import assert from "node:assert/strict";
import {
  STEPS, stepOf, routeOf, freshDraft, mergePrefill, firstUnanswered, answer, buildPayload, errorStep,
  loadDraft, takePrefill, saveDraft, clearDraft, DRAFT_KEY, PREFILL_KEY, vibeLabel, interestsText, perDayOf,
} from "./draft.js";

const TODAY = "2026-12-10";
const DATA = {
  name: "Aanya",
  cities: { Udaipur: ["Rajasthan"], Kochi: ["Kerala"] },
  style: { pace: "Relaxed", interests: ["Heritage", "Food"] },
  modes: ["Walk", "Auto", "Taxi", "Private car", "Bus / metro"],
  city_info: { Udaipur: { mode: "Auto", day_cost: 2600 }, Kochi: { mode: "Ferry" } },
};

function memory() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test("routes and steps map both ways", () => {
  assert.equal(stepOf("plan"), "where");
  assert.equal(stepOf("plan/where"), "where");
  assert.equal(stepOf("plan/when"), "when");
  assert.equal(stepOf("plan/building"), "building");
  assert.equal(stepOf("plan/nonsense"), "where");
  assert.equal(routeOf("where"), "plan");
  assert.equal(routeOf("budget"), "plan/budget");
  assert.deepEqual(STEPS, ["where", "when", "who", "vibe", "budget"]);
});

test("a fresh draft starts from the travel style", () => {
  const d = freshDraft(DATA);
  assert.equal(d.pace, "Easy");
  assert.deepEqual(d.interests, ["Heritage", "Food"]);
  assert.equal(d.count, 1);
  assert.deepEqual(d.answered, []);
  assert.ok(d.id);
  assert.deepEqual(freshDraft({}).interests, ["Heritage", "Food"]);
  assert.equal(freshDraft({ dna: { pace: "Packed" } }).pace, "Packed");
});

test("prefill fills answers and marks their steps answered", () => {
  const d = mergePrefill(freshDraft(DATA), { city: "Kochi", days: 2, interests: ["Food", "Nonsense"] }, DATA, TODAY);
  assert.equal(d.city, "Kochi");
  assert.equal(d.daysHint, 2);
  assert.deepEqual(d.interests, ["Food"]);
  assert.deepEqual(d.answered.sort(), ["vibe", "where"]);
  assert.equal(firstUnanswered(d, TODAY), "when");
});

test("prefill with a date sets the range; bad values are ignored", () => {
  const d = mergePrefill(freshDraft(DATA), { city: "Atlantis", date: "2026-12-25", days: 3, count: 4, pace: "Relaxed" }, DATA, TODAY);
  assert.equal(d.city, null);
  assert.equal(d.date, "2026-12-25");
  assert.equal(d.end, "2026-12-27");
  assert.equal(d.group, "Friends");
  assert.equal(d.count, 4);
  assert.equal(d.pace, "Easy");
  assert.equal(firstUnanswered(d, TODAY), "where");
  const past = mergePrefill(freshDraft(DATA), { date: "2026-01-01" }, DATA, TODAY);
  assert.equal(past.date, null);
  const single = mergePrefill(freshDraft(DATA), { date: "2026-12-20", group: "Couple" }, DATA, TODAY);
  assert.equal(single.end, "2026-12-20");
  assert.equal(single.count, 2);
});

test("first unanswered skips answered steps and re-asks stale dates", () => {
  let d = freshDraft(DATA);
  assert.equal(firstUnanswered(d, TODAY), "where");
  d = answer({ ...d, city: "Udaipur" }, "where");
  d = answer({ ...d, date: "2026-12-25", end: "2026-12-27" }, "when");
  d = answer(answer(answer(d, "who"), "vibe"), "budget");
  assert.equal(firstUnanswered(d, TODAY), null);
  assert.equal(firstUnanswered(d, "2026-12-26"), "when");
});

test("payload: members, Easy sent as Relaxed, total budget, valid mode only", () => {
  const d = {
    ...freshDraft(DATA), city: "Udaipur", date: "2026-12-25", end: "2026-12-27",
    group: "Friends", count: 4, names: { 2: "Meera" }, pace: "Easy", interests: ["Heritage", "Food", "Craft"], perDay: 2600,
  };
  assert.deepEqual(buildPayload(d, DATA), {
    city: "Udaipur", date: "2026-12-25", duration: 3, members: ["Aanya", "Friend 2", "Meera", "Friend 4"], group: "Friends",
    pace: "Relaxed", interests: ["Heritage", "Food", "Craft"], budget: 31200, mode: "Auto",
  });
  const kochi = buildPayload({ ...d, city: "Kochi", pace: "Packed", end: null }, DATA);
  assert.equal(kochi.mode, undefined);
  assert.equal(kochi.pace, "Packed");
  assert.equal(kochi.duration, 1);
});

test("perDay falls back to the middle preset", () => {
  assert.equal(perDayOf({ city: "Udaipur", perDay: null }, DATA), 4200);
  assert.equal(perDayOf({ city: "Udaipur", perDay: 3000 }, DATA), 3000);
});

test("API errors point at the step that needs fixing", () => {
  assert.equal(errorStep("Choose a supported destination."), "where");
  assert.equal(errorStep("Choose a start date."), "when");
  assert.equal(errorStep("Choose a number between 1 and 7."), "when");
  assert.equal(errorStep("Give each traveller a distinct name."), "who");
  assert.equal(errorStep("Add one to fifteen travellers."), "who");
  assert.equal(errorStep("Unknown interest."), "vibe");
  assert.equal(errorStep("Unknown pace or transport."), "vibe");
  assert.equal(errorStep("Choose a number between 1 and 10000000."), "budget");
  assert.equal(errorStep("Something went wrong. Please try again."), null);
});

test("vibe and interests read naturally", () => {
  assert.equal(vibeLabel(["Heritage", "Food", "Craft"], "Easy"), "Heritage +2");
  assert.equal(vibeLabel(["Food"], "Easy"), "Food");
  assert.equal(vibeLabel([], "Packed"), "Packed pace");
  assert.equal(interestsText(["Heritage", "Food", "Craft"]), "heritage, food and craft");
  assert.equal(interestsText(["Food"]), "food");
  assert.equal(interestsText([]), "a bit of everything");
});

test("storage: draft round-trips, prefill is read once and starts a fresh draft", () => {
  const s = memory();
  assert.equal(loadDraft(s, DATA, TODAY).city, null);
  saveDraft(s, { ...freshDraft(DATA), city: "Udaipur", date: "2026-12-01", end: "2026-12-02", answered: ["where", "when"] });
  const back = loadDraft(s, DATA, TODAY);
  assert.equal(back.city, "Udaipur");
  assert.equal(back.date, null, "past dates are dropped");
  assert.deepEqual(back.answered, ["where"]);

  s.setItem(PREFILL_KEY, JSON.stringify({ city: "Kochi" }));
  const p = takePrefill(s);
  assert.deepEqual(p, { city: "Kochi" });
  assert.equal(s.getItem(PREFILL_KEY), null);
  assert.equal(takePrefill(s), null);
  s.setItem(PREFILL_KEY, "{broken");
  assert.equal(takePrefill(s), null);

  clearDraft(s);
  assert.equal(s.getItem(DRAFT_KEY), null);
});
