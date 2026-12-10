import test from "node:test";
import assert from "node:assert/strict";
import {
  boundsOf, fitProjection, toScreen, toWorld, zoomAbout, centreOn, clampView, edgeMarker, spreadMarkers, pinch, IDENTITY,
  framePoints, declutter,
} from "./project.js";

test("frame points drop a far outlier but keep a tight cluster whole", () => {
  const cluster = [
    { lat: 24.5765, lon: 73.6835 },
    { lat: 24.5797, lon: 73.6808 },
    { lat: 24.5796, lon: 73.6811 },
    { lat: 24.579, lon: 73.682 },
  ];
  const far = { lat: 24.6138, lon: 73.6584 }; // about 4.5 km out
  assert.deepEqual(framePoints([...cluster, far]), cluster);
  assert.deepEqual(framePoints(cluster), cluster);
  assert.deepEqual(framePoints([cluster[0], far]), [cluster[0], far]);
  // A spread-out day is kept whole.
  const spread = [{ lat: 0, lon: 0 }, { lat: 0, lon: 0.05 }, { lat: 0.05, lon: 0 }, { lat: 0.05, lon: 0.05 }];
  assert.equal(framePoints(spread).length, 4);
});

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

const udaipur = [
  { lat: 24.5765, lon: 73.6835 },
  { lat: 24.5797, lon: 73.6808 },
  { lat: 24.6138, lon: 73.6584 },
  { lat: 24.5825, lon: 73.6896 },
];
const opts = { width: 390, height: 844, pad: { top: 150, right: 30, bottom: 300, left: 30 } };

test("bounds", () => {
  assert.deepEqual(boundsOf(udaipur), { minLat: 24.5765, maxLat: 24.6138, minLon: 73.6584, maxLon: 73.6896 });
});

test("every point lands inside the padded box, and the box is used", () => {
  const proj = fitProjection(udaipur, opts);
  const xy = udaipur.map(proj.project);
  for (const { x, y } of xy) {
    assert.ok(x >= 30 - 1e-6 && x <= 360 + 1e-6, `x ${x}`);
    assert.ok(y >= 150 - 1e-6 && y <= 544 + 1e-6, `y ${y}`);
  }
  // One axis spans the full box.
  const xs = xy.map((p) => p.x), ys = xy.map((p) => p.y);
  const wUsed = Math.max(...xs) - Math.min(...xs), hUsed = Math.max(...ys) - Math.min(...ys);
  assert.ok(Math.abs(wUsed - 330) < 1e-6 || Math.abs(hUsed - 394) < 1e-6);
});

test("north is up, east is right, and unproject inverts project", () => {
  const proj = fitProjection(udaipur, opts);
  const north = proj.project({ lat: 24.6138, lon: 73.6584 });
  const south = proj.project({ lat: 24.5765, lon: 73.6835 });
  assert.ok(north.y < south.y);
  assert.ok(proj.project({ lat: 24.58, lon: 73.69 }).x > proj.project({ lat: 24.58, lon: 73.66 }).x);
  const back = proj.unproject(proj.project(udaipur[3]));
  close(back.lat, udaipur[3].lat);
  close(back.lon, udaipur[3].lon);
});

test("distances keep their shape: a km east is as long as a km north", () => {
  const proj = fitProjection(udaipur, opts);
  const o = proj.project({ lat: 24.59, lon: 73.67 });
  const n = proj.project({ lat: 24.59 + 1 / 111.32, lon: 73.67 });
  const e = proj.project({ lat: 24.59, lon: 73.67 + 1 / (111.32 * Math.cos((proj.lat0 * Math.PI) / 180)) });
  close(Math.abs(n.y - o.y), Math.abs(e.x - o.x), 1e-3);
  close(proj.kmPerPx * Math.abs(n.y - o.y), 1, 1e-6);
});

test("a single point sits in the middle of the box", () => {
  const proj = fitProjection([{ lat: 12.3, lon: 76.6 }], opts);
  const p = proj.project({ lat: 12.3, lon: 76.6 });
  close(p.x, 195);
  close(p.y, 150 + 394 / 2);
  assert.ok(Number.isFinite(proj.scale));
});

test("zoom keeps the focal point still and respects limits", () => {
  const v = zoomAbout(IDENTITY, 2, 100, 200);
  assert.equal(v.k, 2);
  const w = toWorld({ x: 100, y: 200 }, IDENTITY);
  const s = toScreen(w, v);
  close(s.x, 100);
  close(s.y, 200);
  assert.equal(zoomAbout(IDENTITY, 100, 0, 0).k, 8);
  assert.equal(zoomAbout(IDENTITY, 0.01, 0, 0).k, 0.6);
});

test("centre on a point", () => {
  const v = centreOn({ k: 2, x: 0, y: 0 }, { x: 50, y: 60 }, 195, 300);
  const s = toScreen({ x: 50, y: 60 }, v);
  close(s.x, 195);
  close(s.y, 300);
});

test("clamp view keeps part of the world on screen", () => {
  const box = { left: 0, top: 0, right: 100, bottom: 100 };
  const v = clampView({ k: 1, x: -1000, y: 2000 }, box, 390, 844, 80);
  assert.equal(v.x, -20); // right edge at 80
  assert.equal(v.y, 764); // top edge at height - 80
  assert.deepEqual(clampView({ k: 1, x: 10, y: 10 }, box, 390, 844), { k: 1, x: 10, y: 10 });
});

test("edge markers clamp off-screen points to the visible rect", () => {
  const rect = { left: 20, top: 100, right: 370, bottom: 500 };
  assert.equal(edgeMarker({ x: 100, y: 200 }, rect), null);
  const up = edgeMarker({ x: 195, y: -300 }, rect);
  assert.equal(up.side, "top");
  close(up.y, 100);
  close(up.x, 195);
  const left = edgeMarker({ x: -500, y: 300 }, rect);
  assert.equal(left.side, "left");
  close(left.x, 20);
  const corner = edgeMarker({ x: 1000, y: 1000 }, rect);
  assert.ok(corner.x <= 370 + 1e-6 && corner.y <= 500 + 1e-6);
});

test("spread markers apart on the same side", () => {
  const out = spreadMarkers([{ side: "left", x: 20, y: 100 }, { side: "left", x: 20, y: 110 }, { side: "top", x: 50, y: 100 }], 30);
  const left = out.filter((m) => m.side === "left").map((m) => m.y).sort((a, b) => a - b);
  assert.deepEqual(left, [100, 130]);
  assert.equal(out[2].x, 50);
});

test("spread markers along the top uses their widths", () => {
  const out = spreadMarkers([{ side: "top", x: 100, y: 0 }, { side: "top", x: 120, y: 0 }], 30, () => 160);
  const xs = out.map((m) => m.x).sort((a, b) => a - b);
  assert.deepEqual(xs, [100, 268]);
  // Kept inside a 20..370 row: the second is pulled back and the first moves to make room.
  const row = spreadMarkers([{ side: "top", x: 300, y: 0 }, { side: "top", x: 310, y: 0 }], 30, () => 160, { left: 20, right: 370 });
  assert.deepEqual(row.map((m) => m.x).sort((a, b) => a - b), [122, 290]);
  // Two 200px pills can't share a 350px row: the second wraps onto a line below.
  const wrap = spreadMarkers([{ side: "top", x: 100, y: 180 }, { side: "top", x: 300, y: 180 }], 42, () => 200, { left: 20, right: 370 });
  const [a, b] = [...wrap].sort((p, q) => p.y - q.y);
  assert.deepEqual([a.x, a.y, b.x, b.y], [120, 180, 270, 222]);
  assert.ok(wrap.every((m) => m.x - 100 >= 20 && m.x + 100 <= 370));
});

test("declutter pushes overlapping pins apart and leaves spaced ones alone", () => {
  const out = declutter([{ id: "a", x: 100, y: 100 }, { id: "b", x: 110, y: 100 }, { id: "c", x: 300, y: 300 }], 40);
  assert.ok(Math.hypot(out.a.x - out.b.x, out.a.y - out.b.y) >= 39.9);
  assert.deepEqual(out.c, { x: 300, y: 300 });
  // Centre of the pair stays put.
  close((out.a.x + out.b.x) / 2, 105);
  // Exactly on top of each other still separates.
  const same = declutter([{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 0 }], 40);
  assert.ok(Math.hypot(same.a.x - same.b.x, same.a.y - same.b.y) >= 39.9);
});

test("pinch distance and midpoint", () => {
  assert.deepEqual(pinch({ x: 0, y: 0 }, { x: 6, y: 8 }), { d: 10, x: 3, y: 4 });
});
