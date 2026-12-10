// Pure pieces of onboarding (tested in logic.test.js).

// The questions, in order. Accounts also pick a username and, if they like, a photo.
// Someone who already has a home and a style (a guest who just signed up) skips those.
export function stepsFor(data) {
  if (!data?.account) return ["name", "home", "style"];
  const settled = !!(data.home && data.style?.name);
  return settled ? ["name", "username", "photo"] : ["name", "username", "photo", "home", "style"];
}

const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// What the username field keeps as you type: lower case, no "@", spaces become dots.
export function cleanUsername(raw) {
  return fold(raw)
    .replace(/^@+/, "")
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9._]/g, "")
    .slice(0, 20);
}

// A few names the server refuses anyway; checking here saves a round trip.
const RESERVED = ["admin", "administrator", "triptribe", "tribe", "support", "help", "root", "api", "www", "settings",
  "profile", "welcome", "onboarding", "people", "activity", "null", "undefined", "me", "you", "official", "staff"];

// Why a username can't be used, or null if it can (as far as we can tell here).
export function usernameIssue(u) {
  if (!u) return "Pick a username.";
  if (/[^a-z0-9._]/.test(u)) return "Only letters, numbers, dots and underscores.";
  if (u.length < 3) return "At least 3 characters.";
  if (u.length > 20) return "20 characters at most.";
  if (u.startsWith(".") || u.endsWith(".")) return "It can't start or end with a dot.";
  if (RESERVED.includes(u)) return "That one is reserved. Try another.";
  return null;
}

const digitsFor = (s) => 10 + ([...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 90);

// Usernames to offer, best first, all valid: aanya.rao, aanyarao, aanya, aanya.blr, …
export function usernameIdeas(name, code = "") {
  const parts = fold(name).split(/[^a-z0-9]+/).filter(Boolean);
  const first = parts[0] || "traveller";
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  const city = fold(code).replace(/[^a-z]/g, "").slice(0, 3);
  const out = [];
  const add = (u) => {
    const v = u.slice(0, 20).replace(/^[._]+|[._]+$/g, "");
    if (!usernameIssue(v) && !out.includes(v)) out.push(v);
  };
  if (last) {
    add(`${first}.${last}`);
    add(`${first}${last}`);
    add(`${first}_${last}`);
  }
  add(first);
  if (city) add(`${first}.${city}`);
  if (last) add(`${first}.${last[0]}`);
  add(`${first}.travels`);
  add(`${first}${digitsFor(fold(name) || first)}`);
  add(`${first}.${digitsFor(city + first)}`);
  return out;
}

const mrz = (s) => fold(s).toUpperCase().replace(/[^A-Z0-9]+/g, "<").replace(/^<+|<+$/g, "");
const pad = (s, n) => (s + "<".repeat(n)).slice(0, n);

// The machine-readable lines along the foot of the traveller card.
export function passportLines({ name, code, username, guest = !username, year }) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  const given = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] || "";
  const sur = parts.length > 1 ? parts[parts.length - 1] : "";
  const l1 = `TT<${mrz(code) || "<<<"}<${mrz(sur)}<<${mrz(given)}`;
  const id = username ? mrz(username.replace(/\./g, " ")) : guest ? "GUEST" : "";
  const l2 = pad(id, 30) + String(year || "").slice(-4);
  return [pad(l1, 34), pad(l2, 34)];
}

// Three-letter code for a home city: its airport when known, else its first letters.
export const homeCode = (city) => (city ? city.code || fold(city.name).replace(/[^a-z]/g, "").slice(0, 3).toUpperCase() : "");
