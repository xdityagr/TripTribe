// Trip invites by @username: the pending list and what the Invite button says for each person. Pure.
// The trip may carry `invites` ([{id, username, name, avatar, status, at}]) and `people` (accounts on it).

export const INVITE_STATUS = {
  pending: { label: "Invited", note: "Waiting for an answer" },
  accepted: { label: "Joined", note: "On the trip" },
  declined: { label: "Declined", note: "Said not this time" },
};
const status = (s) => (s === "accepted" || s === "declined" ? s : "pending");
const ms = (at) => {
  if (typeof at === "number") return at < 1e12 ? at * 1000 : at;
  const t = Date.parse(at || "");
  return Number.isFinite(t) ? t : 0;
};

// Server invites plus ones sent from this screen, one per person, waiting ones first, newest first.
export function inviteRows(trip, sent = []) {
  const raw = Array.isArray(trip?.invites) ? trip.invites : [];
  const byUser = new Map();
  for (const x of sent) if (x?.username) byUser.set(x.username, { ...x, status: status(x.status) });
  for (const x of raw) {
    const u = x?.username || x?.user?.username;
    if (!u) continue;
    byUser.set(u, {
      id: x.id ?? null,
      username: u,
      name: x.name || x.user?.name || u,
      avatar: x.avatar || x.user?.avatar || null,
      status: status(x.status),
      at: x.at ?? x.created ?? null,
    });
  }
  const rank = { pending: 0, accepted: 1, declined: 2 };
  return [...byUser.values()].sort((a, b) => rank[a.status] - rank[b.status] || ms(b.at) - ms(a.at));
}

// Accounts already on the trip, by username.
export function onTrip(trip) {
  const people = Array.isArray(trip?.people) ? trip.people : [];
  return new Set(people.map((p) => (typeof p === "string" ? p : p?.username)).filter(Boolean));
}

// For a person in the add sheet: "invite" | "pending" | "joined" | "declined" | "self".
export function inviteState(person, rows, trip, me) {
  const u = person?.username;
  if (!u) return "invite";
  if (me && u === me) return "self";
  if (onTrip(trip).has(u)) return "joined";
  const row = rows.find((r) => r.username === u);
  if (!row) return "invite";
  return row.status === "accepted" ? "joined" : row.status;
}

// "2 waiting · 1 joined"
export function inviteSummary(rows) {
  const waiting = rows.filter((r) => r.status === "pending").length;
  const joined = rows.filter((r) => r.status === "accepted").length;
  return [waiting && `${waiting} waiting`, joined && `${joined} joined`].filter(Boolean).join(" · ");
}

// The line under an invite: "@maya · sent 2h ago", "@dev · said not this time". The stamp beside it
// already says Waiting, so this stays short.
export function inviteLine(row, now = Date.now()) {
  const st = status(row?.status);
  const parts = [row?.username ? "@" + row.username : ""];
  if (st === "declined") parts.push("said not this time");
  else if (st === "accepted") parts.push("on the trip");
  else {
    const t = ms(row?.at);
    if (!t) parts.push("");
    else {
      const mins = Math.max(0, Math.floor((now - t) / 60000));
      if (mins < 1) parts.push("sent just now");
      else if (mins < 60) parts.push(`sent ${mins}m ago`);
      else if (mins < 60 * 24) parts.push(`sent ${Math.floor(mins / 60)}h ago`);
      else if (mins < 60 * 24 * 7) parts.push(`sent ${Math.floor(mins / 1440)}d ago`);
      else parts.push("sent " + new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" }));
    }
  }
  return parts.filter(Boolean).join(" · ");
}
