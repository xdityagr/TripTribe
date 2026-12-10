import test from "node:test";
import assert from "node:assert/strict";
import { CORAL, ROUTE_INK, drawnOf, partOf, routeDraw, routeFlow, anchorOf, centreFor, ease, easePath, fitCamera, flyPath, fromGoogleZoom, fromUnit, liftFor, padOf, project, routeLook, routeWidths, toGoogleZoom, toUnit, unproject, visibleBounds } from "./camera.js";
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

test("the route is coral on the map's own edge colour, lifted by a soft shadow: ridden legs dashed, walked legs solid", () => {
  assert.deepEqual(routeWidths(8), { casing: 6, line: 3 });
  assert.deepEqual(routeWidths(13), { casing: 8, line: 4 });
  assert.deepEqual(routeWidths(20), { casing: 10, line: 5 });
  assert.equal(CORAL, "#ff6a3d");
  assert.deepEqual([ROUTE_INK.light.casing, ROUTE_INK.dark.casing], ["#ffffff", "#161513"]);
  for (const theme of ["light", "dark"]) {
    const look = routeLook(13, theme);
    for (const leg of ["ride", "walk"]) {
      const { shadow, casing, line } = look[leg];
      assert.equal(casing.strokeColor, ROUTE_INK[theme].casing);
      assert.equal(line.strokeColor, CORAL);
      assert.deepEqual([shadow.strokeWeight, casing.strokeWeight, line.strokeWeight], [8 + ROUTE_INK[theme].spread, 8, 4]);
      assert.ok(shadow.strokeOpacity > 0 && shadow.strokeOpacity <= 0.45, "a soft shadow, not an outline");
      assert.ok(shadow.zIndex < casing.zIndex && casing.zIndex < line.zIndex);
      for (const part of [shadow, casing, line]) {
        const colours = [part.strokeColor, ...part.icons.map((i) => i.icon.strokeColor)];
        for (const c of colours) assert.ok([CORAL, "#ffffff", "#161513", "#121317", "#000000"].includes(c), `${c}: the app's palette, no new hue`);
      }
    }
    // Ridden: the line itself is hidden under rounded coral dashes, 2 widths on and 1.4 off.
    const [dash] = look.ride.line.icons;
    assert.equal(look.ride.line.strokeOpacity, 0);
    assert.deepEqual([dash.icon.strokeColor, dash.icon.strokeOpacity, dash.icon.scale, dash.repeat], [CORAL, 1, 4, "14px"]);
    // Walked: a solid coral line.
    assert.equal(look.walk.line.strokeOpacity, 1);
  }
  assert.ok(routeLook(13, "dark").ride.shadow.strokeOpacity > routeLook(13, "light").ride.shadow.strokeOpacity, "deeper on the dark map");
});

test("the route flows the way you'll go: the dashes march, and soft lights run along walked legs", () => {
  const look = routeLook(13, "light");
  const still = routeFlow(look, 0), later = routeFlow(look, 1000);
  assert.equal(still.ride.icons[0].offset, "0.00px");
  assert.equal(later.ride.icons[0].offset, "4.00px"); // 18 px a second, wrapping at the 14 px repeat
  assert.deepEqual(later.ride.icons[0].icon, look.ride.line.icons[0].icon); // the same dash, only moved
  const [light] = later.walk.icons;
  assert.deepEqual([light.icon.fillColor, light.icon.strokeOpacity, light.repeat], ["#ffffff", 0, "28px"]);
  assert.equal(light.offset, "18.00px");
  assert.notEqual(still.walk.icons[0].offset, light.offset);
});

test("a route draws itself in, quickly then gently, over about a second", () => {
  assert.equal(routeDraw(0), 0);
  assert.ok(routeDraw(300) > 0.5, "most of it early");
  assert.ok(routeDraw(900) > 0.97 && routeDraw(900) < 1);
  assert.equal(routeDraw(1100), 1);
  assert.equal(routeDraw(50000), 1);
});

test("the drawing is shared out over the legs by length", () => {
  assert.deepEqual(drawnOf([100, 300], 0.5), [1, 1 / 3]);
  assert.deepEqual(drawnOf([100, 300], 0), [0, 0]);
});

test("part of a path, cut at a fraction of its length", () => {
  const path = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 3 }];
  assert.deepEqual(partOf(path, 1), path);
  assert.deepEqual(partOf(path, 0.5), [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 1.5 }]);
  assert.deepEqual(partOf(path, 0).length, 2); // a dot, never an empty line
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

