// A place's own photo, at the size it is drawn. Pure functions, no React.
//
// photoAt stands in for the map engine's photoAt (map/results.js) with the same signature:
// once that lands, export it from here instead and every caller follows.
import { ownPhoto } from "./photo.js";

const SIZE_KEYS = ["maxWidthPx", "maxwidth", "w", "width"];

// photo: { url, width, height, author } (or a bare url) -> its url asking for `width` px. A url
// with no size in it (one of our own files) is used as it is.
export function photoAt(photo, width) {
  const url = typeof photo === "string" ? photo : photo?.url;
  if (!url || typeof url !== "string") return null;
  const w = Math.max(16, Math.round(Number(width) || 0));
  try {
    const u = new URL(url, "https://tt.invalid");
    const key = SIZE_KEYS.find((k) => u.searchParams.has(k));
    if (!key) return url;
    u.searchParams.set(key, String(w));
    return u.origin === "https://tt.invalid" ? u.pathname + u.search + u.hash : u.href;
  } catch {
    return url;
  }
}

// A spot's own photo: Google's (spot.photo) or our catalogue's, never a stand-in.
//   -> { url, width, height, author, small, position, caption } or null
export function spotPhoto(spot) {
  if (spot?.photo && typeof spot.photo.url === "string" && spot.photo.url) return spot.photo;
  const own = ownPhoto(spot);
  return own ? { url: own.src, small: own.small || null, position: own.position || null, caption: own.caption || null, author: null } : null;
}

// Its url at a width: our small file when that is enough, Google's sized to fit.
export function spotPhotoUrl(spot, width) {
  const ph = spotPhoto(spot);
  if (!ph) return null;
  if (ph.small && width <= 400) return ph.small;
  return photoAt(ph, width);
}
