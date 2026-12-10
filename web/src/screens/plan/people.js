// Who is travelling: group, head count and the members list sent to the API.

export const GROUPS = [
  { value: "Solo", icon: "solo", sub: "Just me" },
  { value: "Couple", icon: "couple", sub: "Two of us" },
  { value: "Friends", icon: "tribe", sub: "3 or more" },
  { value: "Family", icon: "family", sub: "With kids" },
];
export const MAX_PEOPLE = 15;
const NAME_MAX = 40;
const clampCount = (n) => Math.max(1, Math.min(MAX_PEOPLE, Math.round(n) || 1));

export const organiserName = (data) => (data?.name || "").trim() || "You";

export const groupFor = (count) => (count <= 1 ? "Solo" : count === 2 ? "Couple" : "Friends");

// names: { index: "Name" } for travellers 2..n (index 1 is "Friend 2").
// Always returns `count` distinct names; the backend rejects duplicates.
export function members(organiser, count, names = {}) {
  const list = [organiser];
  const seen = new Set([organiser.toLowerCase()]);
  for (let i = 1; i < clampCount(count); i++) {
    let name = (names[i] || "").trim().slice(0, NAME_MAX) || `Friend ${i + 1}`;
    for (let n = 2; seen.has(name.toLowerCase()); n++) name = `${(names[i] || "").trim() || "Friend"} ${n}`;
    seen.add(name.toLowerCase());
    list.push(name);
  }
  return list;
}

// "" when the name is fine (an empty name goes back to the default).
export function nameProblem(list, index, value) {
  const v = value.trim();
  if (!v) return "";
  if (v.length > NAME_MAX) return "Keep names under 40 letters.";
  const clash = list.find((n, i) => i !== index && n.toLowerCase() === v.toLowerCase());
  return clash ? `${clash} is already on the trip.` : "";
}

export function setGroup({ count }, group) {
  if (group === "Solo") return { group, count: 1 };
  if (group === "Couple") return { group, count: 2 };
  return { group, count: Math.max(3, count) };
}

export function setCount({ group }, next) {
  const count = clampCount(next);
  if (count === 1) return { group: "Solo", count };
  if (!group || group === "Solo" || (group === "Couple" && count > 2)) return { group: groupFor(count), count };
  return { group, count };
}

export function keepNames(names, count) {
  const out = {};
  for (const [k, v] of Object.entries(names || {})) if (+k < count && v) out[k] = v;
  return out;
}

export function whoLabel(group, count) {
  if (!group) return "";
  if (group === "Solo") return "Just you";
  if (group === "Couple") return "Two of you";
  if (group === "Family") return `Family of ${count}`;
  return `${count} friends`;
}
