// The stories row on Tribe: shared trip stories from your tribe and your city, and the trips
// you could share as your own. Pure functions.
import { postedAt, readAuthor, readPhoto } from "./posts.js";

export function readStory(s) {
  const key = s?.key ?? s?.id ?? s?.story ?? null;
  if (key === null || key === undefined || key === "") return null;
  const author = readAuthor({ author: s.author || s.owner || null, host: s.name });
  return {
    key: String(key),
    city: s.city || "",
    title: s.title || "",
    author,
    cover: readPhoto(s.cover || s.photo || null),
    at: postedAt(s),
    mine: !!s.mine,
  };
}

// One bubble per story, unseen ones first, otherwise in the order given (tribe, then city).
export function storyBubbles(lists, seen = []) {
  const done = new Set(seen);
  const out = [];
  const keys = new Set();
  for (const list of lists)
    for (const raw of list || []) {
      const s = readStory(raw);
      if (!s || keys.has(s.key) || s.mine) continue;
      keys.add(s.key);
      out.push({ ...s, seen: done.has(s.key) });
    }
  return [...out.filter((s) => !s.seen), ...out.filter((s) => s.seen)];
}

// Remember a watched story, newest last, keeping the list short.
export function markSeen(seen, key, cap = 200) {
  const out = (seen || []).filter((k) => k !== key);
  out.push(key);
  return out.slice(-cap);
}

// Your trips for "Your story": newest first. Each is ready to watch (already shared), yours
// to share (you organised it), or the organiser's to share. `audience` is who a shared story is
// listed for: "tribe", "city", or "link" (only people with its link, like every story from before).
export function storyTrips(trips = []) {
  return [...trips]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .map((t) => ({
      ...t,
      state: t.story ? "shared" : t.owner === false ? "locked" : "share",
      audience: t.story ? t.story_visibility || "link" : null,
    }));
}

// Who sees a story shared from "Your story". Your tribe unless you choose the city. Either way,
// anyone with the story's link can open it, so the line says so.
export const STORY_AUDIENCE = [
  { value: "tribe", label: "Your tribe" },
  { value: "city", label: "City" },
];
export function storyAudienceLine(visibility) {
  return visibility === "city"
    ? "Your tribe and everyone looking at the trip's city on Tribe see it. Anyone with its link can watch it too."
    : "Your tribe sees it in Stories. Anyone with its link can watch it too.";
}

// The little label on a shared trip, and the toast once it's shared.
export function sharedWith(visibility, city) {
  return visibility === "tribe" ? "Your tribe" : visibility === "city" ? `${city} and your tribe` : "Only by link";
}
export function sharedNotice(visibility, city) {
  return visibility === "city"
    ? `Your ${city} story is up for your tribe and everyone looking at ${city}.`
    : `Your ${city} story is up for your tribe to watch.`;
}

// The newest story you've shared, for the "Your story" bubble.
export function latestShared(trips = []) {
  return storyTrips(trips).find((t) => t.state === "shared") || null;
}
