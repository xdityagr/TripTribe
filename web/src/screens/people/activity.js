// Activity items: what each kind says, where it opens, which inline actions it has, and how
// the list is grouped. GET /api/activity -> [{id, kind, actor{username,name,avatar}, target, at, read}]. Pure.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// `at` may be ISO text, epoch seconds or epoch milliseconds.
export function toMs(at) {
  if (at == null || at === "") return NaN;
  if (typeof at === "number") return at < 1e12 ? at * 1000 : at;
  if (/^\d+(\.\d+)?$/.test(String(at))) return toMs(Number(at));
  return Date.parse(at);
}

// "now", "5m", "3h", "2d", then "12 Dec" (and the year once it's not this year).
export function timeAgo(at, now = Date.now()) {
  const t = toMs(at);
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  const d = new Date(t), n = new Date(now);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === n.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

const obj = (v) => (v && typeof v === "object" ? v : {});
const idOf = (v) => (v && typeof v === "object" ? v.id : v) ?? null;

// The target's fields under the names the screens use, whatever shape the server sent. The server
// nests a trip as {id, title, city, date, duration} (id only once you're on it), gives an invite's
// `status`, and a tribe request's current `relation`.
export function targetOf(item) {
  const t = obj(item?.target);
  const trip = obj(t.trip);
  const tripId = t.trip && typeof t.trip === "object" ? trip.id ?? null : t.trip ?? null;
  return {
    post: t.post ?? (["like", "comment", "join_request", "join_accept"].includes(item?.kind) ? idOf(item?.target) : null),
    trip: tripId ?? (["trip_invite", "trip_accept"].includes(item?.kind) && !t.invite ? t.id ?? null : null),
    invite: t.invite ?? item?.invite ?? (item?.kind === "trip_invite" ? t.id ?? idOf(item?.target) : null),
    city: t.city || trip.city || null,
    title: t.title || trip.title || null,
    date: t.date || trip.date || null,
    duration: t.duration || trip.duration || null,
    text: t.text || (typeof t.comment === "string" ? t.comment : null) || null,
    thumb: t.thumb || t.photo || null,
    status: t.status || null,
    relation: t.relation || null,
  };
}

// Whether a request or invite has been answered: "accepted" | "declined" | null (still open).
export function activityState(item) {
  if (item?.state === "accepted" || item?.state === "declined") return item.state;
  const t = targetOf(item);
  if (item?.kind === "trip_invite" && (t.status === "accepted" || t.status === "declined")) return t.status;
  if (item?.kind === "tribe_request" && t.relation === "tribe") return "accepted";
  return null;
}

const KINDS = {
  tribe_request: { icon: "tribe", say: () => "wants you in their tribe." },
  tribe_accept: { icon: "check", say: () => "is now in your tribe." },
  trip_invite: { icon: "plane", say: (t) => (t.city ? `invited you on a trip to ${t.city}.` : "invited you on a trip.") },
  trip_accept: { icon: "trips", say: (t) => (t.city ? `joined your ${t.city} trip.` : "joined your trip.") },
  like: { icon: "heartf", say: () => "liked your post." },
  comment: { icon: "comment", say: (t) => (t.text ? `commented: “${clip(t.text, 80)}”` : "commented on your post.") },
  join_request: { icon: "ticket2", say: (t) => (t.title ? `asked to join ${t.title}.` : "asked to join your day out.") },
  join_accept: { icon: "ticket2", say: (t) => (t.title ? `saved you a seat on ${t.title}.` : "said yes to your request to join.") },
};
export const KNOWN_KINDS = Object.keys(KINDS);

function clip(s, n) {
  const str = String(s).trim().replace(/\s+/g, " ");
  return str.length > n ? str.slice(0, n - 1).trimEnd() + "…" : str;
}

// The sentence after the actor's name, and the small badge icon on their avatar.
export function activityText(item) {
  const k = KINDS[item?.kind];
  return k ? k.say(targetOf(item)) : "has an update for you.";
}
export const activityIcon = (item) => KINDS[item?.kind]?.icon || "bell";

// Inline actions: "tribe" (accept or decline a request), "invite" (join or decline a trip),
// or null. Answered ones (state accepted/declined) have none.
export function activityActions(item) {
  if (activityState(item)) return null;
  if (item?.kind === "tribe_request") {
    const rel = targetOf(item).relation;
    return !rel || rel === "incoming" ? "tribe" : null;
  }
  if (item?.kind === "trip_invite" && targetOf(item).invite) return "invite";
  return null;
}

// Where tapping the row goes.
export function activityRoute(item) {
  const t = targetOf(item);
  const who = item?.actor?.username;
  switch (item?.kind) {
    case "like":
    case "comment":
    case "join_request":
    case "join_accept":
      return t.post ? `post/${t.post}` : "community";
    case "trip_accept":
      return t.trip ? `trip/${t.trip}/people` : "trips";
    case "trip_invite":
      return activityState(item) === "accepted" && t.trip ? `trip/${t.trip}` : who ? `user/${who}` : null;
    default:
      return who ? `user/${who}` : null;
  }
}

// "New" (unread) then "Earlier", newest first in each; empty groups are left out.
export function groupActivity(items = []) {
  const list = (Array.isArray(items) ? items : []).filter((x) => x && x.id != null);
  const byTime = (a, b) => (toMs(b.at) || 0) - (toMs(a.at) || 0);
  const fresh = list.filter((x) => !x.read).sort(byTime);
  const seen = list.filter((x) => x.read).sort(byTime);
  return [
    { key: "new", title: "New", items: fresh },
    { key: "earlier", title: "Earlier", items: seen },
  ].filter((g) => g.items.length);
}

export const unreadCount = (items = []) => (Array.isArray(items) ? items.filter((x) => x && !x.read).length : 0);
