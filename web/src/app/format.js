// Formatting helpers shared by every screen. Pure functions, no React.
const DAY = 86400000;
const toMs = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const utc = (iso) => new Date(toMs(iso));

export const inr = (rupees) => "₹" + Math.round(rupees || 0).toLocaleString("en-IN");
export const inrPaise = (paise) => inr((paise || 0) / 100);

// Minutes after midnight -> "2:05 pm" (or "2:05" with { suffix: false }).
export function clock(min, { suffix = true } = {}) {
  const h = Math.floor(min / 60) % 24, m = Math.round(min % 60);
  const s = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
  return suffix ? s + (h < 12 ? " am" : " pm") : s;
}
// 95 -> "1 h 35 m", 40 -> "40 min"
export function duration(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} m` : `${h} h`;
}

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDays = (iso, n) => new Date(toMs(iso) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);
export const daysUntil = (iso) => daysBetween(todayIso(), iso);
const fmt = (iso, opts) => utc(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });
export const dayLabel = (iso) => fmt(iso, { weekday: "short", day: "numeric", month: "short" }); // "Fri 25 Dec"
export const shortDate = (iso) => fmt(iso, { day: "numeric", month: "short" }); // "25 Dec"
export const monthName = (iso, long = false) => fmt(iso, { month: long ? "long" : "short" });
// "25 – 27 Dec" or "30 Dec – 1 Jan"
export function rangeLabel(startIso, days) {
  const end = addDays(startIso, Math.max(0, days - 1));
  if (days <= 1) return shortDate(startIso);
  return startIso.slice(0, 7) === end.slice(0, 7)
    ? `${+startIso.slice(8)} – ${shortDate(end)}`
    : `${shortDate(startIso)} – ${shortDate(end)}`;
}

export function greeting(date = new Date()) {
  const h = date.getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
export const initials = (name = "") =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "?";
export const firstName = (name = "") => name.trim().split(/\s+/)[0] || name;
