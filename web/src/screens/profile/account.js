// The account side of the profile: what Edit profile starts from, what changed, covers,
// languages, privacy wording and the stats on the traveller card. Pure.

export const BIO_MAX = 160;
export const LANGUAGES_MAX = 6;

// Indian languages first (by speakers), then the ones travellers most often add.
export const LANGUAGES = [
  "English", "Hindi", "Bengali", "Marathi", "Telugu", "Tamil", "Gujarati", "Kannada", "Malayalam", "Odia",
  "Punjabi", "Urdu", "Assamese", "Konkani", "French", "German", "Spanish", "Japanese",
];

// Characters left in the bio (by code point, so an emoji counts once).
export const bioLeft = (text) => BIO_MAX - [...String(text || "")].length;

export const PRIVACY_LEVELS = ["everyone", "tribe", "nobody"];
export const PRIVACY_OPTIONS = [
  { value: "everyone", label: "Everyone" },
  { value: "tribe", label: "My tribe" },
  { value: "nobody", label: "No one" },
];
const level = (v, fallback) => (PRIVACY_LEVELS.includes(v) ? v : fallback);
export function privacyOf(account) {
  const p = account?.privacy || {};
  return { discoverable: level(p.discoverable, "everyone"), add_to_trips: level(p.add_to_trips, "everyone") };
}
// One plain sentence per setting, for under the switch.
export function privacyHelp(key, value) {
  if (key === "discoverable")
    return {
      everyone: "Anyone on TripTribe can find you by name or @username.",
      tribe: "Only people already in your tribe can find you in search.",
      nobody: "You won't show up in search. People can still open your profile link.",
    }[value];
  return {
    everyone: "Anyone can add you to a trip. You still choose whether to join.",
    tribe: "Only your tribe can add you to trips. You still choose whether to join.",
    nobody: "No one can add you to trips. Invite links still work.",
  }[value];
}
// "Found by everyone · Added to trips by your tribe": the settings row's summary.
export function privacySummary(privacy) {
  const who = { everyone: "everyone", tribe: "your tribe", nobody: "no one" };
  return `Found by ${who[privacy.discoverable]} · Added to trips by ${who[privacy.add_to_trips]}`;
}

export const PROVIDERS = { google: "Google", email: "Email link", phone: "Phone", dev: "Test sign-in" };

// The city whose photo is the cover: the chosen one, else home, else the next trip, else Udaipur.
export function coverCity(account, data) {
  if (account?.cover) return account.cover;
  if (data?.home) return data.home;
  const trip = (data?.trips || []).find((t) => t?.city);
  return trip?.city || "Udaipur";
}

// The fields Edit profile works on, from /api/home.
export function profileDraft(data) {
  const a = data?.account || {};
  return {
    name: data?.name && data.name !== "Traveller" ? data.name : "",
    username: a.username || "",
    bio: a.bio || "",
    languages: Array.isArray(a.languages) ? [...a.languages] : [],
    cover: a.cover || null,
    privacy: privacyOf(a),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Only what changed, as POST /api/profile takes it. Text is trimmed; an empty name is never sent.
export function profileChanges(before, after) {
  const out = {};
  const name = String(after.name || "").trim();
  if (name && name !== before.name) out.name = name;
  if (after.username && after.username !== before.username) out.username = after.username;
  const bio = String(after.bio || "").trim();
  if (bio !== String(before.bio || "").trim()) out.bio = bio;
  if (!same(after.languages, before.languages)) out.languages = [...after.languages];
  if (after.cover && after.cover !== before.cover) out.cover = after.cover;
  if (!same(after.privacy, before.privacy)) out.privacy = { ...after.privacy };
  return out;
}

// Toggle a language, keeping the order people picked them in, up to the limit.
export function toggleLanguage(list, lang) {
  if (list.includes(lang)) return list.filter((l) => l !== lang);
  if (list.length >= LANGUAGES_MAX) return list;
  return [...list, lang];
}
// "English, Hindi and Kannada"
export function languageLine(list = []) {
  if (!list.length) return "";
  if (list.length === 1) return list[0];
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

// The three figures on the card's stub. `counts` comes from GET /api/users/<you> when it's there.
export function cardStats({ trips = [], counts = null } = {}) {
  return [
    { key: "trips", label: "Trips", value: counts?.trips ?? trips.length },
    { key: "tribe", label: "Tribe", value: counts?.tribe ?? null },
    { key: "posts", label: "Posts", value: counts?.posts ?? null },
  ];
}
