// The composer's new kinds (photos, a shared trip) and what each sends. Pure functions.
import { payload, steps } from "../tribe/feed.js";

export const NEW_KINDS = [
  { kind: "photo", label: "Photos", blurb: "Up to six from your trip", icon: "photos" },
  { kind: "trip", label: "Share a trip", blurb: "Your plan, for others to copy", icon: "ticket2" },
];

export const CAPTION_MAX = 1000;

export function composerSteps(kind) {
  if (kind === "photo") return ["kind", "photos", "caption", "review"];
  if (kind === "trip") return ["kind", "trip", "caption", "review"];
  return steps(kind);
}

export const AUDIENCE = [
  { value: "city", label: "City" },
  { value: "tribe", label: "Your tribe" },
];
export function audienceLine(visibility, city) {
  return visibility === "tribe"
    ? "Only people in your tribe see it, wherever they are."
    : `Everyone in the ${city} Tribe sees it.`;
}

// Kinds that can carry photos of their own, besides photo posts.
export const takesPhotos = (kind) => kind === "Hidden gem" || kind === "Travel story";

export function captionError(text) {
  return (text || "").trim().length > CAPTION_MAX ? "Keep it under 1,000 characters." : null;
}

export function photoPayload(d, mediaIds, today) {
  const body = { kind: "photo", city: d.city, text: (d.text || "").trim(), photos: mediaIds, visibility: d.visibility || "city", date: today };
  if (d.place) body.place = d.place;
  return body;
}

export const tripPayload = (d) => ({ text: (d.text || "").trim(), visibility: d.visibility || "city" });

// The older kinds gain an audience, and gems and stories can carry photos.
export function kindPayload(d, mediaIds, today) {
  const body = payload(d, today);
  body.visibility = d.visibility || "city";
  if (takesPhotos(d.kind) && mediaIds.length) body.photos = mediaIds;
  return body;
}

// A trip's snapshot for the composer's preview, from the full trip.
export function snapshotOf(trip) {
  if (!trip) return null;
  return {
    id: trip.id,
    city: trip.city,
    title: trip.title,
    days: (trip.days || []).map((day) => day.map((s) => s.id)),
    pace: trip.pace,
    interests: trip.interests || [],
  };
}

// What the review step shows: the post as it will look, made from the draft.
export function draftPost(d, { photos = [], author, today, trip = null }) {
  const base = { id: "preview", city: d.city, text: (d.text || "").trim(), visibility: d.visibility || "city", mine: true, likes: 0, liked: false, comments: 0, author, at: null };
  if (d.kind === "photo") return { ...base, kind: "photo", place: d.place || null, photos };
  if (d.kind === "trip") return { ...base, kind: "trip", city: trip?.city || d.city, trip: trip || {} };
  return { ...base, ...payload(d, today), photos: takesPhotos(d.kind) ? photos : [], applicants: [], review: d.kind === "Safety report" ? "pending" : "visible" };
}

// The photos to show in a preview: uploaded copies where ready, the local picture until then.
export const previewPhotos = (uploads) =>
  uploads.map((u) => ({ id: u.key, url: u.media?.url || u.preview, thumb: u.preview || u.media?.thumb, w: u.media?.w || 0, h: u.media?.h || 0 }));
