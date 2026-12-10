import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BIO_MAX, bioLeft, privacyOf, privacyHelp, privacySummary, coverCity, profileDraft, profileChanges, toggleLanguage,
  languageLine, cardStats, LANGUAGES_MAX, LANGUAGES,
} from "./account.js";

test("bioLeft counts code points", () => {
  assert.equal(bioLeft(""), BIO_MAX);
  assert.equal(bioLeft("abc"), BIO_MAX - 3);
  assert.equal(bioLeft("🌄"), BIO_MAX - 1);
  assert.equal(bioLeft(null), BIO_MAX);
});

test("privacy defaults, help and summary", () => {
  assert.deepEqual(privacyOf(null), { discoverable: "everyone", add_to_trips: "everyone" });
  assert.deepEqual(privacyOf({ privacy: { discoverable: "nobody", add_to_trips: "bad" } }), { discoverable: "nobody", add_to_trips: "everyone" });
  for (const k of ["discoverable", "add_to_trips"]) for (const v of ["everyone", "tribe", "nobody"]) assert.ok(privacyHelp(k, v));
  assert.equal(privacySummary({ discoverable: "everyone", add_to_trips: "tribe" }), "Found by everyone · Added to trips by your tribe");
});

test("coverCity prefers the chosen cover, then home, then a trip", () => {
  assert.equal(coverCity({ cover: "Kochi" }, { home: "Delhi" }), "Kochi");
  assert.equal(coverCity({}, { home: "Delhi" }), "Delhi");
  assert.equal(coverCity(null, { trips: [{ city: "Mysuru" }] }), "Mysuru");
  assert.equal(coverCity(null, {}), "Udaipur");
});

test("profileDraft reads /api/home", () => {
  const d = profileDraft({ name: "Traveller", account: { username: "aanya", bio: "Hi", languages: ["Hindi"], cover: "Jaipur" } });
  assert.equal(d.name, "");
  assert.equal(d.username, "aanya");
  assert.deepEqual(d.languages, ["Hindi"]);
  assert.deepEqual(d.privacy, { discoverable: "everyone", add_to_trips: "everyone" });
  assert.equal(profileDraft({}).username, "");
});

test("profileChanges sends only what changed", () => {
  const before = profileDraft({ name: "Aanya", account: { username: "aanya", bio: "Hi", languages: ["Hindi"], cover: "Jaipur" } });
  assert.deepEqual(profileChanges(before, { ...before }), {});
  const after = { ...before, name: " Aanya S ", bio: "Hi there ", languages: ["Hindi", "Tamil"], cover: "Kochi",
    privacy: { ...before.privacy, discoverable: "tribe" } };
  assert.deepEqual(profileChanges(before, after), {
    name: "Aanya S", bio: "Hi there", languages: ["Hindi", "Tamil"], cover: "Kochi",
    privacy: { discoverable: "tribe", add_to_trips: "everyone" },
  });
  assert.deepEqual(profileChanges(before, { ...before, name: "  " }), {});
  assert.deepEqual(profileChanges(before, { ...before, bio: "" }), { bio: "" });
  assert.deepEqual(profileChanges(before, { ...before, username: "aanya.s" }), { username: "aanya.s" });
});

test("toggleLanguage keeps order and the limit", () => {
  assert.deepEqual(toggleLanguage(["Hindi"], "Tamil"), ["Hindi", "Tamil"]);
  assert.deepEqual(toggleLanguage(["Hindi", "Tamil"], "Hindi"), ["Tamil"]);
  const full = LANGUAGES.slice(0, LANGUAGES_MAX);
  assert.deepEqual(toggleLanguage(full, LANGUAGES[LANGUAGES_MAX]), full);
});

test("languageLine reads naturally", () => {
  assert.equal(languageLine([]), "");
  assert.equal(languageLine(["Hindi"]), "Hindi");
  assert.equal(languageLine(["English", "Hindi", "Kannada"]), "English, Hindi and Kannada");
});

test("cardStats prefers server counts", () => {
  assert.deepEqual(cardStats({ trips: [1, 2] }).map((s) => s.value), [2, null, null]);
  assert.deepEqual(cardStats({ trips: [1], counts: { trips: 4, tribe: 12, posts: 0 } }).map((s) => s.value), [4, 12, 0]);
});
