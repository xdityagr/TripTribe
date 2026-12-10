import test from "node:test";
import assert from "node:assert/strict";
import { bookLine, budgetLine, dailyBudget, dayCost, isBooked, toBook } from "./plan-budget.js";

const places = {
  a: { id: "a", name: "City Palace", fee: 350 },
  b: { id: "b", name: "Bagore Ki Haveli", fee: 100 },
  c: { id: "c", name: "Gangaur Ghat", fee: 0 },
};
const s = (id, cost, status = "Planned") => ({ id, arrival: 600, end: 660, leg: { cost, minutes: 8 }, status });

test("day cost: fees per person plus shared ride fares", () => {
  const cost = dayCost([s("a", 10), s("b", 40), s("c", 30)], places, 4);
  assert.equal(cost.fees, 450);
  assert.equal(cost.rides, 80);
  assert.equal(cost.group, 450 * 4 + 80);
  assert.equal(cost.each, 470);
});

test("skipped stops cost nothing", () => {
  assert.equal(dayCost([s("a", 10, "Skipped"), s("b", 0)], places, 2).each, 100);
});

test("daily budget is budget / days / people", () => {
  assert.equal(dailyBudget({ budget: 24000, duration: 3, members: ["A", "B", "C", "D"] }), 2000);
  assert.equal(dailyBudget({ budget: 0, duration: 3, members: [] }), 0);
});

test("budget line reads under and over", () => {
  assert.deepEqual(budgetLine(863, 2500), { ring: 863 / 2500, text: "₹1,637 under your daily budget", over: false });
  const over = budgetLine(2600, 2000);
  assert.equal(over.text, "₹600 over your daily budget");
  assert.equal(over.ring, 1);
  assert.equal(over.over, true);
});

test("bookings match by place id, or by name for older notes", () => {
  assert.ok(isBooked([{ day: 0, text: "x", place: "a" }], 0, places.a));
  assert.ok(isBooked([{ day: 0, text: "City Palace · 4 tickets" }], 0, places.a));
  assert.ok(!isBooked([{ day: 1, text: "City Palace · 4 tickets" }], 0, places.a));
  assert.ok(!isBooked([{ day: 0, text: "City Palace", place: "b" }], 0, places.a));
});

test("to book lists paid places and totals what is still open", () => {
  const trip = {
    members: ["A", "B", "C", "D"],
    days: [[s("a", 10), s("b", 10), s("c", 0)]],
    bookings: [{ day: 0, text: "Bagore Ki Haveli · 4 tickets", place: "b" }],
    expenses: [{ day: 0, name: "City Palace tickets" }],
  };
  const t = toBook(trip, places, 0);
  assert.equal(t.items.length, 2);
  assert.equal(t.open, 1);
  assert.equal(t.total, 1400);
  assert.equal(t.items[0].expensed, true);
  assert.equal(t.items[1].booked, true);
  assert.equal(t.allBooked, false);
  assert.equal(bookLine(3, 4), "3 places, 4 people");
  assert.equal(bookLine(1, 1), "1 place, 1 person");
});
