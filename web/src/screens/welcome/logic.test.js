import { test } from "node:test";
import assert from "node:assert/strict";
import { SLIDES, nextSlide, waitLeft, mmss, returnRoute, signedInNote } from "./logic.js";
import { cityPhoto } from "../../app/photos.js";

test("every welcome slide is a real, captioned city photo", () => {
  for (const s of SLIDES) {
    const p = cityPhoto(s.city);
    assert.equal(p.fallback, false, s.city);
    assert.ok(p.caption, s.city);
    assert.match(s.x, /^\d+%$/);
  }
});

test("the slides loop", () => {
  assert.equal(nextSlide(0, 3), 1);
  assert.equal(nextSlide(2, 3), 0);
});

test("resend waits thirty seconds, counting down in whole seconds", () => {
  assert.equal(waitLeft(null, 5000), 0);
  assert.equal(waitLeft(1000, 1000), 30);
  assert.equal(waitLeft(1000, 1500), 30);
  assert.equal(waitLeft(1000, 2000), 29);
  assert.equal(waitLeft(1000, 31000), 0);
  assert.equal(waitLeft(1000, 99000), 0);
  assert.equal(mmss(30), "0:30");
  assert.equal(mmss(7), "0:07");
});

test("after signing in you go back to where you were, never to the first run", () => {
  assert.equal(returnRoute(["home", "profile", "welcome"]), "profile");
  assert.equal(returnRoute(["home", "post/12", "welcome", "onboarding"]), "post/12");
  assert.equal(returnRoute(["welcome"]), "home");
  assert.equal(returnRoute(null), "home");
});

test("the signed-in note greets returning travellers only", () => {
  assert.equal(signedInNote({ first: "Aanya", returning: true }), "Welcome back, Aanya.");
  assert.match(signedInNote({ first: "Aanya", returning: true, merged: true }), /in your account/);
  assert.equal(signedInNote({ first: "Aanya", returning: false }), null);
});
