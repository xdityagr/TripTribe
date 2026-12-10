// Tribe feed and composer logic. Pure functions, no React.

export const KINDS = [
  { kind: "Join a day", label: "Join a day", blurb: "Invite people to a day out", icon: "cal", joinable: true, dated: true },
  { kind: "Hidden gem", label: "Hidden gem", blurb: "A place most people walk past", icon: "spark", needsPlace: true },
  { kind: "Travel story", label: "Travel story", blurb: "Something worth telling", icon: "scroll" },
  { kind: "Buddy", label: "Find a buddy", blurb: "Company for part of a trip", icon: "duo", joinable: true, dated: true },
  { kind: "Carpool", label: "Carpool", blurb: "Spare seats on a route", icon: "car", joinable: true, dated: true },
  { kind: "Safety report", label: "Safety note", blurb: "Seen by a reviewer first", icon: "info" },
];
export const kindOf = (kind) => KINDS.find((k) => k.kind === kind) || KINDS[0];

const SECTIONS = [
  { key: "join", title: "Join a day", sub: "Travellers with a spare seat in their plans", kinds: ["Join a day"] },
  { key: "stories", title: "Hidden gems & stories", sub: "Found by people who were there", kinds: ["Hidden gem", "Travel story"] },
  { key: "company", title: "Buddies & rides", sub: "Company and shared seats", kinds: ["Buddy", "Carpool"] },
  { key: "safety", title: "Your safety notes", sub: "Only you see these until they are reviewed", kinds: ["Safety report"] },
];

// Feed sections, empty ones dropped. Dated posts that have passed are hidden unless they are yours;
// upcoming ones are soonest first.
export function sections(posts, today) {
  const live = (posts || []).filter((p) => !kindOf(p.kind).dated || p.date >= today || p.mine);
  return SECTIONS.map((s) => {
    let list = live.filter((p) => s.kinds.includes(p.kind));
    if (s.key === "join" || s.key === "company") list = [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return { ...s, posts: list };
  }).filter((s) => s.posts.length);
}

const D = (iso) => new Date(iso + "T00:00:00Z");
const fmt = (iso, o) => D(iso).toLocaleDateString("en-GB", { timeZone: "UTC", ...o });

export const monthLabel = (iso) => fmt(iso, { month: "short", year: "numeric" }); // "Dec 2026"
export function dateBlock(iso) {
  return {
    mon: fmt(iso, { month: "short" }).toUpperCase(),
    day: String(+iso.slice(8, 10)),
    wd: fmt(iso, { weekday: "short" }),
  };
}

export const accepted = (post) => (post.applicants || []).filter((a) => a.status === "Accepted").length;
export const pending = (post) => (post.applicants || []).filter((a) => a.status === "Requested");

// The join button's state for someone else's post.
export function joinState(post) {
  if (post.status === "Accepted") return { label: "You're in", done: true, tone: "ok" };
  if (post.status === "Declined") return { label: "Not this time", done: true, tone: "mute" };
  if (post.status === "Requested") return { label: "Requested", done: true, tone: "wait" };
  return { label: post.kind === "Carpool" ? "Ask for a seat" : "Join", done: false };
}

// A Tribe post that can stand as the local tip on a place page: the newest gem or story about it.
export function tipFor(posts, placeId) {
  return (posts || []).find((p) => p.place === placeId && (p.kind === "Hidden gem" || p.kind === "Travel story")) || null;
}

// Composer steps for a kind.
export function steps(kind) {
  return ["kind", kindOf(kind).dated ? "when" : "where", "details", "review"];
}

export function draftErrors(d) {
  const e = {};
  if (!d.title?.trim()) e.title = "Give it a short title.";
  else if (d.title.trim().length > 100) e.title = "Keep the title under 100 characters.";
  if (!d.text?.trim()) e.text = "Add a few words.";
  else if (d.text.trim().length > 1000) e.text = "Keep it under 1,000 characters.";
  if (kindOf(d.kind).needsPlace && !d.place) e.place = "Pick the place.";
  if (kindOf(d.kind).dated && !d.date) e.date = "Pick a day.";
  return e;
}

export function payload(d, today) {
  const k = kindOf(d.kind);
  const body = {
    city: d.city, kind: d.kind, title: d.title.trim(), text: d.text.trim(),
    date: k.dated ? d.date : today, capacity: k.joinable ? d.capacity : 1,
  };
  if (d.place) body.place = d.place;
  return body;
}

// The city the Tribe opens on: the last one picked, your home city if we cover it,
// the city of your next trip, or the first city.
export function defaultCity(cities, { last, home, trips = [], today } = {}) {
  if (last && cities.includes(last)) return last;
  if (home && cities.includes(home)) return home;
  const next = [...trips].filter((t) => t.date && t.date >= today && cities.includes(t.city))
    .sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  return next ? next.city : cities[0];
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// How many people a joinable post is for. Owners also see how many they've accepted.
export function spacesLabel(post) {
  const unit = post.kind === "Carpool" ? ["seat", "seats"] : ["place", "places"];
  if (post.mine) {
    const taken = accepted(post);
    return taken ? `${taken} of ${plural(post.capacity, ...unit)} taken` : plural(post.capacity, ...unit);
  }
  return post.kind === "Buddy" ? `Looking for ${post.capacity}` : plural(post.capacity, ...unit);
}

// Placeholder lines for the composer, per kind.
export const PROMPTS = {
  "Join a day": { title: "Sunrise walk to the ghats", text: "Where you'll go, when you'll meet and what to bring." },
  "Hidden gem": { title: "The rooftop nobody climbs", text: "What makes it worth the detour, and when to go." },
  "Travel story": { title: "The evening the lake turned gold", text: "What happened, and what you'd tell a friend." },
  Buddy: { title: "Company for the old city on Saturday", text: "Your plans, your pace, and who you'd like to meet." },
  Carpool: { title: "Two seats to the airport", text: "Where from, where to, the time, and how you'll split the fare." },
  "Safety report": { title: "Unlit lane after dark", text: "What you saw, where, and when. A reviewer reads it before it's shown." },
};
