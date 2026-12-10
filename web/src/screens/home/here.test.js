import test from "node:test";
import assert from "node:assert/strict";
import { currentHere, dropsManual, followsPhone } from "./here.js";

test("a city picked by hand beats the located one, and says it was picked", () => {
  const located = { status: "here", city: "Delhi" };
  assert.deepEqual(currentHere({ manual: "Chandigarh", located }), { status: "here", city: "Chandigarh", manual: true });
});

test("with no city picked by hand, the located one stands", () => {
  const located = { status: "denied", city: null };
  assert.equal(currentHere({ manual: null, located }), located);
  assert.equal(currentHere({ manual: "", located }), located);
});

test("asking for my location drops the hand-picked city only once the phone has answered", () => {
  assert.equal(dropsManual("here"), true);
  assert.equal(dropsManual("away"), true, "you asked to follow the phone, and it is somewhere we don't cover");
  for (const status of ["denied", "error", "unsupported"]) assert.equal(dropsManual(status), false, status);
});

test("'Use my location' is ticked only while Home really follows the phone", () => {
  assert.equal(followsPhone({ manual: null, located: { status: "here", city: "Delhi" } }), true);
  assert.equal(followsPhone({ manual: "Pune", located: { status: "here", city: "Delhi" } }), false);
  for (const status of ["idle", "denied", "away", "error", "unsupported"])
    assert.equal(followsPhone({ manual: null, located: { status, city: null } }), false, status);
});
