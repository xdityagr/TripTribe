// How you're connected to someone, what the button says, and how lists change when you act. Pure.
// relation: "self" | "tribe" | "requested" (you asked) | "incoming" (they asked) | "none"

export const RELATIONS = ["self", "tribe", "requested", "incoming", "none"];
export const relationOf = (r) => (RELATIONS.includes(r) ? r : "none");

// The action button for a person. `op` is the POST /api/tribe op it sends (null = no direct op).
const BUTTONS = {
  none: { label: "Add to tribe", short: "Add", op: "request", icon: "plus", tone: "primary" },
  requested: { label: "Requested", short: "Requested", op: "cancel", icon: "clock", tone: "quiet" },
  incoming: { label: "Accept", short: "Accept", op: "accept", icon: "check", tone: "primary" },
  tribe: { label: "In your tribe", short: "Tribe", op: null, icon: "check", tone: "done" },
  self: { label: "Edit profile", short: "You", op: null, icon: null, tone: "self" },
};
export const relationButton = (relation) => BUTTONS[relationOf(relation)];

// One small line under a name: what the connection is.
const NOTES = {
  tribe: "In your tribe",
  requested: "Request sent",
  incoming: "Wants you in their tribe",
  self: "You",
  none: null,
};
export const relationNote = (relation) => NOTES[relationOf(relation)];

// After a tribe op succeeds, the new relation.
const AFTER = { request: "requested", cancel: "none", accept: "tribe", decline: "none", remove: "none" };
export function relationAfter(relation, op) {
  return AFTER[op] || relationOf(relation);
}

// Toast after an op, using the person's first name.
export function opMessage(op, name = "") {
  const first = String(name).trim().split(/\s+/)[0] || "them";
  return {
    request: `Request sent to ${first}`,
    cancel: "Request cancelled",
    accept: `${first} is in your tribe`,
    decline: "Request declined",
    remove: `${first} is no longer in your tribe`,
  }[op] || "Done";
}

// "@kiran · Jaipur" (skips whatever is missing).
export function personLine(p) {
  return [p?.username && "@" + p.username, p?.home].filter(Boolean).join(" · ");
}

// A suggestion's line: "@sana · 2 trips together" when the server counts shared trips.
export function sharedLine(p) {
  const n = Number(p?.trips) || 0;
  if (!n) return personLine(p);
  return [p?.username && "@" + p.username, n === 1 ? "1 trip together" : n + " trips together"].filter(Boolean).join(" · ");
}

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const ORDER = { tribe: 0, incoming: 1, requested: 2, none: 3, self: 4 };

// Search results, best match first: exact username, username prefix, name prefix, a word of
// the name, then anything else. Ties go to people you know, then by name.
export function rankPeople(list = [], query = "") {
  const q = fold(query).replace(/^@+/, "");
  const score = (p) => {
    const u = fold(p.username), n = fold(p.name);
    if (!q) return 5;
    if (u === q) return 0;
    if (u.startsWith(q)) return 1;
    if (n.startsWith(q)) return 2;
    if (n.split(/\s+/).some((w) => w.startsWith(q))) return 3;
    if (u.includes(q) || n.includes(q)) return 4;
    return 5;
  };
  return list
    .filter((p) => p && p.username)
    .map((p, i) => ({ p, s: score(p), r: ORDER[relationOf(p.relation)], i }))
    .sort((a, b) => a.s - b.s || a.r - b.r || fold(a.p.name).localeCompare(fold(b.p.name)) || a.i - b.i)
    .map((x) => x.p);
}

const arr = (v) => (Array.isArray(v) ? v.filter((p) => p && p.username) : []);
const without = (list, username) => list.filter((p) => p.username !== username);

// GET /api/tribe -> four clean lists. Suggestions never repeat someone already in another list.
export function tribeLists(raw) {
  const members = arr(raw?.members).map((p) => ({ ...p, relation: "tribe" }));
  const incoming = arr(raw?.incoming).map((p) => ({ ...p, relation: "incoming" }));
  const outgoing = arr(raw?.outgoing).map((p) => ({ ...p, relation: "requested" }));
  const known = new Set([...members, ...incoming, ...outgoing].map((p) => p.username));
  const suggested = arr(raw?.suggested)
    .filter((p) => !known.has(p.username))
    .map((p) => ({ ...p, relation: relationOf(p.relation) === "self" ? "none" : relationOf(p.relation) }));
  return { members, incoming, outgoing, suggested };
}

// The lists after an op on `person`, so the screen updates before the server answers.
export function applyTribeOp(lists, person, op) {
  const u = person.username;
  const next = {
    members: without(lists.members, u),
    incoming: without(lists.incoming, u),
    outgoing: without(lists.outgoing, u),
    suggested: without(lists.suggested, u),
  };
  const relation = relationAfter(person.relation, op);
  const p = { ...person, relation };
  if (relation === "tribe") next.members = [p, ...next.members];
  else if (relation === "requested") next.outgoing = [p, ...next.outgoing];
  else if (op === "cancel" || op === "remove") {
    // Someone you cancelled or removed stays suggestable if they were before.
    if (lists.suggested.some((s) => s.username === u)) next.suggested = lists.suggested.map((s) => (s.username === u ? p : s));
  }
  return next;
}
