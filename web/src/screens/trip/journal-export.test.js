import test from "node:test";
import assert from "node:assert/strict";
import { tripText, tripJson, exportName } from "./journal-export.js";
import { fitSize, roomFor } from "./journal-photo.js";

const places = {
  u1: { name: "City Palace Udaipur", tag: "Heritage", minutes: 100 },
  u2: { name: "Gangaur Ghat", tag: "Nature", minutes: 40 },
};
const trip = {
  title: "Udaipur journal", city: "Udaipur", date: "2026-12-25", duration: 2, budget: 40000,
  members: ["Aanya", "Rohan"], invite: "secret-token", version: 7,
  days: [[{ id: "u1", arrival: 600, status: "Visited", pinned: true }, { id: "u2", arrival: 1030, status: "Planned" }], []],
  expenses: [
    { id: "e1", name: "Lake-view dinner", paise: 320000, payer: "Aanya", category: "Food", day: 0, shares: { Aanya: 160000, Rohan: 160000 } },
    { id: "s1", name: "Settlement", kind: "settle", paise: 100000, payer: "Rohan", shares: { Aanya: 100000 }, day: 0 },
  ],
  settlements: [{ payer: "Rohan", to: "Aanya", paise: 60000 }],
  notes: [{ text: "Sunset from the ghat.\nWorth the climb.", day: 0 }],
  photos: [{ src: "data:image/jpeg;base64,xx", day: 0 }],
};

test("text export has the itinerary, expenses and notes", () => {
  const text = tripText(trip, places);
  assert.match(text, /^Udaipur journal\nUdaipur · 25 – 26 Dec\n2 travellers: Aanya, Rohan\nBudget ₹40,000 · spent ₹3,200\n/);
  assert.match(text, /Day 1 · Fri 25 Dec\n {2}10:00 am {2}City Palace Udaipur \(Heritage, 1 h 40 m, visited, pinned\)/);
  assert.match(text, / 5:10 pm {2}Gangaur Ghat \(Nature, 40 min\)/);
  assert.match(text, /Day 2 · Sat 26 Dec\n {2}Nothing planned/);
  assert.match(text, /Day 1 · Lake-view dinner · ₹3,200 · Food · paid by Aanya, split 2 ways/);
  assert.ok(!text.includes("Settlement ·"), "settlements are not expenses");
  assert.match(text, /Settled:\n {2}Rohan paid Aanya ₹1,000/);
  assert.match(text, /To settle up:\n {2}Rohan pays Aanya ₹600/);
  assert.match(text, /NOTES\n-----\n\nDay 1 · Fri 25 Dec\n {2}“Sunset from the ghat.\n {3}Worth the climb.”/);
  assert.match(text, /1 photo is in the JSON export\./);
});

test("text export of an empty trip says so", () => {
  const text = tripText({ title: "Kochi journal", city: "Kochi", members: ["Solo"], days: [[]], expenses: [], notes: [] }, {});
  assert.match(text, /No expenses recorded\./);
  assert.match(text, /Everyone is square\./);
  assert.match(text, /No notes yet\./);
});

test("JSON export drops the invite token", () => {
  const json = JSON.parse(tripJson(trip));
  assert.equal(json.invite, undefined);
  assert.equal(json.version, undefined);
  assert.equal(json.title, "Udaipur journal");
  assert.equal(json.exported, "TripTribe");
});

test("file names", () => {
  assert.equal(exportName(trip, "txt"), "udaipur-journal.txt");
  assert.equal(exportName({}, "json"), "trip.json");
});

test("photos fit within the long edge without upscaling", () => {
  assert.deepEqual(fitSize(4000, 3000, 1280), { width: 1280, height: 960 });
  assert.deepEqual(fitSize(3000, 4000, 1280), { width: 960, height: 1280 });
  assert.deepEqual(fitSize(800, 600, 1280), { width: 800, height: 600 });
  assert.equal(roomFor({ photos: new Array(18) }), 2);
  assert.equal(roomFor({ photos: new Array(25) }), 0);
  assert.equal(roomFor({}), 20);
});
