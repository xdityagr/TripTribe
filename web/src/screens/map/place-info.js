// A place's rich details (see details.js), shaped for the place card. Pure functions.

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// Only web links open from the card.
export const safeUrl = (u) => (typeof u === "string" && /^https?:\/\/[^\s]+$/i.test(u.trim()) ? u.trim() : null);

// 4.36 -> "4.4", and how much of the five stars to fill.
export const ratingText = (r) => (Number.isFinite(r) && r > 0 ? (Math.round(r * 10) / 10).toFixed(1) : null);
export const starShare = (r) => (Number.isFinite(r) ? Math.round(Math.max(0, Math.min(1, r / 5)) * 1000) / 1000 : 0);

// How many ratings: 845 -> "845", 1234 -> "1,234", 23456 -> "23k".
export function countText(n) {
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n < 10000) return Math.round(n).toLocaleString("en-IN");
  return `${Math.round(n / 1000)}k`;
}

const PRICE_WORDS = ["Inexpensive", "Moderately priced", "Expensive", "Very expensive"];
// 2 -> { text: "₹₹", words: "Moderately priced" }
export function priceText(p) {
  if (!Number.isInteger(p) || p < 1 || p > 4) return null;
  return { text: "₹".repeat(p), words: PRICE_WORDS[p - 1] };
}

// "https://www.cafe.in/menu" -> "cafe.in"
export function hostOf(url) {
  try {
    return new URL(safeUrl(url)).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

// "+91 11 4567-8900" -> "tel:+911145678900"
export function telHref(phone) {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? "tel:" + digits : null;
}

// "Open now" or "Closed now", and today's hours: { state: "open" | "shut" | null, label, hours }.
export function openLine(open) {
  if (!open || (open.now == null && !open.today)) return null;
  const state = open.now === true ? "open" : open.now === false ? "shut" : null;
  return { state, label: state === "open" ? "Open now" : state === "shut" ? "Closed now" : "Hours", hours: open.today || null };
}

// The week as rows, today's marked: "Monday: 9 am – 11 pm" -> { day: "Monday", hours: "9 am – 11 pm", today }.
export function weekRows(week, date = new Date()) {
  const today = DAYS[date.getDay()];
  return (Array.isArray(week) ? week : [])
    .filter((line) => typeof line === "string" && line.trim())
    .map((line) => {
      const at = line.indexOf(":");
      const day = at > 0 ? line.slice(0, at).trim() : "";
      const hours = at > 0 ? line.slice(at + 1).trim() : line.trim();
      return { day, hours, today: day === today };
    });
}

// The photos worth showing: a loadable url, and at most ten.
export function cardPhotos(details) {
  return (Array.isArray(details?.photos) ? details.photos : [])
    .filter((p) => p && safeUrl(p.url))
    .slice(0, 10)
    .map((p) => ({
      url: p.url,
      ratio: p.width > 0 && p.height > 0 ? p.width / p.height : 4 / 3,
      author: p.author?.name ? { name: String(p.author.name), uri: safeUrl(p.author.uri) } : null,
    }));
}

// A photo tile's width at a strip height: as the photo is, between a tall and a wide crop.
export const tileWidth = (ratio, height) => Math.round(height * Math.max(0.75, Math.min(1.6, ratio || 4 / 3)));
