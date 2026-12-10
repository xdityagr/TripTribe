// Money tab maths: who "you" are, what was spent, who owes whom, and the receipt lines.
// Pure functions over the /api/trips/<id> payload. Amounts are paise unless named rupees.
import { firstName, inrPaise, rangeLabel, daysBetween } from "../../app/format.js";

export const CATEGORIES = [
  { name: "Food", icon: "bowl" },
  { name: "Tickets", icon: "ticket2" },
  { name: "Transport", icon: "auto" },
  { name: "Stay", icon: "bed" },
  { name: "Shopping", icon: "bag" },
  { name: "Other", icon: "wallet" },
];
export const categoryIcon = (name) => CATEGORIES.find((c) => c.name === name)?.icon || "wallet";

const sum = (list, f = (x) => x) => list.reduce((a, x) => a + (f(x) || 0), 0);

// The backend records a settlement as an entry it marks one of these ways; it never counts as spending.
const SETTLE_KINDS = ["settle", "settlement", "settled", "payment"];
export function isSettlement(e) {
  if (!e) return false;
  if (e.settle === true || e.settlement === true) return true;
  if (SETTLE_KINDS.includes(String(e.kind || e.type || "").toLowerCase())) return true;
  return String(e.category || "").toLowerCase() === "settlement";
}

// "You": the member linked to this browser, else the first member (the organiser).
export function whoAmI(trip) {
  const members = trip?.members || [];
  if (trip?.me && members.includes(trip.me)) return trip.me;
  return members[0] || null;
}
// The organiser's seat: the backend's name for it if given, else the owner's own seat, else the first member.
export function organiserOf(trip) {
  const members = trip?.members || [];
  if (typeof trip?.organiser === "string" && members.includes(trip.organiser)) return trip.organiser;
  if (trip?.owner === true && trip?.me && members.includes(trip.me)) return trip.me;
  return members[0] || null;
}

export const billsOf = (trip) => (trip?.expenses || []).filter((e) => !isSettlement(e));
export const spentPaise = (bills) => sum(bills, (e) => e.paise);

// Payments already recorded as settled: { from, to, paise }.
export function settledOf(trip) {
  const fromExpenses = (trip?.expenses || []).filter(isSettlement).map((e) => ({
    id: e.id,
    from: e.from || e.payer,
    to: e.to || Object.keys(e.shares || {})[0],
    paise: e.paise,
    day: e.day,
  }));
  const extra = [trip?.settled, trip?.payments].find(Array.isArray) || [];
  return [
    ...fromExpenses,
    ...extra.map((p) => ({ id: p.id, from: p.from || p.payer, to: p.to, paise: p.paise, day: p.day })),
  ].filter((p) => p.from && p.to && p.paise > 0);
}

// Category totals, biggest first, empty categories left out.
export function categoryTotals(bills) {
  const map = new Map();
  for (const e of bills) {
    const name = CATEGORIES.some((c) => c.name === e.category) ? e.category : "Other";
    map.set(name, (map.get(name) || 0) + (e.paise || 0));
  }
  return [...map.entries()]
    .filter(([, paise]) => paise > 0)
    .map(([name, paise]) => ({ name, icon: categoryIcon(name), paise }))
    .sort((a, b) => b.paise - a.paise);
}

// Net per member: positive means the group owes them. Mirrors backend engine.balances.
export function computeBalances(trip) {
  const totals = Object.fromEntries((trip?.members || []).map((m) => [m, 0]));
  for (const e of trip?.expenses || []) {
    if (e.payer in totals) totals[e.payer] += e.paise || 0;
    for (const [m, share] of Object.entries(e.shares || {})) if (m in totals) totals[m] -= share;
  }
  return totals;
}
// Greedy settle-up, same order as the backend: each debtor pays creditors in member order.
export function computeSettlements(balances) {
  const creditors = Object.entries(balances).filter(([, n]) => n > 0).map(([m, n]) => [m, n]);
  const out = [];
  for (const [payer, net] of Object.entries(balances)) {
    let due = -net;
    for (const c of creditors) {
      const amount = Math.min(due, c[1]);
      if (amount > 0) {
        out.push({ from: payer, to: c[0], paise: amount });
        c[1] -= amount;
        due -= amount;
      }
    }
  }
  return out;
}
// The trip's suggested payments as { from, to, paise }, from the server when it sent them.
export function settlementsOf(trip) {
  if (Array.isArray(trip?.settlements))
    return trip.settlements
      .map((s) => ({ from: s.from || s.payer, to: s.to, paise: s.paise }))
      .filter((s) => s.from && s.to && s.paise > 0);
  const balances = trip?.balances && typeof trip.balances === "object" ? trip.balances : computeBalances(trip);
  return computeSettlements(balances);
}

const merge = (rows) => {
  const map = new Map();
  for (const r of rows) map.set(r.name, (map.get(r.name) || 0) + r.paise);
  return [...map.entries()].map(([name, paise]) => ({ name, paise }));
};
// Where "you" stand: who owes you, whom you owe, and what is left between the others.
export function position(trip, me = whoAmI(trip)) {
  const all = settlementsOf(trip);
  const owedBy = merge(all.filter((s) => s.to === me && s.from !== me).map((s) => ({ name: s.from, paise: s.paise })));
  const owes = merge(all.filter((s) => s.from === me && s.to !== me).map((s) => ({ name: s.to, paise: s.paise })));
  const others = all.filter((s) => s.from !== me && s.to !== me);
  const owed = sum(owedBy, (x) => x.paise), owe = sum(owes, (x) => x.paise);
  const mode = owed > 0 ? "owed" : owe > 0 ? "owe" : "square";
  return { me, owedBy, owes, others, owed, owe, net: owed - owe, mode };
}

export const nameFor = (name, me) => (name === me ? "You" : firstName(name));
const listNames = (names, me) => {
  const n = names.map((x) => (x === me ? "you" : firstName(x)));
  return n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};

// One receipt line per bill: what, how much, who paid and how it was split.
export function receiptLines(trip, me = whoAmI(trip)) {
  const count = (trip?.members || []).length;
  return billsOf(trip).map((e) => {
    const people = Object.keys(e.shares || {});
    const paid = e.payer === me ? "You paid" : `${firstName(e.payer)} paid`;
    let split;
    if (people.length <= 1) {
      const who = people[0] || e.payer;
      split = who === e.payer ? (who === me ? "just for you" : `just for ${firstName(who)}`) : `for ${listNames([who], me)}`;
    } else if (people.length === count) split = `${inrPaise(e.paise / people.length)} each`;
    else if (people.includes(me)) split = `your share ${inrPaise(e.shares[me])}, split ${people.length} ways`;
    else split = `split between ${listNames(people, me)}`;
    return {
      id: e.id,
      name: e.name,
      paise: e.paise,
      day: e.day ?? 0,
      category: e.category || "Other",
      payer: e.payer,
      sub: `${paid} · ${split}`,
      mine: (e.shares || {})[me] || 0,
    };
  });
}

// "Udaipur with friends" for a trip still carrying its default title, else the title itself.
const GROUP_TAIL = { Friends: "with friends", Family: "with family", Couple: "for two", Solo: "solo" };
export function receiptTitle(trip) {
  const title = (trip?.title || "").trim();
  if (title && title !== `${trip?.city} journal`) return title;
  const tail = GROUP_TAIL[trip?.group] || ((trip?.members || []).length > 1 ? "together" : "solo");
  return `${trip?.city || "Trip"} ${tail}`;
}
export function receiptMeta(trip) {
  const n = (trip?.members || []).length;
  const dates = trip?.date ? rangeLabel(trip.date, trip.duration || 1) : "";
  const split = n > 1 ? `split ${n} ways` : "just you";
  return [dates, split].filter(Boolean).join(" · ");
}
// Receipt code "TT·UDR·2512": the city's airport code (or its first letters), then day and month.
const AIRPORTS = { Jaipur: "JAI", Udaipur: "UDR", Kochi: "COK", Panaji: "GOI", Mysuru: "MYQ", Delhi: "DEL" };
export function receiptCode(trip, airport) {
  const city = String(trip?.city || "TRP");
  const code = (airport || AIRPORTS[city] || city.replace(/[^a-z]/gi, "").slice(0, 3)).toUpperCase();
  const d = trip?.date || "";
  return ["TT", code, d ? d.slice(8, 10) + d.slice(5, 7) : ""].filter(Boolean).join("·");
}

// Days still ahead on the trip, counting today.
export function daysLeft(trip, today) {
  const duration = trip?.duration || 1;
  if (!trip?.date || !today) return duration;
  const into = daysBetween(trip.date, today);
  if (into < 0) return duration;
  return Math.max(0, duration - into);
}
// The line under "Spent so far".
export function budgetLine({ spent, budget, left }) {
  if (!budget) return spent ? "No budget set" : "Nothing spent yet";
  const of = `of ${inrPaise(budget)}`;
  if (spent > budget) return `${of} · ${inrPaise(spent - budget)} over budget`;
  const rest = budget - spent;
  if (!spent) return `${of} · nothing spent yet`;
  if (left <= 0) return `${of} · ${inrPaise(rest)} under budget`;
  return `${of} · ${inrPaise(rest)} left for ${left} ${left === 1 ? "day" : "days"}`;
}

// White track segments, one per category, scaled to the budget (or to spending when over it).
const OPACITY = [1, 0.75, 0.55, 0.42, 0.34, 0.3];
export function trackSegments(totals, budget) {
  const spent = sum(totals, (t) => t.paise);
  const scale = Math.max(budget || 0, spent, 1);
  return totals.map((t, i) => ({
    name: t.name,
    pct: Math.max(1.2, Math.round((t.paise / scale) * 1000) / 10),
    opacity: OPACITY[Math.min(i, OPACITY.length - 1)],
  }));
}

// "₹950", "₹9.6k", "₹1.2L": short figures for the category chips.
export function shortInr(paise) {
  const r = Math.round((paise || 0) / 100);
  const trim = (x) => String(Math.round(x * 10) / 10).replace(/\.0$/, "");
  if (r >= 100000) return `₹${trim(r / 100000)}L`;
  if (r >= 1000) return `₹${trim(r / 1000)}k`;
  return `₹${r}`;
}

// Deterministic barcode bars from a seed string: [{ x, w }] across `width` units.
export function barcodeBars(seed = "", width = 150) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    h ^= h << 13;
    h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5;
    h >>>= 0;
    return h / 4294967296;
  };
  const bars = [];
  for (let x = 0; x < width - 1; ) {
    const w = [1, 1, 1.5, 2, 2.5, 3][Math.floor(next() * 6)];
    if (x + w > width) break;
    bars.push({ x: Math.round(x * 10) / 10, w });
    x += w + [1, 1.5, 2][Math.floor(next() * 3)];
  }
  return bars;
}
