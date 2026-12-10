import { test } from "node:test";
import assert from "node:assert/strict";
import { failure, signInAction } from "./signin.js";

const err = (message, status) => Object.assign(Error(message), { status });

test("a request that needs an account offers sign-in", () => {
  const went = [];
  const [text, action] = failure(err("Create an account or sign in to ask to join.", 401), (r) => went.push(r));
  assert.equal(text, "Create an account or sign in to ask to join.");
  assert.equal(action.label, "Sign in");
  action.onPress();
  assert.deepEqual(went, ["welcome"]);
});

test("other failures say what went wrong, with no button", () => {
  assert.deepEqual(failure(err("This day is full.", 400), () => {}), ["This day is full.", undefined]);
  assert.deepEqual(failure(err("Gone", 404), () => {}, "This post isn't here any more."), ["This post isn't here any more.", undefined]);
});

test("sign-in can close what was open first", () => {
  const order = [];
  signInAction((r) => order.push(r), () => order.push("closed")).onPress();
  assert.deepEqual(order, ["closed", "welcome"]);
});
