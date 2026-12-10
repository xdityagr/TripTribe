// Badges on a stop card (Indoor, Hidden gem, Golden hour) and the sunset they hang on.
import { clock } from "../../app/format.js";

const RAD = Math.PI / 180;

// Approximate local sunset in minutes after midnight (NOAA solar equations, about ±3 min).
// tz is the offset from UTC in minutes; India is +5:30.
export function sunsetMinutes(lat, lon, iso, tz = 330) {
  const [y, m, d] = iso.split("-").map(Number);
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
  const g = ((2 * Math.PI) / 365) * (n - 1 + (18 - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);
  const h = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD;
  return Math.round(720 - 4 * (lon - h) - eq + tz);
}

export const GOLDEN_FALLBACK = 18 * 60; // "about 6 pm" when the place has no coordinates

// An outdoor stop that ends within the hour before sunset (or just after) catches the golden hour.
export function isGoldenHour(place, stop, sunset = GOLDEN_FALLBACK) {
  if (!place || place.indoor || !stop) return false;
  return stop.end >= sunset - 60 && stop.end <= sunset + 15;
}

// Up to two badges, most useful first.
export function stopBadges(place, stop, sunset = GOLDEN_FALLBACK) {
  const out = [];
  if (isGoldenHour(place, stop, sunset))
    out.push({ kind: "golden", icon: "sunset", label: `Golden hour ${clock(sunset, { suffix: false })}`, accent: true });
  if (place?.gem) out.push({ kind: "gem", icon: "spark", label: "Hidden gem", accent: true });
  if (place?.indoor) out.push({ kind: "indoor", icon: "roof", label: "Indoor", accent: false });
  return out.slice(0, 2);
}
