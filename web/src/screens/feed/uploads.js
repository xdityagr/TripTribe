// Photos picked in the composer, each shrunk on the phone and uploaded to /api/media on its
// own, with its own progress. Pure functions over a list of entries:
//   { key, preview, status: "waiting"|"shrinking"|"uploading"|"done"|"failed", progress 0..1, media, error }

export const MAX_PHOTOS = 6;

// Add picked files up to the limit. Returns the new list, the entries added and how many
// files didn't fit.
export function addPicked(list, files, { makeKey, makePreview, max = MAX_PHOTOS } = {}) {
  const room = Math.max(0, max - list.length);
  const take = [...files].slice(0, room);
  const added = take.map((file) => ({
    key: makeKey(file),
    file,
    preview: makePreview ? makePreview(file) : null,
    status: "waiting",
    progress: 0,
    media: null,
    error: null,
  }));
  return { list: [...list, ...added], added, dropped: files.length - take.length };
}

export const patchUpload = (list, key, patch) => list.map((u) => (u.key === key ? { ...u, ...patch } : u));
export const removeUpload = (list, key) => list.filter((u) => u.key !== key);

// Move an entry one place left (-1) or right (+1).
export function moveUpload(list, key, by) {
  const i = list.findIndex((u) => u.key === key);
  const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

// Shrinking counts as the first tenth of each photo's progress.
const share = (u) => (u.status === "done" ? 1 : u.status === "uploading" ? 0.1 + 0.9 * (u.progress || 0) : u.status === "shrinking" ? 0.05 : 0);

export function uploadSummary(list) {
  const total = list.length;
  const done = list.filter((u) => u.status === "done").length;
  const failed = list.filter((u) => u.status === "failed").length;
  const busy = total - done - failed;
  const progress = total ? list.reduce((a, u) => a + share(u), 0) / total : 0;
  return { total, done, failed, busy, progress: Math.round(progress * 100) / 100, ready: total > 0 && done === total };
}

// The media ids to attach, in the order shown.
export const mediaIds = (list) => list.filter((u) => u.status === "done" && u.media?.id != null).map((u) => u.media.id);

// What the post button says while photos are on their way.
export function uploadLabel(s) {
  if (!s.total) return null;
  if (s.failed) return s.failed === 1 ? "One photo didn't upload" : `${s.failed} photos didn't upload`;
  if (s.busy) return `Uploading ${Math.min(s.total, s.done + 1)} of ${s.total}`;
  return null;
}

// Each entry's ring: 0..1, shown while shrinking or uploading.
export const ringOf = (u) => (u.status === "done" ? 1 : share(u));
