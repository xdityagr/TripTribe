// Camera arithmetic for the Google base map (gmaps.js), so it moves the way MapLibre does: the
// same zoom numbers, the same padding and offset, the same eased and flown moves. Pure functions,
// no Google and no DOM.
//
// Zoom here is MapLibre's: a 512 px world at zoom 0. Google draws a 256 px world, so Google's
// zoom is one more for the same scale (toGoogleZoom). The rest of the app (clusters, layer
// zooms, the start zooms) keeps using MapLibre's numbers.
// Points are { lat, lon }; screen offsets are [x, y] px from the middle of the map, y down.

export const TILE = 512;
export const toGoogleZoom = (z) => z + 1;
export const fromGoogleZoom = (z) => z - 1;

const MAX_LAT = 85.051129;
const clampLat = (lat) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));

// Web Mercator, 0..1 across the world.
export function toUnit(p) {
  const lat = clampLat(p.lat) * (Math.PI / 180);
  return { x: (p.lon + 180) / 360, y: (1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 };
}
export function fromUnit(u) {
  const n = Math.PI - 2 * Math.PI * u.y;
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lon: u.x * 360 - 180 };
}
// World pixels at a zoom, and back.
export const worldSize = (zoom) => TILE * 2 ** zoom;
export function toWorld(p, zoom) {
  const u = toUnit(p), s = worldSize(zoom);
  return { x: u.x * s, y: u.y * s };
}
export const fromWorld = (w, zoom) => fromUnit({ x: w.x / worldSize(zoom), y: w.y / worldSize(zoom) });

// Padding as MapLibre takes it: a number for every side, or some sides.
export function padOf(p) {
  if (Number.isFinite(p)) return { top: p, bottom: p, left: p, right: p };
  const n = (v) => (Number.isFinite(v) ? v : 0);
  return { top: n(p?.top), bottom: n(p?.bottom), left: n(p?.left), right: n(p?.right) };
}

// Where, from the middle of the map, the camera's centre shows: the middle of the padded part,
// moved by the offset. (MapScreen's centreShift gives an offset that does the same for a move.)
export function anchorOf(padding, offset) {
  const p = padOf(padding);
  const [ox, oy] = Array.isArray(offset) ? offset : [offset?.x || 0, offset?.y || 0];
  return [(p.left - p.right) / 2 + (ox || 0), (p.top - p.bottom) / 2 + (oy || 0)];
}

// The map's centre that puts `point` at `anchor` px from the middle, at `zoom`.
export function centreFor(point, zoom, anchor = [0, 0]) {
  const w = toWorld(point, zoom);
  return fromWorld({ x: w.x - anchor[0], y: w.y - anchor[1] }, zoom);
}

// Screen px of `point` on a map of `size` { w, h } centred on `centre` at `zoom`, and back.
export function project(point, centre, zoom, size) {
  const a = toWorld(point, zoom), c = toWorld(centre, zoom);
  return { x: size.w / 2 + (a.x - c.x), y: size.h / 2 + (a.y - c.y) };
}
export function unproject(px, centre, zoom, size) {
  const c = toWorld(centre, zoom);
  return fromWorld({ x: c.x + px.x - size.w / 2, y: c.y + px.y - size.h / 2 }, zoom);
}

// [west, south, east, north] the map shows.
export function visibleBounds(centre, zoom, size) {
  const nw = unproject({ x: 0, y: 0 }, centre, zoom, size);
  const se = unproject({ x: size.w, y: size.h }, centre, zoom, size);
  return [nw.lon, se.lat, se.lon, nw.lat];
}

// The camera { centre, zoom } that shows bounds [[w, s], [e, n]] inside the padded part of the
// map, no closer than maxZoom (MapLibre's fitBounds).
export function fitCamera(bounds, size, { padding = 0, offset = [0, 0], maxZoom = 22, minZoom = 0 } = {}) {
  const [[w, s], [e, n]] = bounds;
  const p = padOf(padding);
  const a = toUnit({ lat: n, lon: w }), b = toUnit({ lat: s, lon: e });
  const spanX = Math.max(1e-12, (b.x - a.x) * TILE), spanY = Math.max(1e-12, (b.y - a.y) * TILE);
  const room = { w: Math.max(1, size.w - p.left - p.right), h: Math.max(1, size.h - p.top - p.bottom) };
  const zoom = Math.max(minZoom, Math.min(maxZoom, Math.log2(Math.min(room.w / spanX, room.h / spanY))));
  const middle = fromUnit({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return { centre: centreFor(middle, zoom, anchorOf(p, offset)), zoom };
}

// MapLibre's default easing, cubic-bezier(0.25, 0.1, 0.25, 1).
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = sx(t) - x;
      if (Math.abs(err) < 1e-6) break;
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    t = Math.max(0, Math.min(1, t));
    return sy(t);
  };
}
export const ease = bezier(0.25, 0.1, 0.25, 1);

const lerp = (a, b, k) => a + (b - a) * k;
const between = (from, to, k) => {
  const a = toUnit(from), b = toUnit(to);
  return fromUnit({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
};

// An eased move: { duration, at(k) } where k runs 0..1 (already eased by the caller) and at(k)
// is the camera { centre, zoom } then. Centre and zoom change together, as MapLibre's easeTo.
export function easePath(from, to) {
  return {
    at: (k) => (k >= 1 ? { centre: to.centre, zoom: to.zoom } : { centre: between(from.centre, to.centre, k), zoom: lerp(from.zoom, to.zoom, k) }),
  };
}

// A flight: out, across and back in, along the path van Wijk and Nuij describe (MapLibre's
// flyTo). -> { duration (ms, from speed), at(k) }.
export function flyPath(from, to, size, { speed = 1.2, curve = 1.42 } = {}) {
  const scale = 2 ** (to.zoom - from.zoom);
  const a = toWorld(from.centre, from.zoom), b = toWorld(to.centre, from.zoom);
  const u1 = Math.hypot(b.x - a.x, b.y - a.y);
  const w0 = Math.max(size.w, size.h), w1 = w0 / scale;
  const rho = curve, rho2 = rho * rho;
  const r = (i) => {
    const q = (w1 * w1 - w0 * w0 + (i ? -1 : 1) * rho2 * rho2 * u1 * u1) / (2 * (i ? w1 : w0) * rho2 * u1);
    return Math.log(Math.sqrt(q * q + 1) - q);
  };
  const r0 = r(0);
  let w = (s) => Math.cosh(r0) / Math.cosh(r0 + rho * s);
  let u = (s) => (w0 * ((Math.cosh(r0) * Math.tanh(r0 + rho * s) - Math.sinh(r0)) / rho2)) / u1;
  let S = (r(1) - r0) / rho;
  if (Math.abs(u1) < 1e-6 || !Number.isFinite(S)) {
    // Not going anywhere: only the zoom changes (or nothing does).
    if (Math.abs(w0 - w1) < 1e-6) return { duration: 0, at: () => ({ centre: to.centre, zoom: to.zoom }) };
    const dir = w1 < w0 ? -1 : 1;
    S = Math.abs(Math.log(w1 / w0)) / rho;
    u = () => 0;
    w = (s) => Math.exp(dir * rho * s);
  }
  return {
    duration: (1000 * S) / speed,
    at: (k) => {
      if (k >= 1) return { centre: to.centre, zoom: to.zoom };
      const s = k * S;
      return { centre: between(from.centre, to.centre, u(s)), zoom: from.zoom + Math.log2(1 / w(s)) };
    },
  };
}

// The trip route's line widths at a zoom, as the MapLibre layers draw them: from zoom 10 to 16,
// a 6 to 10 px casing under a 3 to 5 px line.
export function routeWidths(zoom) {
  const k = Math.max(0, Math.min(1, (zoom - 10) / 6));
  return { casing: lerp(6, 10, k), line: lerp(3, 5, k) };
}

const half = (v) => Math.round(v * 2) / 2;

// The route's ink: mint glowing on the dark map, a deeper teal on the light one; the core is the
// bright line down its middle.
export const ROUTE_INK = {
  light: { line: "#0c9c7b", glow: "#21c99c", core: "#eafff8" },
  dark: { line: "#5ee6b0", glow: "#5ee6b0", core: "#f0fff9" },
};
const DOT = "M -1,0 a 1,1 0 1,0 2,0 a 1,1 0 1,0 -2,0"; // a circle, radius 1

// google.maps.Polyline options for the route at a zoom, by role: a wide soft glow under every
// leg; ridden legs a solid line with a bright core; walked legs fine dots of the same ink; and an
// unseen line per leg that carries the gliding light (cometIcons).
export function routeLook(zoom, theme) {
  const ink = ROUTE_INK[theme === "dark" ? "dark" : "light"];
  const w = half(routeWidths(zoom).line);
  return {
    glow: { strokeColor: ink.glow, strokeOpacity: theme === "dark" ? 0.24 : 0.26, strokeWeight: half(w * 3.4), zIndex: 1, icons: [] },
    ride: { strokeColor: ink.line, strokeOpacity: 1, strokeWeight: w, zIndex: 2, icons: [] },
    core: { strokeColor: ink.core, strokeOpacity: theme === "dark" ? 0.8 : 0.3, strokeWeight: Math.max(1, half(w * 0.35)), zIndex: 3, icons: [] },
    walk: {
      strokeColor: ink.line, strokeOpacity: 0, strokeWeight: w, zIndex: 2,
      icons: [{ icon: { path: DOT, fillColor: ink.line, fillOpacity: 1, strokeOpacity: 0, scale: w * 0.45 }, offset: "0", repeat: `${Math.round(w * 2.2)}px` }],
    },
    comet: { strokeColor: ink.core, strokeOpacity: 0, strokeWeight: w, zIndex: 4, icons: [] },
  };
}

// The walk dots drift along the way you'll go at FLOW px a second, wrapping at their repeat.
const FLOW = 18; // px a second: calm
export function routeFlow(look, ms) {
  const dots = look.walk.icons[0];
  const repeat = parseFloat(dots.repeat) || 1;
  const moved = (Math.max(0, ms) / 1000) * FLOW;
  return { walk: { icons: [{ ...dots, offset: `${((moved % repeat) || 0.01).toFixed(2)}px` }] } };
}

// A new route draws itself in from the first stop over DRAW ms, fast then gentle (ease-out cubic):
// the fraction drawn at `ms`.
export const DRAW = 1100;
export function routeDraw(ms) {
  const t = Math.min(1, Math.max(0, ms / DRAW));
  return t >= 1 ? 1 : 1 - (1 - t) ** 3;
}

// Then a light glides from the first stop to the last in GLIDE ms (ease-in-out) and rests for
// REST ms: where it is along the whole route at `ms`, or null while drawing or resting.
const GLIDE = 3700;
const REST = 1500;
export function cometAt(ms) {
  if (ms < DRAW) return null;
  const t = (ms - DRAW) % (GLIDE + REST);
  if (t > GLIDE) return null;
  const k = t / GLIDE;
  return k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
}

// Which leg a point `p` of the way along the whole route is on, and how far along that leg.
export function spotOn(lengths, p) {
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let left = Math.min(1, Math.max(0, p)) * total;
  for (let leg = 0; leg < lengths.length; leg += 1) {
    if (left <= lengths[leg] || leg === lengths.length - 1) return { leg, at: lengths[leg] ? Math.min(1, left / lengths[leg]) : 1 };
    left -= lengths[leg];
  }
  return { leg: 0, at: 0 };
}

// How much of each leg is drawn when `f` of the whole route is.
export function drawnOf(lengths, f) {
  const total = lengths.reduce((a, b) => a + b, 0) || 1;
  let left = Math.min(1, Math.max(0, f)) * total;
  return lengths.map((len) => {
    const part = len ? Math.min(1, Math.max(0, left / len)) : 1;
    left -= len;
    return part;
  });
}

const flatLength = (a, b) => Math.hypot((b.lng - a.lng) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), b.lat - a.lat);
export const pathLength = (path) => path.slice(1).reduce((sum, p, i) => sum + flatLength(path[i], p), 0);

// The first `f` of a path ({lat, lng} points), its last point cut between two. Never fewer than
// two points.
export function partOf(path, f) {
  if (f >= 1) return path;
  let left = Math.max(0, f) * pathLength(path);
  const out = [path[0]];
  for (let i = 1; i < path.length; i += 1) {
    const step = flatLength(path[i - 1], path[i]);
    if (left >= step) {
      out.push(path[i]);
      left -= step;
      continue;
    }
    const k = step ? left / step : 0;
    out.push({ lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * k, lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * k });
    break;
  }
  return out.length < 2 ? [path[0], path[0]] : out;
}

// How many pixels long a path is at a zoom (MapLibre's: 512 px tiles), as Mercator draws it.
export const pathPixels = (path, zoom) =>
  path.slice(1).reduce((sum, p, i) => sum + flatLength(path[i], p) / Math.cos((((path[i].lat + p.lat) / 2) * Math.PI) / 180), 0) * ((512 * 2 ** zoom) / 360);

// The gliding light at `at` (0..1) along a leg `px` pixels long: a white bead in a soft glow,
// with TAIL fading dots TAIL_GAP px apart behind it (as many as fit on this leg).
const TAIL = 4;
const TAIL_GAP = 5;
export function cometIcons(look, at, px = 0) {
  const w = look.ride.strokeWeight;
  const dot = (fill, opacity, scale, f) => ({
    icon: { path: DOT, fillColor: fill, fillOpacity: opacity, strokeOpacity: 0, scale }, offset: `${+(f * 100).toFixed(2)}%`,
  });
  const tail = [];
  for (let i = 1; i <= TAIL && px > 0; i += 1) {
    const f = at - (i * TAIL_GAP) / px;
    if (f <= 0) break;
    tail.push(dot(look.core.strokeColor, 0.75 - i * 0.15, w * (0.8 - i * 0.12), f));
  }
  return [dot(look.glow.strokeColor, 0.4, w * 2.3, at), ...tail, dot("#ffffff", 1, w * 0.9, at)];
}

// How far up (px) Google's logo and credits move to clear a sheet `bottom` px tall, on a map
// `height` px tall whose top `top` px are under the search bar and chips: above the sheet, but
// never under those (they keep `room` px for themselves).
export function liftFor({ top = 0, bottom = 0 }, height, room = 32) {
  return Math.round(Math.max(0, Math.min(bottom, height - top - room)));
}
