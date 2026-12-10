import test from "node:test";
import assert from "node:assert/strict";
import { getJson } from "./fetch.js";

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
