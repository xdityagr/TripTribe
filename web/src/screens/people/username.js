// Usernames, as people type and see them. The server has the final say (uniqueness and the
// reserved list); this only explains the format before asking it. Pure.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;

// What someone typed -> the username it means: no leading @, no spaces, lower case.
export function normalizeUsername(input) {
  return String(input ?? "")
    .trim()
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

// null when the format is fine, otherwise one plain sentence saying what to change.
export function usernameProblem(u) {
  const name = String(u ?? "");
  if (!name) return "Pick a username.";
  if (/[^a-z0-9._]/.test(name)) return "Use only letters, numbers, dots and underscores.";
  if (name.length < USERNAME_MIN) return `Use at least ${USERNAME_MIN} characters.`;
  if (name.length > USERNAME_MAX) return `Use at most ${USERNAME_MAX} characters.`;
  if (name.startsWith(".") || name.endsWith(".")) return "A username can't start or end with a dot.";
  return null;
}

// "@aanya.s", or "" when there's no username.
export const handle = (u) => (u ? "@" + u : "");

// The shareable profile link, the same one the QR code holds.
export function profileLink(origin, username) {
  if (!username) return null;
  return `${String(origin || "").replace(/\/+$/, "")}/#user/${encodeURIComponent(username)}`;
}

// A search box value -> the query to send ("@Aan " -> "aan"). Names keep their case and spaces.
export function searchQuery(input) {
  return String(input ?? "").trim().replace(/^@+/, "").replace(/\s+/g, " ");
}
export const canSearch = (input) => searchQuery(input).length >= 2;

const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// A few usernames built from a name, for when the one you wanted is taken.
export function usernameIdeas(name, taken = "") {
  const words = fold(name).split(" ").filter(Boolean);
  if (!words.length) return [];
  const [first, ...rest] = words;
  const last = rest[rest.length - 1] || "";
  const raw = [
    last && `${first}.${last}`,
    last && `${first}${last}`,
    last && `${first}_${last[0]}`,
    `${first}.travels`,
    `${first}${last ? last[0] : ""}${new Date().getFullYear() % 100}`,
    `the.${first}`,
  ];
  const out = [];
  for (const r of raw) {
    if (!r) continue;
    const u = r.slice(0, USERNAME_MAX).replace(/\.+$/, "");
    if (u !== taken && !usernameProblem(u) && !out.includes(u)) out.push(u);
  }
  return out.slice(0, 3);
}
