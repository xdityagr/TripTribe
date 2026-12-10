// Map maths for the schematic map. Pure functions, no React.
//
// Places are projected with an equirectangular projection (x = lon·cos(lat0), y = −lat),
// fitted to the viewport so every point lands inside the padded box. That "world" is then
// panned and zoomed by a view { k, x, y }: screen = world · k + (x, y).

const KM_PER_DEG = 111.32;

export function boundsOf(points) {
  const lats = points.map((p) => p.lat), lons = points.map((p) => p.lon);
  return { minLat: Math.min(...lats), maxLat: Math.max(...lats), minLon: Math.min(...lons), maxLon: Math.max(...lons) };
}

// pad: { top, right, bottom, left } in px. minSpanKm keeps one or two close points from
// being blown up to street level.
export function fitProjection(points, { width, height, pad = {}, minSpanKm = 1.2 } = {}) {
  const p = { top: 0, right: 0, bottom: 0, left: 0, ...pad };
  const pts = points.length ? points : [{ lat: 0, lon: 0 }];
  const b = boundsOf(pts);
  const lat0 = (b.minLat + b.maxLat) / 2;
  const c = Math.cos((lat0 * Math.PI) / 180);
  const minSpan = minSpanKm / KM_PER_DEG;
  const spanX = Math.max((b.maxLon - b.minLon) * c, minSpan);
  const spanY = Math.max(b.maxLat - b.minLat, minSpan);
  const boxW = Math.max(1, width - p.left - p.right);
  const boxH = Math.max(1, height - p.top - p.bottom);
  const scale = Math.min(boxW / spanX, boxH / spanY); // px per projected degree
  const midX = ((b.minLon + b.maxLon) / 2) * c;
  const midY = -lat0;
  const cx = p.left + boxW / 2, cy = p.top + boxH / 2;
  return {
    scale,
    lat0,
    kmPerPx: KM_PER_DEG / scale,
    project: ({ lat, lon }) => ({ x: cx + (lon * c - midX) * scale, y: cy + (-lat - midY) * scale }),
    unproject: ({ x, y }) => ({ lat: -((y - cy) / scale + midY), lon: ((x - cx) / scale + midX) / c }),
  };
}

export const IDENTITY = { k: 1, x: 0, y: 0 };

export const toScreen = (pt, v) => ({ x: pt.x * v.k + v.x, y: pt.y * v.k + v.y });
export const toWorld = (pt, v) => ({ x: (pt.x - v.x) / v.k, y: (pt.y - v.y) / v.k });

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Zoom by `factor` keeping the screen point (cx, cy) fixed.
export function zoomAbout(v, factor, cx, cy, min = 0.6, max = 8) {
  const k = clamp(v.k * factor, min, max);
  const f = k / v.k;
  return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
}

// The view that puts world point `pt` at screen (cx, cy), at zoom k.
export function centreOn(v, pt, cx, cy, k = v.k) {
  return { k, x: cx - pt.x * k, y: cy - pt.y * k };
}

// Keep some of the world box on screen so the map can't be flung away.
export function clampView(v, box, width, height, margin = 80) {
  const left = box.left * v.k + v.x, right = box.right * v.k + v.x;
  const top = box.top * v.k + v.y, bottom = box.bottom * v.k + v.y;
  let { x, y } = v;
  if (right < margin) x += margin - right;
  if (left > width - margin) x -= left - (width - margin);
  if (bottom < margin) y += margin - bottom;
  if (top > height - margin) y -= top - (height - margin);
  return { k: v.k, x, y };
}

// Where to draw a marker for a point outside `rect` ({ left, top, right, bottom }):
// on the rect's edge, along the line from the rect's centre. null when the point is inside.
export function edgeMarker(pt, rect) {
  if (pt.x >= rect.left && pt.x <= rect.right && pt.y >= rect.top && pt.y <= rect.bottom) return null;
  const cx = (rect.left + rect.right) / 2, cy = (rect.top + rect.bottom) / 2;
  const dx = pt.x - cx, dy = pt.y - cy;
  const hw = (rect.right - rect.left) / 2, hh = (rect.bottom - rect.top) / 2;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  const x = cx + dx * t, y = cy + dy * t;
  const side = Math.abs(x - rect.left) < 0.5 ? "left" : Math.abs(x - rect.right) < 0.5 ? "right"
    : Math.abs(y - rect.top) < 0.5 ? "top" : "bottom";
  return { x, y, side };
}

// Push markers on the same side apart so their pills don't overlap. On the left and right
// edges they stack `gap` apart; along the top and bottom each needs half its own width
// (width(m)) plus half its neighbour's.
// With `row` ({ left, right }), pills along the top and bottom are also kept inside it:
// a pass from the right pulls back any that ran over, without letting them overlap.
export function spreadMarkers(markers, gap = 34, width = () => 0, row = null) {
  const out = markers.map((m) => ({ ...m }));
  for (const side of ["left", "right", "top", "bottom"]) {
    const axis = side === "left" || side === "right" ? "y" : "x";
    const group = out.filter((m) => m.side === side).sort((a, b) => a[axis] - b[axis]);
    const need = (a, b) => (axis === "y" ? gap : Math.max(gap, (width(a) + width(b)) / 2 + 8));
    const was = group.map((mk) => mk.x);
    if (axis === "x" && row && group.length) group[0].x = Math.max(group[0].x, row.left + width(group[0]) / 2);
    for (let i = 1; i < group.length; i++) {
      if (group[i][axis] - group[i - 1][axis] < need(group[i], group[i - 1])) group[i][axis] = group[i - 1][axis] + need(group[i], group[i - 1]);
    }
    if (axis === "x" && row && group.length) {
      const last = group[group.length - 1];
      last.x = Math.min(last.x, row.right - width(last) / 2);
      for (let i = group.length - 2; i >= 0; i--) group[i].x = Math.min(group[i].x, group[i + 1].x - need(group[i], group[i + 1]));
      // Too many to fit in one row: wrap onto a second line, inwards from the edge.
      if (group[0].x - width(group[0]) / 2 < row.left) {
        let cursor = row.left, line = 0;
        group.forEach((mk, i) => {
          const w = width(mk);
          let x = Math.max(was[i], cursor + w / 2);
          if (x + w / 2 > row.right && cursor > row.left) {
            line++;
            x = Math.max(was[i], row.left + w / 2);
          }
          mk.x = Math.min(x, row.right - w / 2);
          mk.y += line * gap * (side === "top" ? 1 : -1);
          cursor = mk.x + w / 2 + 8;
        });
      }
    }
  }
  return out;
}

// Pins closer than `d` px are nudged apart (a few rounds of pairwise pushes), so two
// places across the street from each other don't hide one another. Returns id -> { x, y }.
export function declutter(items, d = 40, rounds = 4) {
  const pts = items.map((p) => ({ ...p }));
  for (let r = 0; r < rounds; r++) {
    let moved = false;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        let dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
        if (dist >= d) continue;
        if (dist < 0.01) {
          const ang = (i * 2.399 + j) % (2 * Math.PI); // steady, not random
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          dist = 1;
        }
        const push = (d - Math.hypot(b.x - a.x, b.y - a.y)) / 2;
        const ux = dx / dist, uy = dy / dist;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
        moved = true;
      }
    if (!moved) break;
  }
  return Object.fromEntries(pts.map((p) => [p.id, { x: p.x, y: p.y }]));
}

// The points worth framing at first: drop far outliers (a day trip out of town) so the
// cluster you'll walk stays readable; the outliers get edge markers instead.
export function framePoints(points, { minKm = 1.5, factor = 2.5 } = {}) {
  if (points.length <= 2) return points;
  const med = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const c = { lat: med(points.map((p) => p.lat)), lon: med(points.map((p) => p.lon)) };
  const km = (p) => Math.hypot((p.lat - c.lat) * KM_PER_DEG, (p.lon - c.lon) * KM_PER_DEG * Math.cos((c.lat * Math.PI) / 180));
  const limit = Math.max(minKm, factor * med(points.map(km)));
  const kept = points.filter((p) => km(p) <= limit);
  return kept.length ? kept : points;
}

// Distance between two pointers, and their midpoint, for pinch zoom.
export function pinch(a, b) {
  return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
