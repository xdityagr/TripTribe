import test from "node:test";
import assert from "node:assert/strict";
import { fallsBack, getJson, placesConfig, postJson, resetPlacesConfig } from "./fetch.js";

const answer = (status, read) => async () => ({ ok: status < 400, status, json: async () => read() });
const aborted = () => Object.assign(new Error("The operation was aborted."), { name: "AbortError" });

test("a request cancelled while its answer is read is a cancel, not an empty answer", async () => {
  const ctrl = new AbortController();
  ctrl.abort();
  await assert.rejects(getJson("geo/nearby?kind=cafes", ctrl.signal, answer(200, () => { throw aborted(); })),
    { name: "AbortError" });
});

test("an answer that isn't JSON is a busy service, not an empty answer", async () => {
  await assert.rejects(getJson("geo/search?q=x", undefined, answer(200, () => { throw new SyntaxError("Unexpected <"); })),
    /busy/);
});

test("an error answer carries the server's own words", async () => {
  await assert.rejects(getJson("geo/search?q=x", undefined, answer(429, () => ({ detail: "You're going a little fast." }))),
    /little fast/);
  await assert.rejects(getJson("geo/search?q=x", undefined, answer(503, () => { throw new SyntaxError("x"); })), /busy/);
});

test("a good answer comes back as it is, from /api/", async () => {
  let asked = "";
  const fetcher = async (url) => ((asked = url), { ok: true, status: 200, json: async () => ({ results: [1] }) });
  assert.deepEqual(await getJson("geo/search?q=gate", undefined, fetcher), { results: [1] });
  assert.equal(asked, "/api/geo/search?q=gate");
});

test("an error carries its status and the Places code", async () => {
  await assert.rejects(getJson("places/nearby?x", undefined, answer(429, () => ({ error: "places_busy", detail: "Busy." }))),
    (e) => e.status === 429 && e.code === "places_busy" && e.message === "Busy.");
  await assert.rejects(getJson("places/nearby?x", undefined, answer(502, () => { throw new SyntaxError("<html>"); })),
    (e) => e.status === 502 && /busy/.test(e.message));
});

test("a POST sends JSON and reads the answer the same way", async () => {
  let asked;
  const fetcher = async (url, init) => ((asked = { url, init }), { ok: true, status: 200, json: async () => ({ picks: {} }) });
  assert.deepEqual(await postJson("places/picks", { items: [] }, undefined, fetcher), { picks: {} });
  assert.equal(asked.url, "/api/places/picks");
  assert.equal(asked.init.method, "POST");
  assert.equal(asked.init.headers["Content-Type"], "application/json");
  assert.equal(asked.init.body, '{"items":[]}');
});

test("Places config: on with a key, off otherwise, asked once a session", async () => {
  resetPlacesConfig();
  let calls = 0;
  const on = async () => (calls++, { ok: true, status: 200, json: async () => ({ enabled: true, mapsKey: " AIza " }) });
  assert.deepEqual(await placesConfig(on), { enabled: true, mapsKey: "AIza", mapId: null });
  assert.deepEqual(await placesConfig(on), { enabled: true, mapsKey: "AIza", mapId: null });
  assert.equal(calls, 1);
  resetPlacesConfig();
  const withId = answer(200, () => ({ enabled: true, mapsKey: "AIza", mapId: " 4f1c2b9e8d7a6c5b " }));
  assert.deepEqual(await placesConfig(withId), { enabled: true, mapsKey: "AIza", mapId: "4f1c2b9e8d7a6c5b" });
  resetPlacesConfig();
  assert.deepEqual(await placesConfig(answer(200, () => ({ enabled: true, mapsKey: null, mapId: "4f1c2b9e8d7a6c5b" }))), { enabled: true, mapsKey: null, mapId: null });
  resetPlacesConfig();
  assert.deepEqual(await placesConfig(answer(200, () => ({ enabled: false, mapsKey: "AIza", mapId: null }))), { enabled: false, mapsKey: null, mapId: null });
  resetPlacesConfig();
  assert.deepEqual(await placesConfig(answer(200, () => ({ enabled: true, mapsKey: null, mapId: null }))), { enabled: true, mapsKey: null, mapId: null });
  // A server without Places (404) is off for the session; no answer at all is asked again.
  resetPlacesConfig();
  assert.deepEqual(await placesConfig(answer(404, () => ({ detail: "Not Found" }))), { enabled: false, mapsKey: null, mapId: null });
  assert.deepEqual(await placesConfig(on), { enabled: false, mapsKey: null, mapId: null });
  resetPlacesConfig();
  const offline = async () => { throw new TypeError("Failed to fetch"); };
  assert.deepEqual(await placesConfig(offline), { enabled: false, mapsKey: null, mapId: null });
  assert.deepEqual(await placesConfig(on), { enabled: true, mapsKey: "AIza", mapId: null });
  resetPlacesConfig();
});

test("off, busy or down means the free services, quietly; off stays off for the session", async () => {
  resetPlacesConfig();
  const on = answer(200, () => ({ enabled: true, mapsKey: "k" }));
  assert.equal((await placesConfig(on)).enabled, true);
  assert.equal(fallsBack({ status: 429, code: "places_busy" }), true);
  assert.equal(fallsBack({ status: 502, code: "places_down" }), true);
  assert.equal((await placesConfig(on)).enabled, true);
  assert.equal(fallsBack({ status: 400, code: "bad_input" }), false);
  assert.equal(fallsBack(new TypeError("Failed to fetch")), false);
  assert.equal(fallsBack({ status: 503, code: "places_off" }), true);
  assert.equal((await placesConfig(on)).enabled, false);
  resetPlacesConfig();
});
