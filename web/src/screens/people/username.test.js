import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeUsername, usernameProblem, handle, profileLink, searchQuery, canSearch, usernameIdeas } from "./username.js";

test("normalizeUsername drops the @, spaces and capitals", () => {
  assert.equal(normalizeUsername("  @Aanya.S "), "aanya.s");
  assert.equal(normalizeUsername("@@rahul k"), "rahulk");
  assert.equal(normalizeUsername(null), "");
});

test("usernameProblem explains the format rules", () => {
  assert.equal(usernameProblem("aanya.s"), null);
  assert.equal(usernameProblem("a_1"), null);
  assert.match(usernameProblem(""), /Pick/);
  assert.match(usernameProblem("ab"), /at least 3/);
  assert.match(usernameProblem("a".repeat(21)), /at most 20/);
  assert.match(usernameProblem("aanya-s"), /letters, numbers/);
  assert.match(usernameProblem("Aanya"), /letters, numbers/);
  assert.match(usernameProblem(".aanya"), /dot/);
  assert.match(usernameProblem("aanya."), /dot/);
});

test("handle and profileLink", () => {
  assert.equal(handle("kiran"), "@kiran");
  assert.equal(handle(""), "");
  assert.equal(profileLink("https://tt.app/", "aanya.s"), "https://tt.app/#user/aanya.s");
  assert.equal(profileLink("http://127.0.0.1:8782", "a_b"), "http://127.0.0.1:8782/#user/a_b");
  assert.equal(profileLink("x", ""), null);
});

test("searchQuery and canSearch", () => {
  assert.equal(searchQuery(" @Aan "), "Aan");
  assert.equal(searchQuery("Aanya   Sharma"), "Aanya Sharma");
  assert.equal(canSearch("@a"), false);
  assert.equal(canSearch("ab"), true);
});

test("usernameIdeas are valid, distinct and skip the taken one", () => {
  const ideas = usernameIdeas("Aanya Sharma", "aanya.sharma");
  assert.ok(ideas.length > 0 && ideas.length <= 3);
  assert.ok(!ideas.includes("aanya.sharma"));
  for (const u of ideas) assert.equal(usernameProblem(u), null);
  assert.equal(new Set(ideas).size, ideas.length);
  assert.deepEqual(usernameIdeas("   "), []);
  for (const u of usernameIdeas("Zoë")) assert.equal(usernameProblem(u), null);
});
