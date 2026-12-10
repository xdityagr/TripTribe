import { test } from "node:test";
import assert from "node:assert/strict";
import { stepsFor, cleanUsername, usernameIssue, usernameIdeas, passportLines, homeCode } from "./logic.js";

test("guests answer three questions; accounts five", () => {
  assert.deepEqual(stepsFor({ account: null }), ["name", "home", "style"]);
  assert.deepEqual(stepsFor({ account: { username: null } }), ["name", "username", "photo", "home", "style"]);
});

test("a guest who signs up later keeps their home and style", () => {
  const data = { account: { username: null }, home: "Pune", style: { name: "Food trail" } };
  assert.deepEqual(stepsFor(data), ["name", "username", "photo"]);
  // a home without a style still asks both
  assert.deepEqual(stepsFor({ ...data, style: null }), ["name", "username", "photo", "home", "style"]);
});

test("usernames are cleaned as you type", () => {
  assert.equal(cleanUsername("@Aanya Rao"), "aanya.rao");
  assert.equal(cleanUsername("Zoë_K!"), "zoe_k");
  assert.equal(cleanUsername("a".repeat(30)).length, 20);
  assert.equal(cleanUsername("aanya."), "aanya."); // a trailing dot stays while typing
});

test("username rules match the server's", () => {
  assert.equal(usernameIssue("aanya.rao"), null);
  assert.equal(usernameIssue("a_1"), null);
  assert.match(usernameIssue(""), /Pick/);
  assert.match(usernameIssue("ab"), /3/);
  assert.match(usernameIssue("a".repeat(21)), /20/);
  assert.match(usernameIssue(".aanya"), /dot/);
  assert.match(usernameIssue("aanya."), /dot/);
  assert.match(usernameIssue("Aanya"), /letters/);
  assert.match(usernameIssue("aanya-rao"), /letters/);
  assert.match(usernameIssue("admin"), /reserved/);
});

test("username ideas are valid, distinct and start from the name", () => {
  const ideas = usernameIdeas("Aanya Rao", "BLR");
  assert.equal(ideas[0], "aanya.rao");
  assert.ok(ideas.includes("aanya"));
  assert.ok(ideas.includes("aanya.blr"));
  assert.equal(new Set(ideas).size, ideas.length);
  for (const u of ideas) assert.equal(usernameIssue(u), null, u);
  assert.deepEqual(usernameIdeas("Aanya Rao", "BLR"), ideas); // stable, no randomness
});

test("ideas cope with one name, accents and scripts we can't spell", () => {
  assert.equal(usernameIdeas("Zoë")[0], "zoe");
  const hindi = usernameIdeas("आन्या");
  assert.ok(hindi.length > 0);
  for (const u of hindi) assert.equal(usernameIssue(u), null, u);
  assert.ok(usernameIdeas("Al")[0].length >= 3); // too short alone, so it gets something longer
});

test("the traveller card's machine lines are fixed width", () => {
  const [l1, l2] = passportLines({ name: "Aanya Rao", code: "BLR", username: "aanya.rao", year: 2026 });
  assert.equal(l1, "TT<BLR<RAO<<AANYA<<<<<<<<<<<<<<<<<");
  assert.equal(l2.length, 34);
  assert.ok(l2.startsWith("AANYA<RAO<"));
  assert.ok(l2.endsWith("2026"));
  const [g1, g2] = passportLines({ name: "", code: "", username: null, year: 2026 });
  assert.equal(g1.length, 34);
  assert.ok(g2.startsWith("GUEST<"));
  // An account still choosing its username isn't a guest.
  const [, a2] = passportLines({ name: "Kabir", code: "", username: "", guest: false, year: 2026 });
  assert.ok(a2.startsWith("<<<<<"));
  assert.ok(a2.endsWith("2026"));
});

test("home codes come from the airport, or the city's first letters", () => {
  assert.equal(homeCode({ name: "Bengaluru", code: "BLR" }), "BLR");
  assert.equal(homeCode({ name: "Mysuru", code: null }), "MYS");
  assert.equal(homeCode(null), "");
});
