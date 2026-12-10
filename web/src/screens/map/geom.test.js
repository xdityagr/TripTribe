import test from "node:test";
import assert from "node:assert/strict";
import { MIN_NEARBY_ZOOM, boundsOf, boxAround, boxParam, canWebGL, capBox, clearOf, cluster, inIndia, movedFar, zoomBucket } from "./geom.js";

test("a small visible area is sent as it is", () => {
  const box = capBox([77.2, 28.6, 77.25, 28.66]);
  assert.deepEqual(box, [77.2, 28.6, 77.25, 28.66]);
  assert.equal(boxParam(box), "77.2000,28.6000,77.2500,28.6600");
});

test("a large visible area is cut down around its centre to what the server allows", () => {
  const [w, s, e, n] = capBox([76.5, 28.0, 78.1, 29.2]);
  assert.ok(e - w <= 0.36 + 1e-9 && n - s <= 0.36 + 1e-9);
  assert.ok((e - w) * (n - s) <= 0.05 + 1e-9);
  assert.ok(Math.abs((w + e) / 2 - 77.3) < 1e-6);
  assert.ok(Math.abs((s + n) / 2 - 28.6) < 1e-6);
  const [w2, s2, e2, n2] = capBox([77.0, 28.5, 77.35, 28.7]); // wide and short: only the area cap bites
  assert.ok((e2 - w2) * (n2 - s2) <= 0.05 + 1e-9);
  assert.ok(Math.abs((e2 - w2) / (n2 - s2) - 0.35 / 0.2) < 0.01); // keeps its shape
});

test("what's around needs a city-level zoom", () => {
  assert.ok(MIN_NEARBY_ZOOM >= 10.5 && MIN_NEARBY_ZOOM <= 12);
});

test("pins close together on screen gather into one cluster, apart when zoomed in", () => {
  const pts = [
    { id: "a", lat: 28.6, lon: 77.2 },
    { id: "b", lat: 28.6009, lon: 77.2009 }, // about 130 m away
    { id: "c", lat: 28.7, lon: 77.4 }, // across town
  ];
  const far = cluster(pts, 10, 44);
  assert.equal(far.length, 2);
  const ab = far.find((c) => c.count === 2);
  assert.deepEqual(ab.members.map((m) => m.id), ["a", "b"]);
  assert.equal(ab.id, "c:a");
  assert.ok(ab.lat > 28.6 && ab.lat < 28.6009);
  const single = far.find((c) => c.count === 1);
  assert.equal(single.id, "c");
  assert.equal(cluster(pts, 17, 44).length, 3);
  assert.deepEqual(cluster([], 12, 44), []);
});

test("a layer's pins give way to the Tribe picks they would sit under", () => {
  const pick = { id: "p", lat: 28.6, lon: 77.2 };
  const under = { id: "u", lat: 28.6001, lon: 77.2001 }; // about 15 m away
  const beside = { id: "b", lat: 28.6, lon: 77.2012 }; // about 120 m away
  // at zoom 16 a metre is about a pixel here: 15 m is under the pick, 120 m is clear of it
  assert.deepEqual(clearOf([under, beside], [pick], 16, 30).map((g) => g.id), ["b"]);
  // zoomed out, both sit on it
  assert.deepEqual(clearOf([under, beside], [pick], 12, 30), []);
  // nothing to give way to
  const groups = [under, beside];
  assert.equal(clearOf(groups, [], 16), groups);
});

test("a cluster is led by the first point given", () => {
  const pts = [{ id: "z", lat: 28.6, lon: 77.2 }, { id: "y", lat: 28.6001, lon: 77.2001 }];
  assert.equal(cluster(pts, 12, 44)[0].id, "c:z");
});

test("zoom buckets change every half level", () => {
  assert.equal(zoomBucket(12.3), 12);
  assert.equal(zoomBucket(12.6), 12.5);
  assert.equal(zoomBucket(13), 13);
});

test("bounds of a list of points, padded when there is only one", () => {
  assert.deepEqual(boundsOf([{ lat: 1, lon: 2 }, { lat: 3, lon: 0 }]), [[0, 1], [2, 3]]);
  const [[w, s], [e, n]] = boundsOf([{ lat: 28.6, lon: 77.2 }]);
  assert.ok(w < 77.2 && e > 77.2 && s < 28.6 && n > 28.6);
  assert.equal(boundsOf([]), null);
  assert.equal(boundsOf([null, { lat: NaN, lon: 1 }]), null);
});

test("the map has moved far from a loaded area when its centre leaves the middle or the zoom changes a lot", () => {
  const loaded = [77.2, 28.6, 77.26, 28.66];
  assert.equal(movedFar(loaded, [77.205, 28.605, 77.265, 28.665]), false);
  assert.equal(movedFar(loaded, [77.24, 28.6, 77.3, 28.66]), true);
  assert.equal(movedFar(loaded, [77.0, 28.4, 77.46, 28.86]), true); // zoomed well out
  assert.equal(movedFar(loaded, [77.225, 28.625, 77.235, 28.635]), true); // zoomed well in
  assert.equal(movedFar(null, loaded), false);
});

test("India, roughly", () => {
  assert.equal(inIndia({ lat: 28.6, lon: 77.2 }), true);
  assert.equal(inIndia({ lat: 8.5, lon: 76.9 }), true);
  assert.equal(inIndia({ lat: 51.5, lon: -0.1 }), false);
  assert.equal(inIndia(null), false);
});

test("WebGL check never throws", () => {
  const doc = (ctx) => ({ createElement: () => ({ getContext: ctx }) });
  assert.equal(canWebGL(doc((k) => (k === "webgl2" ? {} : null))), true);
  assert.equal(canWebGL(doc((k) => (k === "webgl" ? {} : null))), true);
  assert.equal(canWebGL(doc(() => null)), false);
  assert.equal(canWebGL(doc(() => { throw new Error("blocked"); })), false);
  assert.equal(canWebGL(undefined), false);
});

test("a box around a point, for the list when there is no map", () => {
  assert.deepEqual(boxAround({ lat: 28.6, lon: 77.2 }, 0.1), [77.1, 28.5, 77.3, 28.7]);
});
