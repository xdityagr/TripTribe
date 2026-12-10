import { test } from "node:test";
import assert from "node:assert/strict";
import { lazyScreen } from "./lazy.js";

test("preload downloads a screen once however often it is called", async () => {
  let calls = 0;
  const S = lazyScreen(async () => (calls++, { default: () => null }));
  await Promise.all([S.preload(), S.preload()]);
  await S.preload();
  assert.equal(calls, 1);
});

test("a failed download is tried again next time", async () => {
  let calls = 0;
  const S = lazyScreen(async () => {
    calls++;
    if (calls === 1) throw new Error("offline");
    return { default: () => null };
  });
  await assert.rejects(S.preload(), /offline/);
  await S.preload();
  assert.equal(calls, 2);
});
