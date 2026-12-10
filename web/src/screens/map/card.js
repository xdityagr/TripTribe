// What the place sheet and the list cards say about a spot. A Google place carries its type,
// rating, price, openNow, closesAt, address and photo; the details (details.js) add the rest
// when they arrive. Our catalogue's places add hours, an entry fee and our guide's note.
// Pure functions, no React.
import { duration, inr } from "../../app/format.js";
import { hourLabel, hoursLabel } from "../place/hours.js";
import { distanceLabel, walkMinutes } from "../place/near.js";
import { safeUrl } from "./place-info.js";
import { photoKey, spotPhoto } from "./photo-url.js";

const num = (v) => (Number.isFinite(v) ? v : null);
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = (v) => (Array.isArray(v) ? v : []);

// One place's facts, the details winning over what the spot itself carries.
export function placeFacts(spot, details) {
  const d = details || {};
  const p = spot?.place;
  return {
    type: text(d.type) || text(spot?.type) || (p ? p.tag : text(spot?.label)) || null,
    rating: num(d.rating) ?? num(spot?.rating),
    ratings: num(d.ratings) ?? num(spot?.ratings),
    price: Number.isInteger(d.price) ? d.price : Number.isInteger(spot?.price) ? spot.price : null,
    priceText: text(d.priceText) || text(spot?.priceText),
    address: text(d.address) || text(spot?.address),
    phone: text(d.phone),
    website: safeUrl(d.website),
    mapsUrl: safeUrl(d.mapsUrl) || mapsLink(spot),
    summary: text(d.summary),
    summarySource: d.summarySource === "reviews" || d.summarySource === "google" ? d.summarySource : null,
    highlights: list(d.highlights).map(text).filter(Boolean).slice(0, 8),
    reviews: list(d.reviews).filter((r) => r && text(r.text)),
    week: list(d.open?.week),
    photos: photosOf(spot, d),
    google: d.source === "google" || spot?.source === "google",
  };
}

// Google Maps for a Google place we know only by id.
export function mapsLink(spot) {
  if (!spot?.googleId) return null;
  const q = encodeURIComponent(spot.name || "place");
  return `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${encodeURIComponent(spot.googleId)}`;
}

// The place's own photos, the one it was listed with first. Never a stand-in.
export function photosOf(spot, details) {
  const out = [];
  const seen = new Set();
  const add = (ph) => {
    if (!ph || typeof ph.url !== "string" || !ph.url || seen.has(photoKey(ph.url))) return;
    seen.add(photoKey(ph.url)); // the listed photo and the same one in the details, at another size
    out.push(ph);
  };
  add(spotPhoto(spot));
  for (const ph of list(details?.photos)) add(ph?.url && /^(https?:\/\/|\/)/i.test(ph.url) ? ph : null);
  return out;
}

// 540 -> "540", 1284 -> "1,284", 68000 -> "68k", 110000 -> "1.1 lakh": counted as India counts.
export function ratingsText(n) {
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 10000) return Math.round(n).toLocaleString("en-IN");
  if (n < 100000) return `${Math.round(n / 1000)}k`;
  return `${(Math.round(n / 10000) / 10).toString()} lakh`;
}
export const ratingText = (r) => (Number.isFinite(r) && r > 0 ? (Math.round(r * 10) / 10).toFixed(1) : null);
export const priceSymbols = (p) => (Number.isInteger(p) && p >= 1 && p <= 4 ? "₹".repeat(p) : null);

// "11 pm", "10:30 pm", "12 am", "23:00" -> minutes after midnight (null if it isn't a time).
export function clockMinutes(s) {
  const m = String(s || "").trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return null;
  let h = +m[1];
  const min = +(m[2] || 0);
  if (min > 59 || h > 24) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    const pm = m[3].startsWith("p");
    h = (h % 12) + (pm ? 12 : 0);
    if (!pm && h === 0 && min === 0) return 24 * 60; // midnight closes the day
  }
  return h * 60 + min;
}

// When the stretch open now ends, read from today's hours ("9 am – 1 pm, 4 – 10 pm"), or null.
function closeFromToday(today, mins) {
  const ends = [...String(today || "").matchAll(/[–-]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm))/gi)].map((m) => m[1].trim());
  for (const end of ends) {
    const at = clockMinutes(end);
    if (at !== null && (at > mins || at <= 6 * 60)) return end; // later today, or after midnight
  }
  return null;
}

// Open or not, now: { tone: "open" | "soon" | "shut", text, short } or null when nobody knows.
// "soon" is the last hour before closing.
export function openStatus(spot, details, now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  const p = spot?.place;
  let open = typeof details?.open?.now === "boolean" ? details.open.now : typeof spot?.openNow === "boolean" ? spot.openNow : null;
  let closesText = text(details?.closesAt) || text(spot?.closesAt) || (open ? closeFromToday(details?.open?.today, mins) : null);
  let closes = clockMinutes(closesText);
  let opensText = null;
  if (open === null && p && Number.isFinite(p.opens) && Number.isFinite(p.closes)) {
    open = mins >= p.opens && mins < p.closes;
    closes = p.closes;
    closesText = hourLabel(p.closes);
    if (!open) opensText = hourLabel(p.opens) + (mins >= p.closes ? " tomorrow" : "");
  }
  if (open === null) return null;
  if (!open) return { tone: "shut", text: opensText ? `Closed · opens ${opensText}` : "Closed now", short: "Closed" };
  if (/24 hours/i.test(details?.open?.today || "")) return { tone: "open", text: "Open 24 hours", short: "Open 24 hours" };
  if (closes !== null && closesText) {
    let left = closes - mins;
    if (left < 0) left += 24 * 60; // closes after midnight
    if (left <= 60) return { tone: "soon", text: `Closes soon · ${closesText}`, short: `Closes at ${closesText}` };
    return { tone: "open", text: `Open now · until ${closesText}`, short: `Open · till ${closesText}` };
  }
  return { tone: "open", text: "Open now", short: "Open now" };
}

// The ticket's stub: what a visit costs, else when it closes, else how it is rated.
//   -> { label, value, long } or null. Our catalogue's fee comes first: it is exact (an entry
//   ticket, or what a meal costs a person); a market's has no meaning, so it is skipped.
export function ticketStub(spot, details) {
  const p = spot?.place;
  if (p && Number.isFinite(p.fee) && p.tag !== "Shopping") {
    if (p.tag !== "Food") return stub("Entry", p.fee > 0 ? inr(p.fee) : "Free");
    if (p.fee > 0) return stub("Per person", inr(p.fee));
  }
  const f = placeFacts(spot, details);
  if (f.priceText) return stub("Per person", f.priceText);
  if (priceSymbols(f.price)) return stub("Price", priceSymbols(f.price));
  const closes = text(details?.closesAt) || text(spot?.closesAt);
  if (closes) return stub("Closes", closes);
  if (ratingText(f.rating)) return stub("Rating", ratingText(f.rating));
  return null;
}
const stub = (label, value) => ({ label, value, long: value.length > 5 });

// Today's hours, for the ticket and the hours row.
export function hoursRow(spot, details) {
  const today = text(details?.open?.today);
  if (today) {
    if (/^open 24/i.test(today)) return "Open 24 hours";
    if (/^closed/i.test(today)) return "Closed today";
    return `Today · ${today}`; // the day's hours, true whether or not it is open right now
  }
  const p = spot?.place;
  if (p && Number.isFinite(p.opens) && Number.isFinite(p.closes)) return `Today · ${hoursLabel(p.opens, p.closes)}`;
  const closes = text(details?.closesAt) || text(spot?.closesAt);
  if (closes) return `Open today until ${closes}`;
  return text(spot?.hours);
}

// Getting there from where you are: on foot when it's close, else by auto, else by road.
export const rideMinutes = (km) => Math.max(5, Math.round(((km * 1.35) / 22) * 60) + 3);
export function goRow(km) {
  if (!Number.isFinite(km)) return null;
  if (km < 0.05) return { mode: "walk", text: "You're here" };
  if (km <= 2) return { mode: "walk", text: `${walkMinutes(km)} min walk · ${distanceLabel(km)}` };
  if (km > 300) return { mode: "ride", text: `${distanceLabel(km)} away` };
  return { mode: "ride", text: `${duration(rideMinutes(km))} by ${km <= 25 ? "auto" : "road"} · ${distanceLabel(km)}` };
}

// "4.6 (1,284) · South Indian café · ₹₹ · 350 m" (the parts it has). `price` off for search rows.
export function metaLine(spot, facts, { price = true } = {}) {
  const f = facts || placeFacts(spot, null);
  const r = ratingText(f.rating);
  const count = ratingsText(f.ratings);
  return [
    r ? (count ? `${r} (${count})` : r) : null,
    f.type,
    price ? f.priceText || priceSymbols(f.price) : null,
    Number.isFinite(spot?.km) ? distanceLabel(spot.km) : null,
  ].filter(Boolean).join(" · ");
}

// "TYPE · AREA" over the name.
export function kickerOf(spot, facts) {
  const where = spot?.place ? spot.place.city : spot?.area || (spot?.city !== spot?.name ? spot?.city : null) || spot?.state;
  return [facts?.type || spot?.label, where].filter((x, i, all) => x && all.indexOf(x) === i).join(" · ");
}

// The tip card: a person's tip ({ text, by }), else our guide's note on a catalogue place.
export function tipOf(spot) {
  const t = spot?.tip;
  if (typeof t === "string" && t.trim()) return { text: t.trim(), by: null };
  if (t && text(t.text)) return { text: t.text.trim(), by: text(t.by?.name) || text(t.by) || null };
  const note = text(spot?.place?.note);
  return note ? { text: note, by: null } : null;
}

// What people say: the summary, else Google's top review (its first, the most relevant).
export function sayOf(facts) {
  if (facts.summary) {
    const n = ratingsText(facts.ratings);
    const source = facts.summarySource === "reviews" ? (n ? `Summed up from ${n} Google reviews` : "Summed up from Google reviews")
      : facts.summarySource === "google" ? "From Google" : null;
    return { quote: facts.summary, source, review: null };
  }
  const top = facts.reviews[0];
  return top ? { quote: top.text.trim(), source: null, review: top } : null;
}
