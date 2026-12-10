import test from "node:test";
import assert from "node:assert/strict";
import { addPicked, patchUpload, removeUpload, moveUpload, uploadSummary, mediaIds, uploadLabel, ringOf, MAX_PHOTOS } from "./uploads.js";

let n = 0;
const opts = { makeKey: () => "k" + ++n, makePreview: (f) => "blob:" + f };

test("addPicked keeps to six photos and says how many didn't fit", () => {
  n = 0;
  const a = addPicked([], ["a", "b", "c", "d"], opts);
  assert.equal(a.list.length, 4);
  assert.deepEqual(a.added.map((u) => [u.key, u.preview, u.status]), [["k1", "blob:a", "waiting"], ["k2", "blob:b", "waiting"], ["k3", "blob:c", "waiting"], ["k4", "blob:d", "waiting"]]);
  const b = addPicked(a.list, ["e", "f", "g"], opts);
  assert.equal(b.list.length, MAX_PHOTOS);
  assert.equal(b.added.length, 2);
  assert.equal(b.dropped, 1);
  assert.equal(addPicked(b.list, ["h"], opts).added.length, 0);
});

test("patch, remove and move entries", () => {
  n = 0;
  let { list } = addPicked([], ["a", "b", "c"], opts);
  list = patchUpload(list, "k2", { status: "uploading", progress: 0.5 });
  assert.equal(list[1].progress, 0.5);
  assert.deepEqual(moveUpload(list, "k3", -1).map((u) => u.key), ["k1", "k3", "k2"]);
  assert.equal(moveUpload(list, "k1", -1), list);
  assert.equal(moveUpload(list, "nope", 1), list);
  assert.deepEqual(removeUpload(list, "k1").map((u) => u.key), ["k2", "k3"]);
});

test("uploadSummary and the label on the post button", () => {
  const list = [
    { key: "1", status: "done", media: { id: "m1" } },
    { key: "2", status: "uploading", progress: 0.5 },
    { key: "3", status: "waiting" },
    { key: "4", status: "done", media: { id: "m4" } },
  ];
  const s = uploadSummary(list);
  assert.deepEqual([s.total, s.done, s.failed, s.busy, s.ready], [4, 2, 0, 2, false]);
  assert.equal(s.progress, 0.64);
  assert.equal(uploadLabel(s), "Uploading 3 of 4");
  assert.deepEqual(mediaIds(list), ["m1", "m4"]);
  assert.equal(uploadLabel(uploadSummary([{ status: "failed" }, { status: "done" }])), "One photo didn't upload");
  assert.equal(uploadLabel(uploadSummary([{ status: "failed" }, { status: "failed" }])), "2 photos didn't upload");
  assert.equal(uploadLabel(uploadSummary([])), null);
  assert.equal(uploadSummary([{ status: "done", media: { id: 1 } }]).ready, true);
  assert.equal(uploadSummary([]).ready, false);
});

test("ringOf shows shrinking as a sliver, then the upload", () => {
  assert.equal(ringOf({ status: "waiting" }), 0);
  assert.equal(ringOf({ status: "shrinking" }), 0.05);
  assert.equal(ringOf({ status: "uploading", progress: 1 }), 1);
  assert.equal(ringOf({ status: "done" }), 1);
});
