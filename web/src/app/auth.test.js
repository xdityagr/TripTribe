import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfig, authMessage, authFix, localhostHref, validEmail, cleanEmail, phoneE164, phoneLabel, linkTarget, emailLinkIn } from "./auth.js";

test("auth config defaults when the server sends nothing yet", () => {
  assert.deepEqual(authConfig({}), { firebase: null, emulator: null, providers: ["google", "email"], phone: false });
  assert.deepEqual(authConfig(null).providers, ["google", "email"]);
});

test("auth config passes Firebase and the emulator through", () => {
  const fb = { apiKey: "k", authDomain: "d", projectId: "p", appId: "a" };
  const c = authConfig({ auth: { firebase: fb, emulator: "http://127.0.0.1:9199", providers: ["email"], phone: true } });
  assert.equal(c.firebase, fb);
  assert.equal(c.emulator, "http://127.0.0.1:9199");
  assert.deepEqual(c.providers, ["email"]);
  assert.equal(c.phone, true);
});

test("a Firebase config without an API key counts as not configured", () => {
  assert.equal(authConfig({ auth: { firebase: { projectId: "p" } } }).firebase, null);
});

test("the email link returns to the welcome route", () => {
  assert.equal(linkTarget("https://triptribe.app"), "https://triptribe.app/#welcome");
});

test("emails are trimmed, lower-cased and sanity checked", () => {
  assert.equal(cleanEmail("  Aanya@Gmail.COM "), "aanya@gmail.com");
  for (const ok of ["a@b.in", "aanya.rao+trips@gmail.com", "x@mail.co.uk"]) assert.equal(validEmail(ok), true, ok);
  for (const bad of ["", "aanya", "aanya@", "@gmail.com", "a@b", "a b@c.in", "a@b.c"]) assert.equal(validEmail(bad), false, bad);
});

test("Indian mobile numbers become E.164 however they are typed", () => {
  for (const s of ["98765 43210", "9876543210", "09876543210", "919876543210", "+91 98765-43210"])
    assert.equal(phoneE164(s), "+919876543210", s);
  assert.equal(phoneE164("+44 7700 900123"), "+447700900123");
  for (const bad of ["12345", "5876543210", "", "+1 2"]) assert.equal(phoneE164(bad), null, bad);
  assert.equal(phoneLabel("+919876543210"), "+91 98765 43210");
  assert.equal(phoneLabel("+447700900123"), "+447700900123");
});

test("cancelling a popup is not an error", () => {
  assert.equal(authMessage({ code: "auth/popup-closed-by-user" }), null);
  assert.equal(authMessage({ code: "auth/cancelled-popup-request" }), null);
});

test("Firebase errors become plain, helpful sentences", () => {
  assert.match(authMessage({ code: "auth/network-request-failed" }), /offline/);
  assert.match(authMessage({ code: "auth/expired-action-code" }), /expired/);
  assert.match(authMessage({ code: "auth/invalid-email" }), /email/);
  assert.match(authMessage({ code: "tt/not-configured" }), /guest/);
  assert.match(authMessage({ code: "auth/too-many-requests" }), /minute/);
  assert.match(authMessage({ code: "auth/something-new" }), /try again/);
});

test("errors from our own API keep their message", () => {
  assert.equal(authMessage(Object.assign(new Error("That token has expired."), { status: 401 })), "That token has expired.");
});

const params = "apiKey=demo-key&oobCode=AbC123&mode=signIn&lang=en";

test("an email link is found in the query", () => {
  assert.equal(emailLinkIn(`https://app.example/?${params}#welcome`), `https://app.example/?${params}`);
});

test("an email link is found after the hash route", () => {
  assert.equal(emailLinkIn(`http://127.0.0.1:8781/#welcome?${params}`), `http://127.0.0.1:8781/?${params}`);
});

test("an email link wrapped in a link parameter is unwrapped", () => {
  const inner = encodeURIComponent(`https://x.firebaseapp.com/__/auth/action?${params}`);
  assert.equal(emailLinkIn(`https://app.example/?link=${inner}`), `https://app.example/?${params}`);
});

test("only sign-in links count", () => {
  assert.equal(emailLinkIn("https://app.example/#home"), null);
  assert.equal(emailLinkIn("https://app.example/?mode=resetPassword&oobCode=x"), null);
  assert.equal(emailLinkIn("https://app.example/?mode=signIn"), null);
  assert.equal(emailLinkIn("not a url"), null);
});

test("the canonical link keeps only what Firebase reads", () => {
  const link = emailLinkIn(`https://app.example/?utm=x&${params}&continueUrl=https%3A%2F%2Fapp.example%2F`);
  assert.deepEqual([...new URL(link).searchParams.keys()].sort(), ["apiKey", "lang", "mode", "oobCode"]);
});

test("a loopback IP maps to the same page at localhost", () => {
  assert.equal(localhostHref("http://127.0.0.1:8781/#welcome"), "http://localhost:8781/#welcome");
  assert.equal(localhostHref("http://[::1]:8781/?a=1#plan"), "http://localhost:8781/?a=1#plan");
  assert.equal(localhostHref("http://localhost:8781/"), null);
  assert.equal(localhostHref("https://triptribe.vercel.app/#welcome"), null);
  assert.equal(localhostHref("not a url"), null);
});

test("an unauthorised domain at 127.0.0.1 points to localhost", () => {
  const err = { code: "auth/unauthorized-domain" };
  const at = "http://127.0.0.1:8781/#welcome";
  assert.match(authMessage(err, at), /localhost/);
  assert.deepEqual(authFix(err, at), { label: "Open at localhost", href: "http://localhost:8781/#welcome" });
  assert.equal(authFix({ code: "auth/unauthorized-continue-uri" }, at).href, "http://localhost:8781/#welcome");
  // Anywhere else there is nothing better to open.
  assert.doesNotMatch(authMessage(err, "https://triptribe.vercel.app/"), /localhost/);
  assert.equal(authFix(err, "https://triptribe.vercel.app/"), null);
  assert.equal(authFix({ code: "auth/network-request-failed" }, at), null);
});
