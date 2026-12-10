// Which places the map shows off, and the lists' filters. Pure functions, no React.
import { haversineKm } from "../place/near.js";
import { openStatus } from "./card.js";

// A Tribe pick: a place from our catalogue (or the server's "place" source).
export const isPick = (s) => !!s && (s.source === "tribe" || s.source === "place" || !!s.place);
export const hasPhoto = (s) => !!(s?.photo && typeof s.photo.url === "string" && s.photo.url);

// A rating weighed by how many gave it, so a 5.0 from three people ranks under a 4.6 from
// 1,200 (a Bayesian average around 4.0). -1 for a place nobody has rated.
const PRIOR = 4, WEIGHT = 40;
export function quality(s) {
  const r = Number(s?.rating);
  if (!Number.isFinite(r) || r <= 0) return -1;
  const n = Math.max(0, Number(s?.ratings) || 0);
  return (r * n + PRIOR * WEIGHT) / (n + WEIGHT);
}
const better = (a, b) => quality(b) - quality(a) || (Number(b.ratings) || 0) - (Number(a.ratings) || 0);

// The places drawn as photo pins: every Tribe pick that has its own photo, then the best-rated
// other places that have one, at most `max` of those. Everything else is an icon pin.
//   spots: the single (unclustered) places in view; photo(spot): whether it has its own photo
export function photoPinIds(spots, { max = 6, photo = hasPhoto } = {}) {
  const ids = new Set();
  for (const s of spots || []) if (isPick(s) && photo(s)) ids.add(s.id);
  (spots || []).filter((s) => !isPick(s) && photo(s)).sort(better).slice(0, Math.max(0, max)).forEach((s) => ids.add(s.id));
  return ids;
}

// The faces of a group pin: its best members that have photos, at most two.
export function groupFaces(members, photo = hasPhoto) {
  return (members || []).filter(photo).sort((a, b) => Number(isPick(b)) - Number(isPick(a)) || better(a, b)).slice(0, 2);
}

// A layer's list: best first when most places are rated, else nearest the middle of the map.
export function rankSpots(spots, centre) {
  const all = spots || [];
  const d = (s) => (centre ? haversineKm(centre, s) : 0);
  const rated = all.filter((s) => quality(s) > 0).length;
  if (!rated || rated < all.length / 2) return [...all].sort((a, b) => d(a) - d(b));
  return [...all].sort((a, b) => better(a, b) || d(a) - d(b));
}

// ---- the lists' filters ----
export const FILTERS = [
  { key: "open", label: "Open now" },
  { key: "top", label: "Rated 4.5+" },
  { key: "cheap", label: "₹–₹₹" },
];
// A place passes a filter only when it says so: one with no hours is not "open now", one with
// no rating is not "4.5+", one with no price is not "₹–₹₹".
const PASS = {
  open: (s, now) => ["open", "soon"].includes(openStatus(s, null, now)?.tone),
  top: (s) => Number(s.rating) >= 4.5,
  cheap: (s) => Number.isInteger(s.price) && s.price >= 0 && s.price <= 2,
};
export function applyFilters(spots, on, now = new Date()) {
  const keys = [...(on || [])].filter((k) => PASS[k]);
  if (!keys.length) return spots || [];
  return (spots || []).filter((s) => keys.every((k) => PASS[k](s, now)));
}
export function toggleFilter(on, key) {
  const next = new Set(on || []);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}
