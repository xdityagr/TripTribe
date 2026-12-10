// The Google map dressed as MapLibre (gmaps.js), driven against a small stand-in for google.maps.
import test from "node:test";
import assert from "node:assert/strict";
import { CORAL, ROUTE_INK, fromGoogleZoom, liftFor, project } from "./camera.js";
import { MAX_BOUNDS } from "./geom.js";
import { ROUTE, googleEngine, toBounds, toPoint } from "./gmaps.js";
import { googleStyle } from "./style.js";
import { cameraPad, centreShift } from "./sheet.js";

const SIZE = { w: 390, h: 844 };
const near = (a, b, eps = 0.75) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);

// ---- a little DOM ----
function element(extra = {}) {
  const el = {
    style: {}, children: [], parent: null, listeners: {},
    classList: { names: new Set(), add(n) { this.names.add(n); }, contains(n) { return this.names.has(n); } },
    appendChild(c) { c.parent?.children.splice(c.parent.children.indexOf(c), 1); this.children.push(c); c.parent = this; return c; },
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; },
    replaceChildren() { this.children = []; },
    addEventListener(t, fn) { (this.listeners[t] ||= new Set()).add(fn); },
    removeEventListener(t, fn) { this.listeners[t]?.delete(fn); },
    querySelector: () => null,
    get firstElementChild() { return this.children[0] || null; },
    ...extra,
  };
  return el;
}
globalThis.document = { createElement: () => element() };

// ---- a little google.maps ----
class LatLng {
  constructor(lat, lng) { this._lat = lat; this._lng = lng; }
  lat() { return this._lat; }
  lng() { return this._lng; }
}
const maps = [];
class FakeMap {
  constructor(el, opts) {
    this.el = el;
    this.opts = opts;
    this.center = opts.center;
    this.zoom = opts.zoom;
    this.listeners = {};
    this.moves = 0;
    maps.push(this);
  }
  addListener(type, fn) {
    (this.listeners[type] ||= new Set()).add(fn);
    return { remove: () => this.listeners[type].delete(fn) };
  }
  trigger(type, e) {
    for (const fn of this.listeners[type] || []) fn(e);
  }
  getCenter() { return new LatLng(this.center.lat, this.center.lng); }
  getZoom() { return this.zoom; }
  moveCamera({ center, zoom, tilt }) {
    this.moves++;
    if (tilt != null) this.tilt = tilt;
    if (center) this.center = center;
    if (zoom != null) {
      const changed = zoom !== this.zoom;
      this.zoom = zoom;
      if (changed) this.trigger("zoom_changed");
    }
    this.trigger("bounds_changed");
  }
  setOptions(o) { Object.assign(this.opts, o); }
}
const where = (m) => ({ lat: m.center.lat, lon: m.center.lng });
class OverlayView {
  setMap(m) {
    if (m) {
      this.map = m;
      this.onAdd();
    } else {
      this.onRemove();
      this.map = null;
    }
  }
  getPanes() { return (this.panes ||= { overlayMouseTarget: element() }); }
  getProjection() {
    const m = this.map;
    // Container pixels for div pixels: Google's div origin is somewhere else, but only differences matter here.
    return m && { fromLatLngToDivPixel: (ll) => project({ lat: ll.lat(), lon: ll.lng() }, where(m), fromGoogleZoom(m.zoom), SIZE) };
  }
}
const lines = [];
class Polyline {
  constructor(o) { this.opts = { ...o }; this.map = o.map; lines.push(this); }
  setPath(p) { this.opts.path = p; }
  setMap(m) { this.map = m; }
  setOptions(o) { Object.assign(this.opts, o); }
}
const g = { Map: FakeMap, OverlayView, Polyline, LatLng, event: { clearInstanceListeners: (m) => (m.listeners = {}) } };
const { createGoogleMap, Marker } = googleEngine(g);

function open(extra = {}) {
  const container = element({ clientWidth: SIZE.w, clientHeight: SIZE.h });
  const map = createGoogleMap(container, {
    center: [77.209, 28.6139], zoom: 12, minZoom: 3.5, maxZoom: 18.5, maxBounds: MAX_BOUNDS, theme: "light", ...extra,
  });
  return { map, gm: maps[maps.length - 1], container };
}
const heard = (map, ...types) => {
  const log = [];
  for (const t of types) map.on(t, (e) => log.push(e.originalEvent ? t + "*" : t));
  return log;
};

test("with a Map ID Google draws its modern vector map: its colour scheme, no JSON styles, no turning or tilting", () => {
  const { map, gm } = open({ theme: "dark", mapId: "4f1c2b9e8d7a6c5b" });
  assert.equal(gm.opts.mapId, "4f1c2b9e8d7a6c5b");
  assert.equal(gm.opts.colorScheme, "DARK");
  assert.equal(gm.opts.renderingType, "VECTOR");
  assert.equal(gm.opts.styles, undefined);
  assert.equal(gm.opts.headingInteractionEnabled, false);
  assert.equal(gm.opts.tiltInteractionEnabled, false);
  assert.equal(map.fixedTheme, true);
  assert.equal(open({ theme: "light", mapId: "4f1c2b9e8d7a6c5b" }).gm.opts.colorScheme, "LIGHT");
  assert.equal(open().map.fixedTheme, false);
});

test("Google's map opens with our options, a zoom higher for the same scale", () => {
  const { map, gm } = open({ theme: "dark" });
  const o = gm.opts;
  assert.deepEqual(o.center, { lat: 28.6139, lng: 77.209 });
  assert.equal(o.zoom, 13);
  assert.equal(map.getZoom(), 12);
  assert.deepEqual([o.minZoom, o.maxZoom], [4.5, 19.5]);
  assert.deepEqual(o.restriction, { latLngBounds: { west: 60, south: 0, east: 106, north: 42 }, strictBounds: true });
  assert.deepEqual(o.styles, googleStyle("dark"));
  assert.equal(o.mapId, undefined);
  assert.deepEqual([o.disableDefaultUI, o.gestureHandling, o.clickableIcons, o.keyboardShortcuts], [true, "greedy", false, false]);
  assert.equal(o.isFractionalZoomEnabled, true);
  assert.equal(map.engine, "google");
  assert.equal(map.getBearing(), 0);
  assert.equal(map.getPitch(), 0);
});

test("load on the first idle; one moveend per move, whoever ends it", () => {
  const { map, gm } = open();
  const log = heard(map, "load", "movestart", "moveend", "dragstart", "zoomstart");
  assert.equal(map.loaded(), false);
  gm.trigger("idle");
  assert.deepEqual(log, ["load"]);
  assert.equal(map.loaded(), true);
  map.jumpTo({ center: [77.22, 28.62], zoom: 13 });
  gm.trigger("idle"); // Google settles after our move: nothing new
  assert.deepEqual(log, ["load", "movestart", "moveend"]);
  assert.equal(map.isMoving(), false);
  // A person drags: marked as theirs, and Google's idle ends it.
  gm.trigger("dragstart");
  gm.moveCamera({ center: { lat: 28.63, lng: 77.23 } });
  assert.equal(map.isMoving(), true);
  gm.trigger("idle");
  assert.deepEqual(log.slice(3), ["movestart*", "dragstart*", "moveend"]);
});

test("a move to a point with MapScreen's offset lands it mid-strip above the sheet", () => {
  const { map } = open();
  const pad = cameraPad({ screen: SIZE.h, top: 132, bottom: 470, right: 68 });
  const spot = { lat: 28.5933, lon: 77.2507 };
  map.easeTo({ center: [spot.lon, spot.lat], zoom: 16, offset: centreShift(pad), duration: 0 });
  const at = map.project([spot.lon, spot.lat]);
  near(at.y, (pad.top + SIZE.h - pad.bottom) / 2);
  near(at.x, (pad.left + SIZE.w - pad.right) / 2);
  assert.equal(map.getZoom(), 16);
  // The offset was for that move alone: the next plain move centres the point.
  map.easeTo({ center: [spot.lon, spot.lat], duration: 0 });
  near(map.project([spot.lon, spot.lat]).y, SIZE.h / 2);
});

test("padding given to a move stays, as MapLibre keeps it", () => {
  const { map } = open();
  const spot = [77.25, 28.6];
  map.easeTo({ center: spot, padding: { top: 100, bottom: 400 }, duration: 0 });
  near(map.project(spot).y, (100 + SIZE.h - 400) / 2);
  assert.deepEqual(map.getPadding(), { top: 100, bottom: 400, left: 0, right: 0 });
  near(map.getCenter().lng, 77.25, 1e-6); // the middle of the padded part
  map.flyTo({ center: [77.3, 28.65], duration: 0 });
  near(map.project([77.3, 28.65]).y, (100 + SIZE.h - 400) / 2);
  map.setPadding(0);
  map.jumpTo({ center: [77.3, 28.65] });
  near(map.project([77.3, 28.65]).y, SIZE.h / 2);
});

test("fitBounds fits inside its padding, stops at maxZoom", () => {
  const { map } = open();
  const padding = cameraPad({ screen: SIZE.h, top: 172, bottom: 270, right: 68 });
  const pts = [[77.19, 28.58], [77.26, 28.63]];
  map.fitBounds(pts, { padding, maxZoom: 15.5, duration: 0 });
  for (const p of pts) {
    const at = map.project(p);
    assert.ok(at.x >= padding.left - 1 && at.x <= SIZE.w - padding.right + 1, `x ${at.x}`);
    assert.ok(at.y >= padding.top - 1 && at.y <= SIZE.h - padding.bottom + 1, `y ${at.y}`);
  }
  map.fitBounds([[77.2, 28.6], [77.2001, 28.6001]], { padding, maxZoom: 15.5, duration: 0 });
  assert.equal(map.getZoom(), 15.5);
  assert.deepEqual(toBounds([1, 2, 3, 4]), [[1, 2], [3, 4]]);
  assert.deepEqual(toPoint({ lng: 1, lat: 2 }), { lat: 2, lon: 1 });
});

test("an eased move runs frame by frame to its end; a person's gesture stops it", () => {
  const { map, gm, container } = open();
  gm.trigger("idle");
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = () => {};
  const t0 = performance.now();
  const log = heard(map, "movestart", "moveend");
  map.easeTo({ center: [77.3, 28.7], zoom: 14, duration: 500 });
  assert.equal(map.isMoving(), true);
  frames.shift()(t0 + 250);
  assert.ok(map.getZoom() > 12 && map.getZoom() < 14);
  frames.shift()(t0 + 600);
  assert.equal(frames.length, 0);
  assert.equal(map.getZoom(), 14);
  near(gm.center.lat, 28.7, 1e-9);
  assert.deepEqual(log, ["movestart", "moveend"]);
  // Zooming in, then a wheel: the move stops where it is.
  map.zoomIn();
  frames.shift()(performance.now() + 100);
  const z = map.getZoom();
  for (const fn of container.listeners.wheel) fn({ type: "wheel" });
  assert.equal(frames.length, 1);
  frames.shift()(performance.now() + 1000);
  assert.equal(map.getZoom(), z);
  delete globalThis.requestAnimationFrame;
});

test("pins sit on their place with MapLibre's anchors, and follow it", () => {
  const { map, gm } = open();
  const el = element();
  const m = new Marker({ element: el }).setLngLat([77.22, 28.62]).addTo(map);
  assert.ok(el.classList.contains("tt-gm-pin"));
  assert.equal(el.style.position, "absolute");
  const at = project({ lat: 28.62, lon: 77.22 }, where(gm), 12, SIZE);
  assert.equal(el.style.transform, `translate(${Math.round(at.x)}px,${Math.round(at.y)}px) translate(-50%,-50%)`);
  assert.deepEqual(map.project([77.22, 28.62]), at);
  m.setLngLat([77.23, 28.62]);
  assert.match(el.style.transform, new RegExp(`^translate\\(${Math.round(project({ lat: 28.62, lon: 77.23 }, where(gm), 12, SIZE).x)}px`));
  const tip = element();
  new Marker({ element: tip, anchor: "bottom" }).setLngLat([77.22, 28.62]).addTo(map);
  assert.match(tip.style.transform, /translate\(-50%,-100%\)$/);
  // Redrawn when Google redraws (a zoom).
  gm.zoom = 14;
  map._pins.draw();
  const z14 = project({ lat: 28.62, lon: 77.23 }, where(gm), 13, SIZE);
  assert.equal(el.style.transform, `translate(${Math.round(z14.x)}px,${Math.round(z14.y)}px) translate(-50%,-50%)`);
  m.remove();
  assert.equal(el.parent, null);
  assert.equal(map._pins.items.size, 1);
});

test("the trip route: coral on the map's edge colour over a soft shadow, ridden legs dashed, walked legs solid", () => {
  const { map, gm } = open();
  lines.length = 0;
  const leg = (walk, a, b) => ({ type: "Feature", properties: { walk }, geometry: { type: "LineString", coordinates: [a, b] } });
  map.getSource(ROUTE).setData({ type: "FeatureCollection", features: [leg(true, [77.2, 28.6], [77.21, 28.6]), leg(false, [77.21, 28.6], [77.25, 28.62])] });
  assert.deepEqual(lines.map((l) => `${l.ttLeg}.${l.ttRole}`), ["walk.shadow", "walk.casing", "walk.line", "ride.shadow", "ride.casing", "ride.line"]);
  const [, , walk, shadow, casing, ride] = lines;
  assert.ok(lines.every((l) => l.opts.clickable === false));
  // no frames to draw on here: the route is there whole at once, and still
  assert.deepEqual(walk.opts.path, [{ lat: 28.6, lng: 77.2 }, { lat: 28.6, lng: 77.21 }]);
  assert.deepEqual([walk.opts.strokeColor, walk.opts.strokeOpacity], [CORAL, 1]);
  assert.deepEqual([ride.opts.strokeOpacity, ride.opts.icons[0].icon.strokeColor, ride.opts.icons[0].offset], [0, CORAL, "0.00px"]);
  assert.equal(casing.opts.strokeColor, ROUTE_INK.light.casing);
  assert.equal(ride.opts.strokeWeight, 3.5); // zoom 12: a 3.67 px line, to the half pixel
  map.jumpTo({ zoom: 16 });
  assert.deepEqual([ride.opts.strokeWeight, casing.opts.strokeWeight], [5, 10]);
  assert.ok(shadow.opts.strokeWeight > casing.opts.strokeWeight);
  assert.equal(ride.opts.icons[0].repeat, "17px"); // the dashes grow with the line
  map.setTheme("dark");
  assert.deepEqual(gm.opts.styles, googleStyle("dark"));
  assert.equal(casing.opts.strokeColor, ROUTE_INK.dark.casing);
  assert.equal(ride.opts.icons[0].icon.strokeColor, CORAL);
  map.getSource(ROUTE).setData({ type: "FeatureCollection", features: [] });
  assert.ok(lines.every((l) => l.map === null));
  assert.equal(map.getSource("other"), undefined);
});

test("Google's logo and credits rise above the sheet, unaltered, and never under the chips", () => {
  const logo = element({ style: { position: "absolute", left: "0px", bottom: "0px", top: "" } });
  const credits = element({ style: { position: "absolute", right: "0px", bottom: "0px", top: "" } });
  const pane = element({ style: { position: "absolute", left: "0px", top: "0px", bottom: "" } });
  const gmStyle = element();
  for (const c of [element(), element(), element()]) gmStyle.appendChild(c);
  gmStyle.children[0].appendChild(pane);
  gmStyle.children[1].appendChild(logo);
  gmStyle.children[2].appendChild(credits);
  const container = element({ clientWidth: SIZE.w, clientHeight: SIZE.h, querySelector: (s) => (s === ".gm-style" ? gmStyle : null) });
  const map = createGoogleMap(container, { center: [77.2, 28.6], zoom: 12, minZoom: 3.5, maxZoom: 18.5, maxBounds: MAX_BOUNDS });
  map.setInsets({ top: 130, bottom: 270 });
  assert.equal(logo.style.transform, "translateY(-270px)");
  assert.equal(credits.style.transform, "translateY(-270px)");
  assert.equal(pane.style.transform, undefined);
  map.setInsets({ bottom: 760 });
  assert.equal(logo.style.transform, `translateY(-${liftFor({ top: 130, bottom: 760 }, SIZE.h)}px)`);
  map.setInsets({ bottom: 0 });
  assert.equal(logo.style.transform, "");
  assert.deepEqual(Object.keys(logo.style).sort(), ["bottom", "left", "position", "top", "transform"]);
});

test("a tap on the map says where, with the browser's event; removing lets everything go", () => {
  const { map, gm, container } = open();
  const taps = [];
  map.on("click", (e) => taps.push(e));
  const domEvent = { target: element() };
  gm.trigger("click", { latLng: new LatLng(28.6139, 77.209), domEvent });
  assert.equal(taps[0].originalEvent, domEvent);
  near(taps[0].lngLat.lat, 28.6139, 1e-9);
  near(taps[0].point.x, SIZE.w / 2);
  // Google's event for a tap on a pin can come without a target: what the press landed on stands in.
  const pin = element();
  for (const fn of container.listeners.pointerdown) fn({ type: "pointerdown", target: pin });
  gm.trigger("click", { latLng: new LatLng(28.6, 77.2), domEvent: { type: "click", target: null } });
  assert.equal(taps[1].originalEvent.target, pin);
  taps.length = 1;
  lines.length = 0;
  map.setRoute({ features: [{ properties: { walk: true }, geometry: { coordinates: [[77.2, 28.6], [77.3, 28.7]] } }] });
  map.remove();
  assert.ok(lines.every((l) => l.map === null));
  assert.equal(Object.keys(gm.listeners).length, 0);
  assert.equal(container.listeners.wheel.size, 0);
  gm.trigger("click", { latLng: new LatLng(1, 2), domEvent });
  assert.equal(taps.length, 1);
});

const ROUTE_DATA = { type: "FeatureCollection", features: [
  { type: "Feature", properties: { walk: false }, geometry: { type: "LineString", coordinates: [[77.2, 28.6], [77.21, 28.61]] } },
  { type: "Feature", properties: { walk: true }, geometry: { type: "LineString", coordinates: [[77.21, 28.61], [77.22, 28.6]] } },
] };

test("a new route draws itself in once the map rests, then flows the way you'll go, pausing while the map moves", () => {
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => (frames.push(fn), frames.length);
  globalThis.cancelAnimationFrame = () => {};
  const frame = (t) => frames.at(-1)(t);
  try {
    const { map, gm } = open();
    gm.trigger("idle"); // the map has settled
    lines.length = 0;
    const t0 = performance.now();
    map.setRoute(ROUTE_DATA);
    assert.equal(map.flowing(), true);
    const ride = lines.find((l) => l.ttLeg === "ride" && l.ttRole === "line");
    const walk = lines.find((l) => l.ttLeg === "walk" && l.ttRole === "line");
    const full = [{ lat: 28.6, lng: 77.2 }, { lat: 28.61, lng: 77.21 }];
    assert.deepEqual(ride.opts.path, [full[0], full[0]]); // the drawing starts at the first stop
    assert.equal(ride.opts.visible, false);
    frame(t0 + 150);
    assert.equal(ride.opts.visible, false, "a beat's wait first, in case the map is about to fly");
    frame(t0 + 250);
    assert.ok(ride.opts.path.length === 2 && ride.opts.path[1].lat > 28.6 && ride.opts.path[1].lat < 28.61, "partly drawn");
    assert.equal(walk.opts.visible, false); // not reached yet
    frame(t0 + 1200);
    assert.deepEqual(ride.opts.path, full);
    assert.equal(walk.opts.visible, true);
    assert.equal(map.flowing(), true, "drawn, and still flowing");
    const at = () => parseFloat(ride.opts.icons[0].offset);
    const drawnAt = at();
    frame(t0 + 1700);
    assert.notEqual(at(), drawnAt, "the dashes march");
    assert.notEqual(walk.opts.icons[0].offset, undefined, "lights run along the walked leg");
    // The map moves: nothing on the route changes until it rests, then it carries on from where it was.
    const before = at();
    gm.trigger("bounds_changed");
    frame(t0 + 2700);
    assert.equal(at(), before, "paused while the map moves");
    gm.trigger("idle");
    frame(t0 + 2800);
    near(at(), (before + 1.8) % parseFloat(ride.opts.icons[0].repeat), 0.011); // 100 ms on, not 1100
    // A finger on the map holds it still too, even when Google calls the map idle mid-drag.
    const held = at();
    gm.trigger("dragstart");
    gm.trigger("idle");
    frame(t0 + 3300);
    assert.equal(at(), held, "paused while dragged");
    gm.trigger("dragend");
    gm.trigger("idle");
    frame(t0 + 3400);
    assert.notEqual(at(), held, "and flowing again once let go");
    map.setRoute(ROUTE_DATA); // the same route again: no redrawing
    assert.deepEqual(ride.opts.path, full);
    map.setRoute({ type: "FeatureCollection", features: [] });
    assert.equal(map.flowing(), false, "no route, no clock");
    // A route that arrives while the map is still flying waits for it to rest before drawing.
    gm.trigger("bounds_changed");
    lines.length = 0;
    const t1 = performance.now();
    map.setRoute(ROUTE_DATA);
    const waiting = lines.find((l) => l.ttLeg === "ride" && l.ttRole === "line");
    gm.trigger("idle");
    frame(t1 + 50);
    assert.equal(waiting.opts.visible, false, "a beat's wait, in case the map is about to fly to it");
    gm.trigger("bounds_changed"); // ...and it does
    frame(t1 + 600);
    assert.equal(waiting.opts.visible, false, "not drawn mid-flight");
    gm.trigger("idle");
    frame(t1 + 700);
    assert.equal(waiting.opts.visible, true);
    // Reduced motion: the whole route at once, and still.
    globalThis.matchMedia = (q) => ({ matches: q.includes("reduce") });
    lines.length = 0;
    const still = open().map;
    still.setRoute(ROUTE_DATA);
    assert.equal(still.flowing(), false);
    const stillRide = lines.find((l) => l.ttLeg === "ride" && l.ttRole === "line");
    assert.deepEqual(stillRide.opts.path, full);
    assert.equal(stillRide.opts.icons[0].offset, "0.00px");
  } finally {
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
    delete globalThis.matchMedia;
  }
});

test("on Google's vector map a move can tilt (pitch) and level again; the flat map stays flat", () => {
  const { map, gm } = open({ mapId: "4f1c2b9e8d7a6c5b" });
  gm.getRenderingType = () => "VECTOR";
  assert.equal(map.canTilt(), true);
  map.easeTo({ center: [77.21, 28.61], pitch: 35, duration: 0 });
  assert.equal(gm.tilt, 35);
  assert.equal(map.getPitch(), 35);
  map.easeTo({ pitch: 0, duration: 0 });
  assert.equal(map.getPitch(), 0);
  const flat = open();
  flat.gm.getRenderingType = () => "RASTER";
  assert.equal(flat.map.canTilt(), false);
  flat.map.easeTo({ pitch: 35, duration: 0 });
  assert.equal(flat.map.getPitch(), 0);
  assert.equal(flat.gm.tilt, undefined);
});
