import test from "node:test";
import assert from "node:assert/strict";
import { rootOf, activeTab, navDirection } from "./routes.js";

test("rootOf takes the first segment", () => {
  assert.equal(rootOf("trip/abc"), "trip");
  assert.equal(rootOf(""), "home");
});
test("activeTab maps routes to navbar tabs", () => {
  for (const [r, t] of [
    ["home", "home"], ["saved", "home"], ["guide/Udaipur", "home"],
    ["trips", "trips"], ["trip/a", "trips"], ["map", "map"], ["community", "tribe"],
    ["plan/Udaipur/1", null], ["story/x", null], ["kit", null],
  ])
    assert.equal(activeTab(r), t, r);
});
test("going back to the previous route pops", () => {
  assert.deepEqual(navDirection(["trips", "trip/a"], "trips"), { dir: "pop", stack: ["trips"] });
  assert.deepEqual(
    navDirection(["home", "plan/Udaipur/1", "plan/Udaipur/2"], "plan/Udaipur/1"),
    { dir: "pop", stack: ["home", "plan/Udaipur/1"] },
  );
});
test("a tab root switches and resets the stack", () => {
  assert.deepEqual(navDirection(["trips", "trip/a"], "home"), { dir: "switch", stack: ["home"] });
});
test("anything deeper pushes", () => {
  assert.deepEqual(navDirection(["trips"], "trip/a"), { dir: "push", stack: ["trips", "trip/a"] });
});
test("first load and same route do not animate", () => {
  assert.deepEqual(navDirection([], "trip/a"), { dir: "none", stack: ["trip/a"] });
  assert.deepEqual(navDirection(["trips"], "trips"), { dir: "none", stack: ["trips"] });
});
