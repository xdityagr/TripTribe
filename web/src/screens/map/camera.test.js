import test from "node:test";
import assert from "node:assert/strict";
import { ROUTE_INK, cometAt, cometIcons, drawnOf, partOf, pathPixels, routeDraw, spotOn, anchorOf, centreFor, ease, easePath, fitCamera, flyPath, fromGoogleZoom, fromUnit, liftFor, padOf, project, routeFlow, routeLook, routeWidths, toGoogleZoom, toUnit, unproject, visibleBounds } from "./camera.js";
import { cameraPad, centreShift, fitPad } from "./sheet.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not within ${eps} of ${b}`);
const DELHI = { lat: 28.6139, lon: 77.209 };
const PHONE = { w: 390, h: 844 };

test("Google draws a 256 px world, so its zoom is one more for the same scale", () => {
  assert.equal(toGoogleZoom(13.5), 14.5);
  assert.equal(fromGoogleZoom(toGoogleZoom(3.5)), 3.5);
});

test("mercator there and back", () => {
  const back = fromUnit(toUnit(DELHI));
  near(back.lat, DELHI.lat, 1e-9);
  near(back.lon, DELHI.lon, 1e-9);
  near(toUnit({ lat: 0, lon: 0 }).x, 0.5);
  near(toUnit({ lat: 0, lon: 0 }).y, 0.5);
});

test("padding as MapLibre takes it: a number for every side, or some sides", () => {
  assert.deepEqual(padOf(20), { top: 20, bottom: 20, left: 20, right: 20 });
  assert.deepEqual(padOf({ top: 100, bottom: 300 }), { top: 100, bottom: 300, left: 0, right: 0 });
  assert.deepEqual(padOf(undefined), { top: 0, bottom: 0, left: 0, right: 0 });
});

test("the anchor is the middle of the padded part, moved by the offset", () => {
  // 130 px of chips on top, a 470 px card below: the open strip's middle is 170 px above the screen's.
  assert.deepEqual(anchorOf({ top: 130, bottom: 470, left: 28, right: 68 }), [-20, -170]);
  assert.deepEqual(anchorOf(0, [10, -20]), [10, -20]);
  assert.deepEqual(anchorOf(0, { x: 3, y: 4 }), [3, 4]);
});

test("a move with MapScreen's offset puts the pin in the middle of the strip above the sheet", () => {
  const pad = cameraPad({ screen: PHONE.h, top: 132, bottom: 470, right: 68 });
  const offset = centreShift(pad);
  const zoom = 16;
  const centre = centreFor(DELHI, zoom, offset);
  const at = project(DELHI, centre, zoom, PHONE);
  const strip = { top: pad.top, bottom: PHONE.h - pad.bottom };
  near(at.y, (strip.top + strip.bottom) / 2, 0.75);
  near(at.x, (pad.left + PHONE.w - pad.right) / 2, 0.75);
  near(at.x, PHONE.w / 2 + offset[0], 1e-6);
  near(at.y, PHONE.h / 2 + offset[1], 1e-6);
});

test("project and unproject agree, and the centre sits in the middle", () => {
  const z = 13.5;
  const mid = project(DELHI, DELHI, z, PHONE);
  near(mid.x, 195);
  near(mid.y, 422);
  const p = { lat: 28.62, lon: 77.22 };
  const px = project(p, DELHI, z, PHONE);
  const back = unproject(px, DELHI, z, PHONE);
  near(back.lat, p.lat, 1e-9);
  near(back.lon, p.lon, 1e-9);
  // One zoom level doubles distances on screen.
  const px2 = project(p, DELHI, z + 1, PHONE);
  near(px2.x - 195, 2 * (px.x - 195), 1e-6);
});

test("the visible box is what project puts on screen", () => {
  const [w, s, e, n] = visibleBounds(DELHI, 12, PHONE);
  near(project({ lat: n, lon: w }, DELHI, 12, PHONE).x, 0, 1e-6);
  near(project({ lat: n, lon: w }, DELHI, 12, PHONE).y, 0, 1e-6);
  near(project({ lat: s, lon: e }, DELHI, 12, PHONE).x, PHONE.w, 1e-6);
  near(project({ lat: s, lon: e }, DELHI, 12, PHONE).y, PHONE.h, 1e-6);
  assert.ok(w < DELHI.lon && e > DELHI.lon && s < DELHI.lat && n > DELHI.lat);
});

test("fitting bounds keeps them inside the padded part, centred there", () => {
  const bounds = [[77.19, 28.58], [77.26, 28.63]];
  const padding = { top: 172, bottom: 270, left: 28, right: 68 };
  const cam = fitCamera(bounds, PHONE, { padding, maxZoom: 18 });
  const sw = project({ lon: 77.19, lat: 28.58 }, cam.centre, cam.zoom, PHONE);
  const ne = project({ lon: 77.26, lat: 28.63 }, cam.centre, cam.zoom, PHONE);
  const room = { left: padding.left, right: PHONE.w - padding.right, top: padding.top, bottom: PHONE.h - padding.bottom };
  for (const p of [sw, ne]) {
    assert.ok(p.x >= room.left - 0.5 && p.x <= room.right + 0.5, `x ${p.x}`);
    assert.ok(p.y >= room.top - 0.5 && p.y <= room.bottom + 0.5, `y ${p.y}`);
  }
  // It fills one direction exactly (the tighter one).
  const fillsX = Math.abs(ne.x - sw.x - (room.right - room.left)) < 0.5;
  const fillsY = Math.abs(sw.y - ne.y - (room.bottom - room.top)) < 0.5;
  assert.ok(fillsX || fillsY);
  near((sw.x + ne.x) / 2, (room.left + room.right) / 2, 0.5);
  near((sw.y + ne.y) / 2, (room.top + room.bottom) / 2, 0.5);
});

test("fitting one point stops at maxZoom, and a huge box at minZoom", () => {
  const one = [[77.2, 28.6], [77.2, 28.6]];
  assert.equal(fitCamera(one, PHONE, { maxZoom: 15.5 }).zoom, 15.5);
  assert.equal(fitCamera([[60, 0], [106, 42]], PHONE, { minZoom: 3.5 }).zoom, 3.5);
});

test("MapLibre's easing runs 0 to 1 and eases in and out", () => {
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
  assert.ok(ease(0.25) < 0.5 && ease(0.75) > 0.5);
  assert.ok(ease(0.5) > 0.5); // cubic-bezier(0.25, 0.1, 0.25, 1) is ahead at the middle
});

test("an eased move changes centre and zoom together and ends exactly on the target", () => {
  const from = { centre: DELHI, zoom: 12 }, to = { centre: { lat: 28.7, lon: 77.1 }, zoom: 14 };
  const path = easePath(from, to);
  assert.deepEqual(path.at(1), to);
  near(path.at(0).centre.lat, DELHI.lat);
  near(path.at(0.5).zoom, 13);
  const mid = path.at(0.5).centre;
  assert.ok(mid.lat > DELHI.lat && mid.lat < 28.7 && mid.lon < DELHI.lon && mid.lon > 77.1);
});

test("a flight goes out and back in, ending exactly on the target, its duration from speed", () => {
  const from = { centre: DELHI, zoom: 12.5 }, to = { centre: { lat: 26.9239, lon: 75.8267 }, zoom: 12.5 };
  const fast = flyPath(from, to, PHONE, { speed: 1.6, curve: 1.3 });
  const slow = flyPath(from, to, PHONE, { speed: 0.8, curve: 1.3 });
  near(slow.duration, fast.duration * 2, 1e-6);
  assert.ok(fast.duration > 500 && fast.duration < 10000, String(fast.duration));
  assert.deepEqual(fast.at(1), to);
  near(fast.at(0).zoom, 12.5);
  assert.ok(fast.at(0.5).zoom < 11, `zooms out mid-flight: ${fast.at(0.5).zoom}`);
  // Only zooming: no sideways travel.
  const zoomOnly = flyPath(from, { centre: DELHI, zoom: 15 }, PHONE);
  assert.ok(zoomOnly.duration > 0);
  near(zoomOnly.at(0.5).centre.lat, DELHI.lat);
  assert.deepEqual(zoomOnly.at(1), { centre: DELHI, zoom: 15 });
  assert.equal(flyPath(from, from, PHONE).duration, 0);
});

test("the route glows: a soft halo, the line and a bright core, mint in the dark, teal on the light map", () => {
  assert.deepEqual(routeWidths(8), { casing: 6, line: 3 });
  assert.deepEqual(routeWidths(13), { casing: 8, line: 4 });
  assert.deepEqual(routeWidths(20), { casing: 10, line: 5 });
  for (const theme of ["light", "dark"]) {
    const look = routeLook(13, theme);
    const ink = ROUTE_INK[theme];
    assert.equal(look.ride.strokeColor, ink.line);
    assert.equal(look.ride.strokeWeight, 4);
    assert.equal(look.ride.strokeOpacity, 1);
    assert.deepEqual(look.ride.icons, []); // no dashes, ever
    assert.ok(look.glow.strokeWeight >= 3 * look.ride.strokeWeight, "the glow is a wide halo");
    assert.ok(look.glow.strokeOpacity > 0.1 && look.glow.strokeOpacity < 0.35, "and a soft one");
    assert.ok(look.core.strokeWeight < look.ride.strokeWeight && look.core.strokeColor === ink.core);
    assert.ok(look.glow.zIndex < look.ride.zIndex && look.ride.zIndex < look.core.zIndex && look.core.zIndex < look.comet.zIndex);
    assert.equal(look.comet.strokeOpacity, 0); // it only carries the light
  }
  assert.equal(ROUTE_INK.dark.line, "#5ee6b0");
  const g = (hex) => parseInt(hex.slice(3, 5), 16), r = (hex) => parseInt(hex.slice(1, 3), 16);
  assert.ok(g(ROUTE_INK.light.line) - r(ROUTE_INK.light.line) > 100, "teal, never coral");
});

test("walked legs are fine dots of the same ink, close together", () => {
  const look = routeLook(14, "dark");
  assert.equal(look.walk.strokeOpacity, 0);
  const [dot] = look.walk.icons;
  assert.equal(dot.icon.fillColor, ROUTE_INK.dark.line);
  assert.ok(dot.icon.scale * 2 <= look.ride.strokeWeight + 0.5, "a dot no wider than the line");
  assert.ok(parseFloat(dot.repeat) <= 3 * look.ride.strokeWeight, "close together, not dashes");
});

test("the walk dots drift along the way you'll go, about 18 px a second, and wrap", () => {
  const look = routeLook(14, "light");
  const off = (icon) => parseFloat(icon.offset);
  const rep = parseFloat(look.walk.icons[0].repeat);
  const second = routeFlow(look, 1000).walk.icons[0];
  assert.ok(Math.abs(off(second) - (18 % rep)) < 0.01, second.offset);
  assert.ok(off(routeFlow(look, 60000).walk.icons[0]) < rep);
  assert.equal(second.icon.fillColor, look.walk.icons[0].icon.fillColor);
});

test("a route draws itself in, quickly then gently, over about a second", () => {
  assert.equal(routeDraw(0), 0);
  assert.ok(routeDraw(300) > 0.5, "most of it early");
  assert.ok(routeDraw(900) > 0.97 && routeDraw(900) < 1);
  assert.equal(routeDraw(1100), 1);
  assert.equal(routeDraw(50000), 1);
});

test("then a light glides along it from the first stop to the last, and rests between runs", () => {
  assert.equal(cometAt(500), null); // still drawing
  const runs = [1100, 1100 + 1900, 1100 + 3700].map(cometAt);
  assert.ok(runs[0] < 0.01 && runs[1] > 0.4 && runs[1] < 0.6 && runs[2] > 0.99, String(runs));
  assert.equal(cometAt(1100 + 4500), null); // resting
  assert.ok(cometAt(1100 + 5200 + 10) < 0.01); // and again
});

test("the light and the drawing are shared out over the legs by length", () => {
  assert.deepEqual(spotOn([100, 300], 0.125), { leg: 0, at: 0.5 });
  assert.deepEqual(spotOn([100, 300], 0.625), { leg: 1, at: 0.5 });
  assert.deepEqual(spotOn([100, 300], 1), { leg: 1, at: 1 });
  assert.deepEqual(drawnOf([100, 300], 0.5), [1, 1 / 3]);
  assert.deepEqual(drawnOf([100, 300], 0), [0, 0]);
});

test("part of a path, cut at a fraction of its length", () => {
  const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 3 }];
  assert.deepEqual(partOf(path, 1), path);
  assert.deepEqual(partOf(path, 0.5), [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 1.5 }]);
  assert.deepEqual(partOf(path, 0).length, 2); // a dot, never an empty line
});

test("the light is a white bead in a soft glow, with a short fading tail behind it", () => {
  const look = routeLook(14, "dark");
  const w = look.ride.strokeWeight;
  const icons = cometIcons(look, 0.5, 400); // halfway along a leg 400 px long
  const [glow, ...rest] = icons;
  const head = rest.at(-1);
  const tail = rest.slice(0, -1);
  assert.deepEqual([glow.offset, head.offset], ["50%", "50%"]);
  assert.ok(glow.icon.scale >= 2 * w && glow.icon.fillOpacity >= 0.3, "a halo wider than the line, easy to see");
  assert.equal(head.icon.fillColor, "#ffffff");
  assert.ok(head.icon.scale >= 0.8 * w, "a bead as wide as the line, not a speck on it");
  assert.equal(tail.length, 4);
  const at = tail.map((t) => parseFloat(t.offset));
  assert.ok(at.every((x, i) => x < (i ? at[i - 1] : 50)), "behind the head, one after another");
  near(50 - at[3], (4 * 5 * 100) / 400, 0.01); // dots 5 px apart
  assert.ok(tail.every((t, i) => !i || (t.icon.scale < tail[i - 1].icon.scale && t.icon.fillOpacity < tail[i - 1].icon.fillOpacity)), "fading");
  // at the very start of a leg the tail has nowhere to be
  assert.equal(cometIcons(look, 0, 400).length, 2);
});

test("how many pixels long a path is at a zoom", () => {
  const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }];
  near(pathPixels(path, 0), 512 / 360, 1e-9);
  near(pathPixels(path, 3), (512 / 360) * 8, 1e-9);
  // at 60 degrees north a degree of longitude is half as long, but Mercator draws it as wide
  near(pathPixels([{ lat: 60, lng: 0 }, { lat: 60, lng: 1 }], 0), 512 / 360, 1e-6);
});

test("Google's logo rises above the sheet, but never under the search bar and chips", () => {
  assert.equal(liftFor({ top: 130, bottom: 270 }, 844), 270);
  assert.equal(liftFor({ top: 130, bottom: 0 }, 844), 0);
  // A sheet pulled up to the chips: the logo stops just under them.
  assert.equal(liftFor({ top: 130, bottom: 704 }, 844), 844 - 130 - 32);
  assert.equal(liftFor({}, 844), 0);
});

test("a fit leaves room for a whole photo pin and its name at every edge, and never closes the view", () => {
  assert.deepEqual(fitPad({ top: 132, bottom: 300, left: 28, right: 68 }, 844), { top: 162, bottom: 346, left: 54, right: 94 });
  assert.deepEqual(fitPad({ top: 132, bottom: 640, left: 28, right: 68 }, 844), { top: 162, bottom: 602, left: 54, right: 94 });
});

