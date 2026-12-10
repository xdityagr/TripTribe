import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// index.html's pre-paint phone fit: on a phone the app is laid out about 18% wider than the screen
// and shown to fit (the owner's "zoomed out" look, so the map and content get the room), never
// wider than the app's 480px column. Tablets and desktop keep the plain viewport.
const html = readFileSync(new URL("../../public/index.html", import.meta.url), "utf8");
const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("ttViewport"));
const PLAIN = "width=device-width,initial-scale=1,viewport-fit=cover";

function run({ width, ios = false, touch = true }) {
  const meta = { content: PLAIN, setAttribute(k, v) { this[k] = v; } };
  const listeners = {};
  const win = {
    navigator: { userAgent: ios ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" : "Mozilla/5.0 (Linux; Android 14)", maxTouchPoints: touch ? 5 : 0 },
    matchMedia: (q) => ({ matches: q.includes("coarse") ? touch : false }),
    addEventListener: (type, fn) => (listeners[type] = fn),
    requestAnimationFrame: (fn) => fn(),
  };
  const document = { documentElement: { clientWidth: width }, querySelector: (s) => (s.includes("viewport") ? meta : null) };
  vm.runInNewContext(script, { window: win, document, navigator: win.navigator, matchMedia: win.matchMedia,
    requestAnimationFrame: win.requestAnimationFrame, Math });
  return { meta, listeners, document };
}

test("index.html has the phone fit script, after the viewport tag", () => {
  assert.ok(script, "an inline script with ttViewport");
  assert.ok(html.indexOf('name="viewport"') < html.indexOf("ttViewport"));
});

test("a phone is laid out about 18% wider and shown to fit, never past the 480px column", () => {
  assert.equal(run({ width: 404 }).meta.content, "width=475,initial-scale=0.851,viewport-fit=cover");
  assert.equal(run({ width: 360 }).meta.content, "width=424,initial-scale=0.849,viewport-fit=cover");
  assert.equal(run({ width: 430 }).meta.content, "width=480,initial-scale=0.896,viewport-fit=cover");
});

test("on an iPhone the scale is also the most it zooms by itself, so tapping a search box doesn't zoom the page", () => {
  assert.equal(run({ width: 393, ios: true }).meta.content,
    "width=462,initial-scale=0.851,maximum-scale=0.851,viewport-fit=cover");
});

test("tablets, landscape phones and desktop keep the plain viewport", () => {
  assert.equal(run({ width: 768 }).meta.content, PLAIN);
  assert.equal(run({ width: 852 }).meta.content, PLAIN);
  assert.equal(run({ width: 400, touch: false }).meta.content, PLAIN);
});

test("turning the phone fits again", () => {
  const b = run({ width: 404 });
  b.document.documentElement.clientWidth = 870; // landscape: measured from the plain viewport
  b.listeners.orientationchange();
  assert.equal(b.meta.content, PLAIN);
});
