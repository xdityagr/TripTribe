// Feeds kept in memory between visits, so coming back from a post (or another tab) shows the
// feed where you left it, and a like or comment made on a post shows on its card too.

const FRESH_MS = 3 * 60 * 1000;
const feeds = new Map(); // key -> { state, at }

export const feedKey = (scope, city) => (scope === "tribe" ? "tribe" : "city:" + city);

export function cachedFeed(key, now = Date.now(), maxAge = FRESH_MS) {
  const hit = feeds.get(key);
  return hit && now - hit.at <= maxAge && hit.state.loaded ? hit.state : null;
}

export function saveFeed(key, state, now = Date.now()) {
  if (!state?.loaded) return;
  const prev = feeds.get(key);
  feeds.set(key, { state: { ...state, loading: false, error: null }, at: prev && prev.state === state ? prev.at : now });
}

// A change to one post (a like, a new comment count), wherever it is cached.
export function patchCached(id, patch) {
  for (const [key, hit] of feeds) {
    if (!hit.state.posts.some((p) => p.id === id)) continue;
    const posts = hit.state.posts.map((p) => (p.id === id ? { ...p, ...(typeof patch === "function" ? patch(p) : patch) } : p));
    feeds.set(key, { ...hit, state: { ...hit.state, posts } });
  }
}

export function dropCached(id) {
  for (const [key, hit] of feeds) {
    if (hit.state.posts.some((p) => p.id === id))
      feeds.set(key, { ...hit, state: { ...hit.state, posts: hit.state.posts.filter((p) => p.id !== id) } });
  }
}

export const forgetFeeds = () => feeds.clear();

// "Comment" on a card asks the post screen to open with the comment box focused.
let focusFor = null;
export const askFocus = (id) => {
  focusFor = id;
};
export function takeFocus(id) {
  const yes = focusFor === id;
  focusFor = null;
  return yes;
}
