import { useCallback, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { useApp } from "../../app/context.js";
import { askFocus } from "./store.js";
import { isPhotoPost, isTripPost, likeTracker, postUrl, settleLike, tripSnapshot, withLike } from "./posts.js";

const enc = encodeURIComponent;

// Share a post with the system share sheet, or copy its link.
export async function sharePost(post, notify) {
  const url = postUrl(location.origin, post.id);
  const who = post.author?.name || "A traveller";
  const what = isTripPost(post)
    ? `${who}'s trip to ${tripSnapshot(post).city}`
    : isPhotoPost(post)
      ? `${who} in ${post.city}`
      : post.title || `${who} on TripTribe`;
  if (navigator.share) {
    try {
      await navigator.share({ title: what, text: `${what}, on TripTribe`, url });
      return;
    } catch (e) {
      if (e?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    notify("Link copied. Paste it anywhere to share the post.");
  } catch {
    notify("Couldn't copy the link. It's " + url);
  }
}

// Like, comment, share and copy, for any screen that shows posts.
//   update(id, fn): change one post where the screen keeps it; fn(post) returns the new fields.
export function usePostActions(update) {
  const { go, notify, reload } = useApp();
  const tracker = useRef(likeTracker()).current;
  const [copying, setCopying] = useState(null);

  // The heart fills straight away; a slow or failed reply never undoes a newer tap.
  const like = useCallback(
    async (post, on) => {
      const n = tracker.tap(post.id);
      update(post.id, (p) => withLike(p, on));
      try {
        const reply = await api(`posts/${enc(post.id)}/like`, { on });
        if (tracker.isLatest(post.id, n)) update(post.id, (p) => settleLike(p, reply));
      } catch (e) {
        if (!tracker.isLatest(post.id, n)) return;
        update(post.id, (p) => withLike(p, !on));
        if (e.status === 401) notify(e.message, { label: "Sign in", onPress: () => go("welcome") });
        else notify(e.status === 404 ? "This post isn't here any more." : e.message);
      }
    },
    [update, notify, go],
  );

  const comment = useCallback(
    (post) => {
      askFocus(post.id);
      go("post/" + post.id);
    },
    [go],
  );

  const share = useCallback((post) => sharePost(post, notify), [notify]);

  // Your own copy of someone's trip: same city, length, interests and pace, then open it.
  const copy = useCallback(
    async (post) => {
      setCopying(post.id);
      try {
        const r = await api(`posts/${enc(post.id)}/copy`, {});
        await reload().catch(() => {});
        const city = tripSnapshot(post).city;
        notify(`Your copy of the ${city} trip is ready. Set your dates and people to make it yours.`);
        go("trip/" + r.id);
      } catch (e) {
        notify(e.message);
      } finally {
        setCopying(null);
      }
    },
    [go, notify, reload],
  );

  return { like, comment, share, copy, copying };
}
