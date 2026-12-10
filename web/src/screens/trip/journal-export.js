// Journal export: the trip as a readable text file and as JSON. Pure.
import { addDays, clock, dayLabel, duration as dur, inr, inrPaise, rangeLabel } from "../../app/format.js";
import { billsOf, settledOf, settlementsOf, spentPaise } from "./money-ledger.js";

const slug = (s) => String(s || "trip").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "trip";
export const exportName = (trip, ext) => `${slug(trip?.title || trip?.city)}.${ext}`;

const STATUS = { Visited: "visited", Skipped: "skipped" };

export function tripText(trip, places = {}) {
  const t = trip || {};
  const members = t.members || [];
  const days = t.days || [];
  const name = (id) => places[id]?.name || id;
  const dayDate = (i) => (t.date ? dayLabel(addDays(t.date, i)) : `Day ${i + 1}`);
  const out = [];
  const rule = (title) => out.push("", title.toUpperCase(), "-".repeat(title.length));

  out.push(t.title || `${t.city} trip`);
  out.push([t.city, t.date && rangeLabel(t.date, t.duration || days.length || 1)].filter(Boolean).join(" · "));
  if (members.length) out.push(`${members.length} ${members.length === 1 ? "traveller" : "travellers"}: ${members.join(", ")}`);
  const bills = billsOf(t);
  if (t.budget) out.push(`Budget ${inr(t.budget)} · spent ${inrPaise(spentPaise(bills))}`);

  rule("Itinerary");
  days.forEach((stops, i) => {
    out.push("", `Day ${i + 1} · ${dayDate(i)}`);
    if (!stops.length) out.push("  Nothing planned");
    for (const s of stops) {
      const p = places[s.id] || {};
      const bits = [p.tag, p.minutes && dur(p.minutes), STATUS[s.status], s.pinned && "pinned"].filter(Boolean);
      out.push(`  ${clock(s.arrival).padStart(8)}  ${name(s.id)}${bits.length ? " (" + bits.join(", ") + ")" : ""}`);
    }
  });

  rule("Expenses");
  if (!bills.length) out.push("No expenses recorded.");
  for (const e of bills) {
    const people = Object.keys(e.shares || {});
    const split = people.length === members.length ? `split ${people.length} ways` : `split with ${people.join(", ")}`;
    out.push(`Day ${(e.day ?? 0) + 1} · ${e.name} · ${inrPaise(e.paise)} · ${e.category || "Other"} · paid by ${e.payer}, ${split}`);
  }
  if (bills.length) out.push(`Total ${inrPaise(spentPaise(bills))}`);
  const settled = settledOf(t);
  if (settled.length) {
    out.push("", "Settled:");
    for (const p of settled) out.push(`  ${p.from} paid ${p.to} ${inrPaise(p.paise)}`);
  }
  const due = settlementsOf(t);
  out.push("", due.length ? "To settle up:" : "Everyone is square.");
  for (const s of due) out.push(`  ${s.from} pays ${s.to} ${inrPaise(s.paise)}`);

  rule("Notes");
  const notes = t.notes || [];
  if (!notes.length) out.push("No notes yet.");
  days.forEach((_, i) => {
    const mine = notes.filter((n) => (n.day ?? 0) === i);
    if (!mine.length) return;
    out.push("", `Day ${i + 1} · ${dayDate(i)}`);
    for (const n of mine) {
      const lines = String(n.text).split("\n");
      out.push(...lines.map((l, k) => `  ${k ? " " : "“"}${l}${k === lines.length - 1 ? "”" : ""}`));
    }
  });
  const shots = (t.photos || []).length;
  if (shots) out.push("", `${shots} ${shots === 1 ? "photo is" : "photos are"} in the JSON export.`);
  out.push("", "Exported from TripTribe");
  return out.join("\n") + "\n";
}

// The trip as JSON, without the private invite token and derived fields.
export function tripJson(trip) {
  const { invite, transport, version, ...rest } = trip || {};
  return JSON.stringify({ exported: "TripTribe", ...rest }, null, 2);
}
