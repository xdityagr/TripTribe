import { test } from "node:test";
import assert from "node:assert/strict";
import { firstRunView, profileDone, afterSignIn } from "./firstrun.js";

const guest = { name: "Traveller", home: null, account: null };
const settled = { name: "Aanya", home: "Bengaluru", account: null };
const account = (over = {}) => ({ name: "Aanya", home: "Bengaluru", account: { username: "aanya", ...over } });

test("a fresh guest sees the welcome", () => {
  assert.equal(firstRunView(guest, "home", false), "welcome");
  assert.equal(firstRunView(guest, "trips", false), "welcome");
});

test("a guest who chose to look around goes on to the short onboarding", () => {
  assert.equal(firstRunView(guest, "home", true), "onboarding");
});

test("a guest with a home city goes straight in", () => {
  assert.equal(firstRunView(settled, "home", false), null);
  assert.equal(firstRunView(settled, "profile", true), null);
});

test("an account needs both a username and a home city", () => {
  assert.equal(firstRunView(account(), "home"), null);
  assert.equal(firstRunView(account({ username: null }), "home"), "onboarding");
  assert.equal(firstRunView({ ...account(), home: null }, "home"), "onboarding");
  // an account never sees the welcome again, even without the guest flag
  assert.equal(firstRunView({ ...account({ username: "" }), home: null }, "home", false), "onboarding");
});

test("shared links and the first-run routes always open", () => {
  for (const root of ["join", "story", "post", "user", "trip", "welcome", "onboarding"])
    assert.equal(firstRunView(guest, root, false), null, root);
});

test("a payload from before accounts existed still works", () => {
  assert.equal(firstRunView({ name: "Traveller", home: null }, "home", false), "welcome");
  assert.equal(firstRunView({ name: "Aanya", home: "Pune" }, "home", false), null);
  assert.equal(firstRunView(null, "home", false), null);
});

test("profileDone and afterSignIn agree", () => {
  assert.equal(profileDone(account()), true);
  assert.equal(profileDone(account({ username: null })), false);
  assert.equal(afterSignIn(account()), "home");
  assert.equal(afterSignIn(account({ username: null })), "onboarding");
  assert.equal(afterSignIn({ ...account(), home: null }), "onboarding");
});
