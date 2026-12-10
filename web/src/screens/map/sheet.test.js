import test from "node:test";
import assert from "node:assert/strict";
import { cameraPad, centreShift, distinct, nextDetent, restHeight, sheetDetents, snapDetent } from "./sheet.js";

// A 390 x 844 phone: the chips end at 116, the navbar keeps 108 px clear under the list.
const phone = { screen: 844, top: 124 };

test("the list's detents: peek shows the header and rail above the navbar, half is half the screen, full stops under the chips", () => {
  const d = sheetDetents({ ...phone, grab: 80, rest: 84, clear: 108 });
  assert.deepEqual(d, { peek: 272, half: 422, full: 720 });
});

test("half never sits closer than 120 px above peek, nor above full", () => {
  assert.equal(sheetDetents({ screen: 600, top: 124, grab: 80, rest: 84, clear: 108 }).half, 392);
  const tiny = sheetDetents({ screen: 420, top: 124, grab: 80, rest: 84, clear: 108 });
  assert.equal(tiny.full, 296);
  assert.equal(tiny.half, 296);
  assert.ok(tiny.peek <= tiny.half);
});

test("a card stops growing at its content: a short card's half and full are its own height", () => {
  const short = sheetDetents({ ...phone, grab: 96, clear: 20, half: 0.56, content: 360 });
  assert.deepEqual(short, { peek: 116, half: 360, full: 360 });
  const long = sheetDetents({ ...phone, grab: 96, clear: 20, half: 0.56, content: 1400 });
  assert.deepEqual(long, { peek: 116, half: 473, full: 720 });
  const mid = sheetDetents({ ...phone, grab: 96, clear: 20, half: 0.56, content: 600 });
  assert.deepEqual(mid, { peek: 116, half: 473, full: 600 });
  // content shorter than the peek: the card is its peek
  assert.deepEqual(sheetDetents({ ...phone, grab: 96, clear: 20, content: 80 }), { peek: 116, half: 116, full: 116 });
});

test("distinct leaves out a detent the same height as the one below", () => {
  assert.deepEqual(distinct({ peek: 100, half: 400, full: 700 }), ["peek", "half", "full"]);
  assert.deepEqual(distinct({ peek: 100, half: 360, full: 360 }), ["peek", "half"]);
  assert.deepEqual(distinct({ peek: 116, half: 116, full: 116 }), ["peek"]);
});

const d = { peek: 270, half: 422, full: 720 };

test("let go without a flick, the sheet rests at the nearest detent", () => {
  assert.equal(snapDetent(300, 0, d), "peek");
  assert.equal(snapDetent(380, 0, d), "half");
  assert.equal(snapDetent(600, 0, d), "full");
});

test("a flick carries on in its direction", () => {
  assert.equal(snapDetent(330, -900, d), "half"); // up from near peek
  assert.equal(snapDetent(440, -1400, d), "full");
  assert.equal(snapDetent(650, 1200, d), "half");
  assert.equal(snapDetent(420, 900, d), "peek");
});

test("only a closable sheet closes: flung down, or let go well below its peek", () => {
  assert.equal(snapDetent(260, 1600, d), "peek");
  assert.equal(snapDetent(260, 1600, d, { closable: true }), "close");
  assert.equal(snapDetent(150, 0, d, { closable: true }), "close");
  assert.equal(snapDetent(230, 300, d, { closable: true }), "close");
  assert.equal(snapDetent(262, 0, d, { closable: true }), "peek");
  assert.equal(snapDetent(250, 100, d, { closable: true }), "peek");
});

test("a short card never rests at a full it doesn't have", () => {
  const short = { peek: 116, half: 360, full: 360 };
  assert.equal(snapDetent(380, -2000, short), "half");
  assert.equal(nextDetent("half", short), "peek");
});

test("tapping the handle steps up a detent, and from the top back to peek", () => {
  assert.equal(nextDetent("peek", d), "half");
  assert.equal(nextDetent("half", d), "full");
  assert.equal(nextDetent("full", d), "peek");
  assert.equal(nextDetent("full", { peek: 116, half: 360, full: 360 }), "peek");
});

test("restHeight reads the detent, falling back to peek", () => {
  assert.equal(restHeight("half", d), 422);
  assert.equal(restHeight("nope", d), 270);
});

test("the camera aims at the open map: under the chips, above the sheet", () => {
  const pad = cameraPad({ screen: 844, top: 140, bottom: 422 });
  assert.deepEqual(pad, { top: 140, bottom: 422, left: 28, right: 28 });
  assert.deepEqual(centreShift(pad), [0, -141]);
  // a sheet over most of the map counts only up to 80 px short of the top padding
  assert.equal(cameraPad({ screen: 844, top: 140, bottom: 720 }).bottom, 624);
  // a wide screen's side panel pushes the point right
  assert.deepEqual(centreShift(cameraPad({ screen: 900, top: 90, bottom: 24, left: 452 })), [212, 33]);
});
