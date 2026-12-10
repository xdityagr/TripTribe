// Boxes, clusters and other map arithmetic. Pure functions, no React and no MapLibre.

export const INDIA = [68, 6, 98, 37.5]; // west, south, east, north
export const MAX_BOUNDS = [[60, 0], [106, 42]]; // how far the map may pan: India and its neighbours
export const MIN_NEARBY_ZOOM = 11; // "what's around" needs about a city's worth of map
const MAX_SPAN = 0.36; // degrees: a little inside the server's limits (0.4 and 0.06)
const MAX_AREA = 0.05;

const r4 = (v) => Math.round(v * 1e4) / 1e4;
const ok = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon);

export function inIndia(p) {
  return !!ok(p) && p.lon >= INDIA[0] && p.lon <= INDIA[2] && p.lat >= INDIA[1] && p.lat <= INDIA[3];
}

// [w, s, e, n] cut down around its centre to what the server accepts, keeping its shape.
export function capBox([w, s, e, n]) {
  let dx = e - w, dy = n - s;
  const cx = (w + e) / 2, cy = (s + n) / 2;
  const fit = Math.min(1, MAX_SPAN / dx, MAX_SPAN / dy);
  dx *= fit;
  dy *= fit;
  if (dx * dy > MAX_AREA) {
    const k = Math.sqrt(MAX_AREA / (dx * dy));
    dx *= k;
    dy *= k;
  }
  if (fit === 1 && dx === e - w && dy === n - s) return [r4(w), r4(s), r4(e), r4(n)];
  return [r4(cx - dx / 2), r4(cy - dy / 2), r4(cx + dx / 2), r4(cy + dy / 2)];
}

export const boxParam = (box) => box.map((v) => v.toFixed(4)).join(",");

// World pixels at a zoom (512 px tiles, as MapLibre draws them).
function world(p, zoom) {
  const size = 512 * 2 ** zoom;
  const lat = Math.max(-85, Math.min(85, p.lat)) * (Math.PI / 180);
  return {
    x: ((p.lon + 180) / 360) * size,
    y: ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * size,
  };
}

// Greedy screen-space clustering: each point joins the first cluster whose leader is within
// `radius` px at this zoom. Points earlier in the list lead (pass notable ones first).
// -> [{ id, lat, lon, count, members }], a lone point keeping its own id.
export function cluster(points, zoom, radius = 44) {
  const groups = [];
  for (const p of points) {
    if (!ok(p)) continue;
    const at = world(p, zoom);
    const near = groups.find((g) => Math.abs(g.x - at.x) <= radius && Math.abs(g.y - at.y) <= radius
      && Math.hypot(g.x - at.x, g.y - at.y) <= radius);
    if (near) near.members.push(p);
    else groups.push({ ...at, members: [p] });
  }
  return groups.map(({ members }) => {
    const count = members.length;
    if (count === 1) return { id: members[0].id, lat: members[0].lat, lon: members[0].lon, count, members };
    const lat = members.reduce((a, m) => a + m.lat, 0) / count;
    const lon = members.reduce((a, m) => a + m.lon, 0) / count;
    return { id: "c:" + members[0].id, lat, lon, count, members };
  });
}

// The groups that don't sit on top of a pin of another set: a layer's pins give way to the
// Tribe picks drawn over them, as a map hides the labels that would collide. (They stay in the
// sheet's list.) `radius` is in screen px at this zoom.
export function clearOf(groups, others, zoom, radius = 30) {
  const taken = others.filter(ok).map((o) => world(o, zoom));
  if (!taken.length) return groups;
  return groups.filter((g) => {
    const at = world(g, zoom);
    return !taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < radius);
  });
}

// Clusters are worked out again only when the zoom crosses a half level.
export const zoomBucket = (z) => Math.floor(z * 2) / 2;

// [[w, s], [e, n]] around the points, padded when there is only one.
export function boundsOf(points) {
  const pts = (points || []).filter(ok);
  if (!pts.length) return null;
  let w = Math.min(...pts.map((p) => p.lon)), e = Math.max(...pts.map((p) => p.lon));
  let s = Math.min(...pts.map((p) => p.lat)), n = Math.max(...pts.map((p) => p.lat));
  if (pts.length === 1) {
    w -= 0.006;
    e += 0.006;
    s -= 0.005;
    n += 0.005;
  }
  return [[w, s], [e, n]];
}

// [w, s, e, n] reaching `d` degrees each way from p (what a list without a map covers).
export function boxAround(p, d) {
  return [r4(p.lon - d), r4(p.lat - d), r4(p.lon + d), r4(p.lat + d)];
}

// Has the view moved far enough from the area we loaded to offer "Search this area"?
export function movedFar(loaded, now) {
  if (!loaded || !now) return false;
  const span = (b) => Math.max(b[2] - b[0], b[3] - b[1]);
  const ratio = span(now) / span(loaded);
  if (ratio > 2 || ratio < 0.5) return true;
  const dx = Math.abs((now[0] + now[2]) / 2 - (loaded[0] + loaded[2]) / 2) / (loaded[2] - loaded[0]);
  const dy = Math.abs((now[1] + now[3]) / 2 - (loaded[1] + loaded[3]) / 2) / (loaded[3] - loaded[1]);
  return Math.max(dx, dy) > 0.4;
}

// Can this browser draw the map? WebGL may be missing, switched off or blocked.
export function canWebGL(doc = globalThis.document) {
  try {
    const canvas = doc.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}
