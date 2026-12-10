// Feed posts: reading what the API sends, paging, likes, comments and time. Pure functions.
import { kindOf } from "../tribe/feed.js";

export const PAGE_SIZE = 20;

const lower = (s) => String(s || "").toLowerCase();
export const isPhotoPost = (p) => lower(p?.kind) === "photo";
export const isTripPost = (p) => lower(p?.kind) === "trip";
const isSocialKind = (p) => isPhotoPost(p) || isTripPost(p);

// A count from a number, a numeric string or a list.
function count(v) {
  if (Array.isArray(v)) return v.length;
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
}

// {url, thumb, w, h}, from the API's photo or a bare URL.
export function readPhoto(x) {
  if (!x) return null;
  if (typeof x === "string") return { id: null, url: x, thumb: x, w: 0, h: 0 };
  const url = x.url || x.src || x.thumb;
  if (!url) return null;
  return { id: x.id ?? null, url, thumb: x.thumb || url, w: +x.w || +x.width || 0, h: +x.h || +x.height || 0 };
}

export function readAuthor(p) {
  const a = p && typeof p.author === "object" && p.author ? p.author : null;
  return {
    username: a?.username || p?.username || null,
    name: a?.name || p?.host || a?.username || "Traveller",
    avatar: a?.avatar || null,
  };
}

// Any post the API sends (feed, community list or a single post), with every social field present.
export function readPost(p) {
  return {
    ...p,
    id: String(p.id),
    photos: (Array.isArray(p.photos) ? p.photos : []).map(readPhoto).filter(Boolean).slice(0, 6),
    likes: count(p.likes),
    liked: !!p.liked,
    comments: count(p.comments),
    author: readAuthor(p),
    visibility: p.visibility === "tribe" ? "tribe" : "city",
    mine: !!p.mine,
  };
}

// A page from /api/feed: {posts, cursor} (or a bare list, which is the last page).
export function readPage(resp) {
  if (Array.isArray(resp)) return { posts: resp.map(readPost), cursor: null };
  const list = resp?.posts || resp?.items || [];
  const cursor = resp?.cursor ?? resp?.next ?? resp?.next_cursor ?? null;
  return { posts: list.map(readPost), cursor: cursor ? String(cursor) : null };
}

export function feedPath({ scope = "city", city, cursor } = {}) {
  const q = new URLSearchParams();
  q.set("scope", scope === "tribe" ? "tribe" : "city");
  if (scope !== "tribe" && city) q.set("city", city);
  if (cursor) q.set("cursor", cursor);
  return "feed?" + q.toString();
}

// Append a page, keeping each post once (a post that moved between pages keeps its first place,
// with the newer copy's data).
export function mergePosts(prev, next) {
  const fresh = new Map(next.map((p) => [p.id, p]));
  const seen = new Set();
  const out = prev.map((p) => {
    seen.add(p.id);
    return fresh.get(p.id) || p;
  });
  for (const p of next) if (!seen.has(p.id)) (seen.add(p.id), out.push(p));
  return out;
}

// Day outs, buddies and rides that have passed drop out of the feed unless they are yours.
export function visiblePosts(posts, today) {
  return posts.filter((p) => isSocialKind(p) || !kindOf(p.kind).dated || !p.date || p.date >= today || p.mine);
}

// The feed's state: one list per scope and city, paged by cursor.
export const EMPTY_FEED = { key: null, posts: [], cursor: null, done: false, loading: false, error: null, loaded: false };

export function feedReducer(state, a) {
  switch (a.type) {
    case "reset":
      return a.state ? { ...a.state, key: a.key } : { ...EMPTY_FEED, key: a.key, loading: true };
    case "loading":
      return a.key !== state.key ? state : { ...state, loading: true, error: null };
    case "page": {
      if (a.key !== state.key) return state;
      const posts = a.replace ? a.posts : mergePosts(state.posts, a.posts);
      return { ...state, posts, cursor: a.cursor, done: !a.cursor, loading: false, error: null, loaded: true };
    }
    case "fail":
      return a.key !== state.key ? state : { ...state, loading: false, error: a.error };
    case "patch":
      return { ...state, posts: state.posts.map((p) => (p.id === a.id ? { ...p, ...(typeof a.patch === "function" ? a.patch(p) : a.patch) } : p)) };
    case "remove":
      return { ...state, posts: state.posts.filter((p) => p.id !== a.id) };
    case "prepend":
      return { ...state, posts: [a.post, ...state.posts.filter((p) => p.id !== a.post.id)] };
    default:
      return state;
  }
}

// Likes change on the screen straight away; the server's reply settles the count.
export function withLike(post, on) {
  if (!!post.liked === !!on) return post;
  return { ...post, liked: !!on, likes: Math.max(0, (post.likes || 0) + (on ? 1 : -1)) };
}
export function settleLike(post, reply) {
  if (!reply || typeof reply !== "object") return post;
  const out = { ...post };
  if (Number.isFinite(reply.likes)) out.likes = Math.max(0, reply.likes);
  if (typeof reply.liked === "boolean") out.liked = reply.liked;
  return out;
}
// The latest tap per post wins: a slow reply to an earlier tap is ignored.
export function likeTracker() {
  const seq = new Map();
  return {
    tap(id) {
      const n = (seq.get(id) || 0) + 1;
      seq.set(id, n);
      return n;
    },
    isLatest: (id, n) => seq.get(id) === n,
  };
}

// When a post or comment was made, in ms. Accepts epoch seconds or ms, or an ISO string.
export function postedAt(x) {
  const v = x?.at ?? x?.created_at ?? x?.created ?? x?.posted_at ?? null;
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v < 1e12 ? v * 1000 : v;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const dateText = (ms, now, month, tz) => {
  const o = { day: "numeric", month, timeZone: tz };
  if (new Date(ms).getUTCFullYear() !== new Date(now).getUTCFullYear()) o.year = "numeric";
  return new Date(ms).toLocaleDateString("en-GB", o);
};
// "now", "5m", "3h", "2d", then "12 Nov" (and the year when it isn't this one).
export function timeAgo(ms, now = Date.now(), tz) {
  if (!ms) return "";
  const d = Math.max(0, now - ms);
  if (d < 45000) return "now";
  if (d < HOUR) return `${Math.max(1, Math.round(d / MIN))}m`;
  if (d < DAY) return `${Math.floor(d / HOUR)}h`;
  if (d < 7 * DAY) return `${Math.floor(d / DAY)}d`;
  return dateText(ms, now, "short", tz);
}
// "Just now", "5 minutes ago", "Yesterday", "3 days ago", "12 November".
export function timeAgoLong(ms, now = Date.now(), tz) {
  if (!ms) return "";
  const d = Math.max(0, now - ms);
  const n = (v, unit) => `${v} ${unit}${v === 1 ? "" : "s"} ago`;
  if (d < 45000) return "Just now";
  if (d < HOUR) return n(Math.max(1, Math.round(d / MIN)), "minute");
  if (d < DAY) return n(Math.floor(d / HOUR), "hour");
  if (d < 2 * DAY) return "Yesterday";
  if (d < 7 * DAY) return n(Math.floor(d / DAY), "day");
  return dateText(ms, now, "long", tz);
}

// Comments.
export function readComment(c) {
  return { ...c, id: String(c.id), text: String(c.text || ""), author: readAuthor(c), mine: !!c.mine };
}
// You can delete your own comments, and any comment on your own post.
export function canDelete(comment, post, me) {
  if (typeof comment.can_delete === "boolean") return comment.can_delete;
  if (comment.mine || post?.mine) return true;
  return !!(me && comment.author?.username && comment.author.username === me);
}
// GET /api/posts/{id}: {post, comments}, or the post with its comments inside.
export function readPostReply(resp) {
  const raw = resp?.post && typeof resp.post === "object" ? resp.post : resp || {};
  const list = Array.isArray(resp?.comments) ? resp.comments : Array.isArray(raw.comments) ? raw.comments : [];
  const comments = list.map(readComment);
  const post = readPost({ ...raw, comments: Array.isArray(raw.comments) ? raw.comments.length : raw.comments });
  post.comments = Math.max(post.comments, comments.length);
  return { post, comments };
}

export const postUrl = (origin, id) => `${origin}/#post/${encodeURIComponent(id)}`;

// The trip a "trip" post carries: city, days, the first stops, a cover.
export function tripSnapshot(post, places = {}) {
  const t = post.trip && typeof post.trip === "object" ? post.trip : post.snapshot || {};
  const byDay = Array.isArray(t.days) ? t.days : null;
  const raw = Array.isArray(t.stops) ? t.stops : byDay ? byDay.flat() : [];
  const stops = raw
    .map((s) => (typeof s === "string" ? places[s]?.name || s : s?.name || places[s?.id]?.name || null))
    .filter(Boolean);
  const days = byDay ? byDay.length : count(t.days ?? t.duration);
  const cover = readPhoto(t.cover) || post.photos?.[0] || null;
  return {
    id: t.id ?? t.trip_id ?? null,
    city: t.city || post.city || "",
    title: t.title || "",
    days: Math.max(days, 0),
    stops,
    stopCount: Math.max(count(t.stop_count ?? t.stopCount), stops.length),
    pace: t.pace || null,
    interests: Array.isArray(t.interests) ? t.interests : [],
    cover,
  };
}

// Your own trip behind a trip post, for "Open your trip". The snapshot may not carry the trip's
// id (it's public), so on your own post match by city, title and length, and only if one fits.
export function ownTrip(snap, post, trips = []) {
  const list = Array.isArray(trips) ? trips : [];
  if (snap.id) return list.find((x) => x.id === snap.id) || null;
  if (!post?.mine) return null;
  const fits = list.filter((x) => x.city === snap.city && (x.title || "") === snap.title && +x.duration === snap.days);
  return fits.length === 1 ? fits[0] : null;
}

// The quiet line under the author's name: where, and what kind of post.
export function postContext(post, places = {}) {
  const place = post.place && places[post.place];
  if (isPhotoPost(post)) return [place?.name, post.city].filter(Boolean).join(", ");
  if (isTripPost(post)) {
    const t = tripSnapshot(post, places);
    return t.days ? `Shared a ${t.days}-day trip` : "Shared a trip";
  }
  const kind = kindOf(post.kind);
  return [post.kind === "Safety report" ? "Safety note" : kind.label, post.city].filter(Boolean).join(" · ");
}
