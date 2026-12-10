import test from "node:test";
import assert from "node:assert/strict";
import { currentHere } from "./here.js";

test("a city picked by hand beats the located one, and says it was picked", () => {
  const located = { status: "here", city: "Delhi" };
  assert.deepEqual(currentHere({ manual: "Chandigarh", located }), { status: "here", city: "Chandigarh", manual: true });
});

test("with no city picked by hand, the located one stands", () => {
  const located = { status: "denied", city: null };
  assert.equal(currentHere({ manual: null, located }), located);
  assert.equal(currentHere({ manual: "", located }), located);
});
