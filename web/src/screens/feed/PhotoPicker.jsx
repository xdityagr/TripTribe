import React, { useCallback, useEffect, useRef } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { shrinkImage, uploadImage } from "../../app/images.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { Glyph } from "../tribe/Glyph";
import { readPhoto } from "./posts.js";
import { MAX_PHOTOS, addPicked, moveUpload, patchUpload, removeUpload, ringOf } from "./uploads.js";

let seq = 0;
const newKey = () => "u" + Date.now().toString(36) + (++seq).toString(36);

// Shrinks and uploads waiting photos one at a time, so each shows its own progress.
// Returns pick(files) for a file input.
export function useUploads(uploads, setUploads, { onTooMany } = {}) {
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const set = useCallback((key, patch) => alive.current && setUploads((list) => patchUpload(list, key, patch)), [setUploads]);

  useEffect(() => {
    if (uploads.some((u) => u.status === "shrinking" || u.status === "uploading")) return;
    const next = uploads.find((u) => u.status === "waiting");
    if (!next) return;
    (async () => {
      set(next.key, { status: "shrinking", error: null });
      try {
        const blob = await shrinkImage(next.file, { max: 1600, quality: 0.82 });
        set(next.key, { status: "uploading", progress: 0 });
        const reply = await uploadImage("media", blob, (p) => set(next.key, { progress: p }));
        set(next.key, { status: "done", progress: 1, media: { ...readPhoto(reply), id: reply.id } });
      } catch (e) {
        set(next.key, { status: "failed", error: e.status === 413 ? "Too large" : e.status ? "Didn't upload" : "Offline" });
      }
    })();
  }, [uploads, set]);

  const pick = (files) => {
    if (!files?.length) return;
    setUploads((list) => {
      const r = addPicked(list, files, { makeKey: newKey, makePreview: (f) => URL.createObjectURL(f) });
      if (r.dropped) setTimeout(() => onTooMany?.(r.dropped), 0);
      return r.list;
    });
  };
  return { pick };
}

export const releasePreviews = (list) => list.forEach((u) => u.preview && URL.revokeObjectURL(u.preview));

// The progress ring over a photo while it shrinks and uploads.
function Ring({ value }) {
  const r = 17, c = 2 * Math.PI * r;
  return (
    <svg className="tt-feed-ring" viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r={r} className="is-track" />
      <m.circle cx="22" cy="22" r={r} className="is-fill" strokeDasharray={c} initial={false}
        animate={{ strokeDashoffset: c * (1 - Math.max(0.04, value)) }} transition={{ type: "spring", stiffness: 140, damping: 26 }} />
    </svg>
  );
}

// A grid of picked photos (the first is the cover) with an "Add" tile while there's room.
// Tap a photo to make it the cover; × removes it; a failed one offers to try again.
export function PhotoPicker({ uploads, setUploads, pick, compact = false }) {
  const reduce = useReducedMotion();
  const input = useRef(null);
  const room = MAX_PHOTOS - uploads.length;

  const remove = (u) => {
    if (u.preview) URL.revokeObjectURL(u.preview);
    setUploads((list) => removeUpload(list, u.key));
  };
  const cover = (u, i) => i > 0 && setUploads((list) => {
    let out = list;
    for (let k = i; k > 0; k--) out = moveUpload(out, u.key, -1);
    return out;
  });
  const retry = (u) => setUploads((list) => patchUpload(list, u.key, { status: "waiting", progress: 0, error: null }));

  return (
    <div className={"tt-feed-pick" + (compact ? " is-compact" : "")}>
      <input ref={input} type="file" accept="image/*" multiple hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = "";
        }} />
      <AnimatePresence initial={false}>
        {uploads.map((u, i) => (
          <m.div key={u.key} layout={reduce ? false : "position"} className={"tt-feed-pick-tile is-" + u.status}
            initial={reduce ? false : { opacity: 0, scale: 0.86 }} animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.86 }} transition={springs.sheet}>
            <Pressable className="tt-feed-pick-ph" onClick={() => (u.status === "failed" ? retry(u) : cover(u, i))}
              aria-label={u.status === "failed" ? `Photo ${i + 1} didn't upload. Try again` : i === 0 ? "Cover photo" : `Photo ${i + 1}. Make it the cover`}>
              {u.preview || u.media?.thumb ? <img src={u.preview || u.media.thumb} alt="" draggable={false} /> : null}
              {(u.status === "waiting" || u.status === "shrinking" || u.status === "uploading") && (
                <span className="tt-feed-pick-wait">
                  <Ring value={ringOf(u)} />
                </span>
              )}
              <AnimatePresence>
                {u.status === "done" && (
                  <m.span key="ok" className="tt-feed-pick-ok" initial={reduce ? false : { scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 520, damping: 18 }}>
                    <Glyph name="check" size={13} />
                  </m.span>
                )}
              </AnimatePresence>
              {u.status === "failed" && (
                <span className="tt-feed-pick-bad">
                  <Glyph name="refresh" size={20} />
                  <small>{u.error || "Didn't upload"}</small>
                </span>
              )}
              {i === 0 && u.status !== "failed" && <span className="tt-feed-pick-cover">Cover</span>}
            </Pressable>
            <button type="button" className="tt-feed-pick-x" aria-label={`Remove photo ${i + 1}`} onClick={() => remove(u)}>
              <span>
                <TTIcon name="x" size={13} />
              </span>
            </button>
          </m.div>
        ))}
        {room > 0 && (
          <m.div key="add" layout={reduce ? false : "position"} className="tt-feed-pick-tile is-add" transition={springs.sheet}>
            <Pressable className="tt-feed-pick-add" onClick={() => input.current?.click()}
              aria-label={uploads.length ? `Add more photos, ${room} more fit` : "Add photos"}>
              <TTIcon name="camera" size={compact ? 22 : 26} />
              <b>{uploads.length ? "Add more" : "Add photos"}</b>
              <small className="tt-num">
                {uploads.length} of {MAX_PHOTOS}
              </small>
            </Pressable>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
