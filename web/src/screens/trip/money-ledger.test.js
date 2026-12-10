import test from "node:test";
import assert from "node:assert/strict";
import {
  isSettlement, whoAmI, organiserOf, billsOf, spentPaise, settledOf, categoryTotals, computeBalances,
  computeSettlements, settlementsOf, position, receiptLines, receiptTitle, receiptMeta, receiptCode,
  daysLeft, budgetLine, trackSegments, shortInr, barcodeBars,
} from "./money-ledger.js";

const members = ["Aanya", "Rohan", "Kabir", "Isha"];
const even = (paise, ms = members) => {
  const q = Math.floor(paise / ms.length), r = paise % ms.length;
  return Object.fromEntries(ms.map((m, i) => [m, q + (i < r ? 1 : 0)]));
};
const bill = (name, rupees, payer, category, ms) => ({
  id: name, name, paise: rupees * 100, payer, category, day: 0, shares: even(rupees * 100, ms),
});
const trip = (extra = {}) => ({
  city: "Udaipur", title: "Udaipur journal", group: "Friends", date: "2026-12-25", duration: 3, budget: 40000,
  members,
  expenses: [
    bill("Lakeside haveli, 2 nights", 9600, "Aanya", "Stay"),
    bill("Lake-view dinner", 3200, "Aanya", "Food"),
    bill("City Palace tickets", 1400, "Kabir", "Tickets"),
    bill("Auto to Shilpgram", 120, "Rohan", "Transport"),
  ],
  ...extra,
});

test("settlement entries are recognised however the server marks them", () => {
  assert.ok(isSettlement({ kind: "settle" }));
  assert.ok(isSettlement({ type: "Settlement" }));
  assert.ok(isSettlement({ category: "Settlement" }));
  assert.ok(isSettlement({ settle: true }));
  assert.ok(!isSettlement({ category: "Food" }));
  assert.ok(!isSettlement(null));
});

test("you are the linked member, else the first member", () => {
  assert.equal(whoAmI(trip({ me: "Kabir" })), "Kabir");
  assert.equal(whoAmI(trip({ me: null })), "Aanya");
  assert.equal(whoAmI(trip({ me: "Nobody" })), "Aanya");
  assert.equal(whoAmI({}), null);
});

test("the organiser is named by the server, the owner's own seat, or the first member", () => {
  assert.equal(organiserOf(trip()), "Aanya");
  assert.equal(organiserOf(trip({ owner: true, me: "Isha" })), "Isha");
  assert.equal(organiserOf(trip({ owner: false, me: "Isha" })), "Aanya");
  assert.equal(organiserOf(trip({ organiser: "Rohan" })), "Rohan");
});

test("spending leaves settlements out", () => {
  const t = trip();
  t.expenses.push({ id: "s1", name: "Settlement", kind: "settle", paise: 100000, payer: "Rohan", shares: { Aanya: 100000 } });
  assert.equal(billsOf(t).length, 4);
  assert.equal(spentPaise(billsOf(t)), 1432000);
  assert.deepEqual(settledOf(t), [{ id: "s1", from: "Rohan", to: "Aanya", paise: 100000, day: undefined }]);
  assert.deepEqual(settledOf({ settled: [{ from: "Isha", to: "Aanya", paise: 500 }] }).map((p) => p.from), ["Isha"]);
});

test("category totals are biggest first and unknown categories become Other", () => {
  const t = trip();
  t.expenses.push(bill("Mystery", 50, "Isha", "Gifts"));
  const totals = categoryTotals(billsOf(t));
  assert.deepEqual(totals.map((c) => c.name), ["Stay", "Food", "Tickets", "Transport", "Other"]);
  assert.equal(totals[0].icon, "bed");
  assert.equal(totals[0].paise, 960000);
});

test("balances and settlements match the backend's greedy settle-up", () => {
  const b = computeBalances(trip());
  assert.equal(Object.values(b).reduce((a, x) => a + x, 0), 0);
  assert.equal(b.Aanya, 1280000 - 358000);
  const s = computeSettlements(b);
  assert.ok(s.every((x) => x.to === "Aanya"));
  assert.equal(s.reduce((a, x) => a + x.paise, 0), b.Aanya);
});

test("server settlements are used and normalised to from/to", () => {
  const t = trip({ settlements: [{ payer: "Rohan", to: "Aanya", paise: 346000 }] });
  assert.deepEqual(settlementsOf(t), [{ from: "Rohan", to: "Aanya", paise: 346000 }]);
  assert.ok(settlementsOf(trip()).length > 0); // computed when the server sent none
});

test("your position: owed, owing or square, relative to you", () => {
  const t = trip();
  const owed = position(t, "Aanya");
  assert.equal(owed.mode, "owed");
  assert.deepEqual(owed.owedBy.map((p) => p.name), ["Rohan", "Kabir", "Isha"]);
  assert.equal(owed.owed, owed.net);
  const owe = position(t, "Isha");
  assert.equal(owe.mode, "owe");
  assert.deepEqual(owe.owes.map((p) => p.name), ["Aanya"]);
  assert.ok(owe.net < 0);
  const square = position({ members, expenses: [] }, "Aanya");
  assert.equal(square.mode, "square");
  assert.equal(square.net, 0);
});

test("the others' payments are kept apart from yours", () => {
  const t = trip({ settlements: [{ from: "Kabir", to: "Rohan", paise: 500 }, { from: "Isha", to: "Aanya", paise: 900 }] });
  const p = position(t, "Aanya");
  assert.deepEqual(p.others, [{ from: "Kabir", to: "Rohan", paise: 500 }]);
  assert.equal(p.owed, 900);
});

test("receipt lines say who paid and each share or yours", () => {
  const t = trip();
  t.expenses.push(bill("Chai", 90, "Rohan", "Food", ["Rohan", "Kabir", "Aanya"]));
  t.expenses.push(bill("Kurta", 1200, "Isha", "Shopping", ["Isha"]));
  t.expenses.push(bill("Boat", 600, "Kabir", "Tickets", ["Kabir", "Isha"]));
  const lines = receiptLines(t, "Aanya");
  assert.equal(lines[0].sub, "You paid · ₹2,400 each");
  assert.equal(lines[2].sub, "Kabir paid · ₹350 each");
  assert.equal(lines[3].sub, "Rohan paid · ₹30 each");
  assert.equal(lines[4].sub, "Rohan paid · your share ₹30, split 3 ways");
  assert.equal(lines[5].sub, "Isha paid · just for Isha");
  assert.equal(lines[6].sub, "Kabir paid · split between Kabir and Isha");
  assert.equal(lines[0].mine, 240000);
});

test("receipt title, meta and code", () => {
  assert.equal(receiptTitle(trip()), "Udaipur with friends");
  assert.equal(receiptTitle(trip({ title: "Lakes and haveli weekend" })), "Lakes and haveli weekend");
  assert.equal(receiptMeta(trip()), "25 – 27 Dec · split 4 ways");
  assert.equal(receiptMeta({ members: ["Solo"], date: "2026-12-25", duration: 1 }), "25 Dec · just you");
  assert.equal(receiptCode(trip(), "UDR"), "TT·UDR·2512");
  assert.equal(receiptCode(trip()), "TT·UDR·2512");
  assert.equal(receiptCode({ city: "Hampi", date: "2027-01-05" }), "TT·HAM·0501");
});

test("days left counts today and stops at zero", () => {
  const t = trip();
  assert.equal(daysLeft(t, "2026-12-10"), 3);
  assert.equal(daysLeft(t, "2026-12-25"), 3);
  assert.equal(daysLeft(t, "2026-12-26"), 2);
  assert.equal(daysLeft(t, "2027-01-02"), 0);
});

test("budget line under the big figure", () => {
  assert.equal(budgetLine({ spent: 1432000, budget: 4000000, left: 3 }), "of ₹40,000 · ₹25,680 left for 3 days");
  assert.equal(budgetLine({ spent: 1432000, budget: 4000000, left: 1 }), "of ₹40,000 · ₹25,680 left for 1 day");
  assert.equal(budgetLine({ spent: 1432000, budget: 4000000, left: 0 }), "of ₹40,000 · ₹25,680 under budget");
  assert.equal(budgetLine({ spent: 4230000, budget: 4000000, left: 1 }), "of ₹40,000 · ₹2,300 over budget");
  assert.equal(budgetLine({ spent: 0, budget: 4000000, left: 3 }), "of ₹40,000 · nothing spent yet");
  assert.equal(budgetLine({ spent: 0, budget: 0, left: 3 }), "Nothing spent yet");
});

test("track segments scale to the budget, or to spending when over it", () => {
  const segs = trackSegments([{ name: "Stay", paise: 960000 }, { name: "Food", paise: 320000 }], 4000000);
  assert.equal(segs[0].pct, 24);
  assert.equal(segs[1].pct, 8);
  assert.equal(segs[0].opacity, 1);
  const over = trackSegments([{ name: "Stay", paise: 6000000 }], 4000000);
  assert.equal(over[0].pct, 100);
  assert.equal(trackSegments([{ name: "Tiny", paise: 100 }], 4000000)[0].pct, 1.2);
});

test("short rupee figures for chips", () => {
  assert.equal(shortInr(95000), "₹950");
  assert.equal(shortInr(960000), "₹9.6k");
  assert.equal(shortInr(140000), "₹1.4k");
  assert.equal(shortInr(1000000), "₹10k");
  assert.equal(shortInr(12000000), "₹1.2L");
});

test("barcode bars are deterministic and fit the width", () => {
  const a = barcodeBars("trip-1"), b = barcodeBars("trip-1"), c = barcodeBars("trip-2");
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.ok(a.length > 20);
  for (const bar of a) assert.ok(bar.x + bar.w <= 150);
});
