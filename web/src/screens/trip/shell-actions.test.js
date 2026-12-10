import test from "node:test";
import assert from "node:assert/strict";
import { actionToast, friendlyError, moveTargets, undoKind } from "./shell-actions.js";

test("undo: the server's step, or toggling pin and vote back", () => {
  assert.equal(undoKind("remove", { undo: [0, []] }), "server");
  assert.equal(undoKind("pin", { undo: null }), "toggle");
  assert.equal(undoKind("vote", {}), "toggle");
  assert.equal(undoKind("visit", { undo: null }), null);
});

test("errors read plainly", () => {
  assert.equal(friendlyError(new Error("Unknown action.")), "That change isn't available yet.");
  assert.equal(friendlyError(new Error("Unpin this stop before removing it.")), "Unpin this stop before removing it.");
  assert.equal(friendlyError(null), "Something went wrong. Please try again.");
});

test("toasts", () => {
  assert.equal(actionToast("remove", "Shilpgram", { day: 1 }), "Removed Shilpgram from Day 2");
  assert.equal(actionToast("pin", "City Palace", { pinned: true }), "City Palace pinned to its time");
  assert.equal(actionToast("vote", "Ghat", { voted: false }), "Vote for Ghat removed");
});

test("move targets name the neighbours", () => {
  const stops = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const name = (s) => s.id.toUpperCase();
  assert.deepEqual(moveTargets(stops, 0, name), [
    { to: 1, label: "Stop 2", sub: "After B" },
    { to: 2, label: "Last stop", sub: "After C" },
  ]);
  assert.deepEqual(moveTargets(stops, 2, name), [
    { to: 0, label: "First stop", sub: "Before A" },
    { to: 1, label: "Stop 2", sub: "After A" },
  ]);
  assert.deepEqual(moveTargets([{ id: "a" }], 0, name), []);
});

test("move targets keep visited and skipped stops where they are", () => {
  const name = (s) => s.id.toUpperCase();
  const stops = [{ id: "a", status: "Visited" }, { id: "b", status: "Planned" }, { id: "c", status: "Planned" }, { id: "d" }];
  assert.deepEqual(moveTargets(stops, 3, name), [
    { to: 1, label: "Stop 2", sub: "After A" },
    { to: 2, label: "Stop 3", sub: "After B" },
  ]);
  assert.deepEqual(moveTargets(stops, 0, name), []);
});
