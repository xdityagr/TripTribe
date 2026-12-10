// The pages of a shared story: the cover, a page per visit or photo, then the invitation.
//   { kind: "cover" } · { kind: "visit", name, place, n, of } · { kind: "photo", src, n, of } · { kind: "end" }
// Photos are spread evenly between the visits, so a long story alternates rather than
// ending in a run of photos. `places` is data.places; a visit is matched to its place by name.

export function storyPages(story, places = {}) {
  const visits = (Array.isArray(story?.visits) ? story.visits : []).filter((v) => typeof v === "string" && v.trim());
  const photos = (Array.isArray(story?.photos) ? story.photos : []).filter((p) => p && typeof p.src === "string" && p.src);
  const byName = new Map(Object.values(places || {}).filter((p) => p?.city === story?.city).map((p) => [p.name, p]));
  const items = [
    ...visits.map((name, i) => ({ at: (i + 0.5) / visits.length, order: 0, page: { kind: "visit", name, place: byName.get(name) || null, n: i + 1, of: visits.length } })),
    ...photos.map((p, i) => ({ at: (i + 0.5) / photos.length, order: 1, page: { kind: "photo", src: p.src, day: p.day, n: i + 1, of: photos.length } })),
  ].sort((a, b) => a.at - b.at || a.order - b.order);
  return [{ kind: "cover" }, ...items.map((x) => x.page), { kind: "end" }];
}

// Next page index for a tap at fraction `x` (0–1) across the screen: left third goes back.
export function tapTarget(index, count, x) {
  if (x < 1 / 3) return Math.max(0, index - 1);
  return Math.min(count - 1, index + 1);
}
