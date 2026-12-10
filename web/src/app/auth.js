// Sign-in with Firebase Authentication (Google, email link, and phone when it is switched on).
// Firebase only proves who someone is: its ID token is exchanged at POST /api/auth/firebase
// for TripTribe's own session cookie, and the Firebase client is signed out straight away.
// The SDK is loaded with import() the first time it is needed, so it stays out of the first load.
import { api } from "./api.js";

const EMAIL_KEY = "tt.auth.email";
const REDIRECT_KEY = "tt.auth.redirect";
const NAME_KEY = "tt.auth.name";

const storage = (kind) => {
  try {
    return globalThis[kind] || null;
  } catch {
    return null;
  }
};
const get = (kind, key) => {
  try {
    return storage(kind)?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const put = (kind, key, value) => {
  try {
    if (value == null) storage(kind)?.removeItem(key);
    else storage(kind)?.setItem(key, value);
  } catch {}
};

// ---------- pure helpers (tested in auth.test.js) ----------

// data.auth, with safe defaults for a server that does not send it yet.
export function authConfig(data) {
  const a = data?.auth || {};
  const fb = a.firebase && typeof a.firebase === "object" && a.firebase.apiKey ? a.firebase : null;
  return {
    firebase: fb,
    emulator: typeof a.emulator === "string" && a.emulator ? a.emulator : null,
    providers: Array.isArray(a.providers) ? a.providers : ["google", "email"],
    phone: a.phone === true,
  };
}

// An email sign-in link, wherever the link put its parameters: in the query, after the
// hash route ("#welcome?mode=signIn&..."), or wrapped in a "link" parameter. Returns a
// canonical link Firebase can read ("<origin>/?apiKey=..&oobCode=..&mode=signIn"), or null.
export function emailLinkIn(href) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const hashQuery = url.hash.includes("?") ? url.hash.slice(url.hash.indexOf("?") + 1) : "";
  const found = [url.searchParams, new URLSearchParams(hashQuery)];
  for (const p of [...found]) {
    const inner = p.get("link") || p.get("deep_link_id");
    if (inner) {
      try {
        found.push(new URL(inner).searchParams);
      } catch {}
    }
  }
  const hit = found.find((p) => p.get("mode") === "signIn" && p.get("oobCode"));
  if (!hit) return null;
  const keep = new URLSearchParams();
  for (const k of ["apiKey", "oobCode", "mode", "lang", "tenantId"]) if (hit.get(k)) keep.set(k, hit.get(k));
  return `${url.origin}/?${keep}`;
}

// Where the email link brings you back to.
export const linkTarget = (origin) => `${origin}/#welcome`;

export const cleanEmail = (s) => String(s || "").trim().toLowerCase();
export const validEmail = (s) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(cleanEmail(s));

// An Indian mobile number in E.164 ("+919876543210"), or null. Other countries need "+".
export function phoneE164(s) {
  const raw = String(s || "").trim();
  const digits = raw.replace(/[^\d]/g, "");
  if (raw.startsWith("+")) return digits.length >= 8 && digits.length <= 15 ? "+" + digits : null;
  const local = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(local) ? "+91" + local : null;
}

// "+919876543210" -> "+91 98765 43210"
export function phoneLabel(e164) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164 || "");
  return m ? `+91 ${m[1]} ${m[2]}` : e164 || "";
}

const CANCELLED = ["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled", "auth/redirect-cancelled-by-user"];
const MESSAGES = [
  [["tt/not-configured", "auth/invalid-api-key", "auth/api-key-not-valid", "auth/configuration-not-found", "auth/operation-not-allowed", "auth/admin-restricted-operation"],
    "Sign-in isn't switched on here yet. Look around as a guest for now; your trips are kept."],
  [["auth/unauthorized-domain", "auth/unauthorized-continue-uri", "auth/invalid-continue-uri"],
    "Sign-in isn't allowed from this address yet. Look around as a guest for now."],
  [["auth/network-request-failed", "auth/timeout"], "You seem to be offline. Check your connection and try again."],
  [["auth/invalid-email", "auth/missing-email"], "That email doesn't look right. Check it and try again."],
  [["auth/invalid-action-code", "auth/expired-action-code"], "This sign-in link has expired or was already used. We can send you a new one."],
  [["auth/too-many-requests", "auth/quota-exceeded"], "Too many tries for now. Wait a minute, then try again."],
  [["auth/account-exists-with-different-credential", "auth/credential-already-in-use"],
    "This email already signs in another way. Try the other option, Google or email."],
  [["auth/user-disabled"], "This account has been switched off. Write to us if that's a mistake."],
  [["auth/invalid-phone-number", "auth/missing-phone-number"], "That number doesn't look right. Check it and try again."],
  [["auth/invalid-verification-code", "auth/missing-verification-code"], "That code isn't right. Check the SMS and try again."],
  [["auth/code-expired"], "That code has expired. Send a new one."],
  [["auth/web-storage-unsupported"], "This browser is blocking the storage sign-in needs. Try another browser, or look around as a guest."],
];

// Firebase's authorised domains name "localhost", never a loopback IP, so sign-in started at
// http://127.0.0.1 fails with auth/unauthorized-domain. The same page at localhost works.
const DOMAIN = ["auth/unauthorized-domain", "auth/unauthorized-continue-uri", "auth/invalid-continue-uri"];
const here = () => {
  try {
    return location.href;
  } catch {
    return "";
  }
};
export function localhostHref(href) {
  try {
    const url = new URL(href);
    if (url.hostname !== "127.0.0.1" && url.hostname !== "[::1]") return null;
    url.hostname = "localhost";
    return url.href;
  } catch {
    return null;
  }
}

// The way out of an error, when there is one: { label, href }.
export function authFix(err, href = here()) {
  const to = DOMAIN.includes(err?.code) ? localhostHref(href) : null;
  return to ? { label: "Open at localhost", href: to } : null;
}

// A message for the person, or null when they simply cancelled.
export function authMessage(err, href = here()) {
  const code = err?.code || "";
  if (CANCELLED.includes(code)) return null;
  if (DOMAIN.includes(code) && localhostHref(href)) return "Sign-in only works at localhost on this computer. Open TripTribe there to sign in.";
  for (const [codes, text] of MESSAGES) if (codes.includes(code)) return text;
  if (err?.status) return err.message; // from our own API, already written for people
  return "Sign-in didn't work this time. Please try again.";
}

// ---------- Firebase ----------

let sdk = null;
let session = null;

// Download the SDK without starting it (onBoot and the welcome call this early).
export function warmUp() {
  sdk ||= import("../screens/welcome/sdk.js").catch((e) => {
    sdk = null;
    throw e;
  });
  return sdk;
}

function connect(cfg) {
  if (!cfg?.firebase) return Promise.reject(Object.assign(new Error("Sign-in is not configured."), { code: "tt/not-configured" }));
  session ||= (async () => {
    const fb = await warmUp();
    const app = fb.getApps().length ? fb.getApp() : fb.initializeApp(cfg.firebase);
    // Session storage only: the backend session is what counts, and the Firebase user is
    // signed out right after the exchange. It still survives a Google redirect.
    const auth = fb.initializeAuth(app, {
      persistence: fb.browserSessionPersistence,
      popupRedirectResolver: fb.browserPopupRedirectResolver,
    });
    if (cfg.emulator) {
      fb.connectAuthEmulator(auth, cfg.emulator, { disableWarnings: true });
      auth.settings.appVerificationDisabledForTesting = true;
    }
    return { fb, auth };
  })();
  session.catch(() => (session = null));
  return session;
}

// Swap the Firebase ID token for TripTribe's session. Returns { account, merged }.
async function exchange({ fb, auth }, cred) {
  const user = cred?.user;
  if (!user) return null;
  try {
    if (user.displayName) put("sessionStorage", NAME_KEY, user.displayName);
    const idToken = await user.getIdToken();
    return await api("auth/firebase", { idToken });
  } finally {
    fb.signOut(auth).catch(() => {});
  }
}

const REDIRECT_INSTEAD = ["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"];

// Google in a popup; if the browser blocks popups, a full-page redirect instead.
export async function googleSignIn(cfg) {
  const c = await connect(cfg);
  const provider = new c.fb.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  let cred;
  try {
    cred = await c.fb.signInWithPopup(c.auth, provider);
  } catch (e) {
    if (!REDIRECT_INSTEAD.includes(e?.code)) throw e;
    put("sessionStorage", REDIRECT_KEY, "1");
    await c.fb.signInWithRedirect(c.auth, provider);
    return new Promise(() => {}); // the page is on its way to Google
  }
  return exchange(c, cred);
}

// Back from the Google redirect: finish, or null if there was nothing to finish.
export async function finishRedirect(cfg) {
  const c = await connect(cfg);
  const cred = await c.fb.getRedirectResult(c.auth);
  return cred ? exchange(c, cred) : null;
}

export const storedEmail = () => get("localStorage", EMAIL_KEY);

export async function sendEmailLink(cfg, email) {
  const c = await connect(cfg);
  const to = cleanEmail(email);
  await c.fb.sendSignInLinkToEmail(c.auth, to, { url: linkTarget(location.origin), handleCodeInApp: true });
  put("localStorage", EMAIL_KEY, to);
}

// href: the address the link opened (onBoot keeps it). Throws if it isn't a sign-in link.
export async function finishEmailLink(cfg, href, email) {
  const link = emailLinkIn(href);
  if (!link) throw Object.assign(new Error("Not a sign-in link."), { code: "auth/invalid-action-code" });
  const c = await connect(cfg);
  const res = await exchange(c, await c.fb.signInWithEmailLink(c.auth, cleanEmail(email), link));
  put("localStorage", EMAIL_KEY, null);
  return res;
}

// Phone (only when data.auth.phone is on): send the SMS, then confirm(code).
export async function sendPhoneCode(cfg, e164, anchor) {
  const c = await connect(cfg);
  const verifier = new c.fb.RecaptchaVerifier(c.auth, anchor, { size: "invisible" });
  try {
    const confirmation = await c.fb.signInWithPhoneNumber(c.auth, e164, verifier);
    return { confirm: async (code) => exchange(c, await confirmation.confirm(String(code))) };
  } finally {
    try {
      verifier.clear();
    } catch {}
  }
}

// The name Google gave us, to prefill onboarding when the profile has none yet.
export const googleName = () => get("sessionStorage", NAME_KEY);
