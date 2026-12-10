import React, { useMemo } from "react";

// A schematic street texture: an irregular block network and a few arterial roads drawn
// from a seed, so each city gets its own pattern. It is decoration, not geography, and the
// map says so. Everything lives in world space; strokes don't scale, so zooming in opens
// the blocks up while the streets stay crisp. The paths are memoised, so panning only
// changes one transform.
export function Backdrop({ view, width, height, seed, box }) {
  const streets = useMemo(() => {
    const { lanes, roads } = network(seed, box);
    return (
      <>
        <path d={lanes} stroke="#ffffff" strokeWidth={2.6} fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        {roads.map((d, i) => (
          <g key={i}>
            <path d={d} stroke="#e2dfd6" strokeWidth={11} fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <path d={d} stroke="#ffffff" strokeWidth={8.5} fill="none" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </>
    );
  }, [seed, box?.left, box?.top, box?.right, box?.bottom]);
  return (
    <svg className="tt-map-bg" width={width} height={height} aria-hidden="true" focusable="false">
      <rect width={width} height={height} fill="#f1efe9" />
      <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>{streets}</g>
    </svg>
  );
}

function network(seed = "", box) {
  if (!box) return { lanes: "", roads: [] };
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 17);
  const rnd = () => (h = (h * 1664525 + 1013904223) >>> 0) / 4294967296;
  const pad = 900;
  const L = box.left - pad, R = box.right + pad, T = box.top - pad, B = box.bottom + pad;
  const W = R - L, H = B - T;

  // Lanes: a tilted grid of jittered nodes; about half the block edges become streets.
  const tilt = (rnd() - 0.5) * 0.6;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const span = Math.max(W, H) * 1.25; // covers the box at any tilt
  const n = Math.min(56, Math.ceil(span / 120));
  const step = span / n;
  const cx = L + W / 2, cy = T + H / 2;
  const node = [];
  for (let r = 0; r <= n; r++) {
    node.push([]);
    for (let c = 0; c <= n; c++) {
      const gx = c * step - span / 2 + (rnd() - 0.5) * step * 0.38;
      const gy = r * step - span / 2 + (rnd() - 0.5) * step * 0.38;
      node[r].push([cx + gx * cos - gy * sin, cy + gx * sin + gy * cos]);
    }
  }
  const rows = n, cols = n;
  let lanes = "";
  const seg = (a, b) => (lanes += `M${a[0] | 0} ${a[1] | 0}L${b[0] | 0} ${b[1] | 0}`);
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      if (c < cols && rnd() < 0.55) seg(node[r][c], node[r][c + 1]);
      if (r < rows && rnd() < 0.55) seg(node[r][c], node[r + 1][c]);
    }

  // Arterials: lazy S-curves right across the city, never loops.
  const roads = [];
  for (let i = 0; i < 4; i++) {
    const across = i % 2 === 0;
    const a = across ? [L, T + H * (0.2 + 0.6 * rnd())] : [L + W * (0.2 + 0.6 * rnd()), T];
    const b = across ? [R, T + H * (0.2 + 0.6 * rnd())] : [L + W * (0.2 + 0.6 * rnd()), B];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const j1 = (rnd() - 0.5) * 0.35 * len, j2 = (rnd() - 0.5) * 0.35 * len;
    const c1 = [a[0] + dx / 3 + nx * j1, a[1] + dy / 3 + ny * j1];
    const c2 = [a[0] + (2 * dx) / 3 + nx * j2, a[1] + (2 * dy) / 3 + ny * j2];
    roads.push(`M${a[0] | 0} ${a[1] | 0}C${c1[0] | 0} ${c1[1] | 0} ${c2[0] | 0} ${c2[1] | 0} ${b[0] | 0} ${b[1] | 0}`);
  }
  return { lanes, roads };
}
