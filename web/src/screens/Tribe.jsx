import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { failure } from "../app/signin.js";
import { todayIso } from "../app/format.js";
import { cityPhoto } from "../app/photos.js";
import { Pressable } from "../kit/Pressable";
import { Segmented } from "../kit/Segmented";
import { TTIcon } from "../kit/icons";
import { springs, stagger } from "../kit/motion.js";
import { defaultCity } from "./tribe/feed.js";
import { Composer } from "./tribe/Composer";
import { PostMenu, REPORTED } from "./tribe/PostMenu";
import { Glyph } from "./tribe/Glyph";
import { PostItem, PostSkeleton } from "./feed/PostItem";
import { StoriesRow, YourStorySheet } from "./feed/Stories";
import { usePostActions } from "./feed/actions.js";
import { EMPTY_FEED, feedPath, feedReducer, readPage, readPost, visiblePosts } from "./feed/posts.js";
import { cachedFeed, dropCached, feedKey, forgetFeeds, saveFeed } from "./feed/store.js";
import { markSeen, storyBubbles } from "./feed/stories.js";

const LAST = "tt.tribe.city";
const SCOPE = "tt.tribe.scope";
const SHARE = "tt.tribe.share";
const SEEN = "tt.stories.seen";
const SCOPES = [
  { value: "city", label: "City" },
  { value: "tribe", label: "Your tribe" },
];

const session = {
  get(k) {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      sessionStorage.setItem(k, v);
    } catch {}
  },
  take(k) {
    try {
      const v = JSON.parse(sessionStorage.getItem(k));
      sessionStorage.removeItem(k);
      return v;
    } catch {
      return null;
    }
  },
};
const readSeen = () => {
  try {
    return JSON.parse(localStorage.getItem(SEEN)) || [];
  } catch {
    return [];
  }
};

// One page of a feed. Until /api/feed exists, a city's first page comes from the older
// community list, so the screen never goes blank.
async function fetchPage({ scope, city, cursor }) {
  try {
    return readPage(await api(feedPath({ scope, city, cursor })));
  } catch (e) {
    if ((e.status === 404 || e.status === 405) && scope === "city" && !cursor)
      return readPage(await api("community/" + encodeURIComponent(city)));
    throw e;
  }
}

// Tribe: the social feed. Stories at the top, then your city's travellers or your tribe:
// photos, shared trips, days out, hidden gems, buddies and rides, newest first.
export default function Tribe() {
  const { data, go, notify } = useApp();
  const reduce = useReducedMotion();
  const cities = Object.keys(data.cities);
  const today = todayIso();
  const signedIn = !!data.account;
  const [city, setCity] = useState(() => defaultCity(cities, { last: session.get(LAST), home: data.home, trips: data.trips, today }));
  const [scope, setScope] = useState(() => (session.get(SCOPE) === "tribe" ? "tribe" : "city"));
  const key = feedKey(scope, city);
  const [feed, dispatch] = useReducer(feedReducer, null, () => cachedFeed(key) || { ...EMPTY_FEED, key, loading: true });
  const [composing, setComposing] = useState(null);
  const [menu, setMenu] = useState(null);
  const [mine, setMine] = useState(false);
  const [stories, setStories] = useState(null);
  const [storyTick, setStoryTick] = useState(0);
  const [seen, setSeen] = useState(readSeen);
  const sentinel = useRef(null);
  const now = Date.now();

  const update = useCallback((id, patch) => dispatch({ type: "patch", id, patch }), []);
  const actions = usePostActions(update);

  const load = useCallback(
    async (cursor = null) => {
      dispatch({ type: "loading", key });
      try {
        const page = await fetchPage({ scope, city, cursor });
        dispatch({ type: "page", key, ...page, replace: !cursor });
      } catch (e) {
        dispatch({ type: "fail", key, error: e.message });
      }
    },
    [key],
  );

  // A different feed: the copy kept from a minute ago if there is one, else its first page.
  useEffect(() => {
    const hit = cachedFeed(key);
    dispatch(hit ? { type: "reset", key, state: hit } : { type: "reset", key });
    if (!hit && !(scope === "tribe" && !signedIn)) load();
  }, [key]);
  useEffect(() => {
    if (feed.loaded && feed.key === key) saveFeed(key, feed);
  }, [feed]);

  // "Share to Tribe" from a trip opens the composer with the trip attached.
  useEffect(() => {
    const share = session.take(SHARE);
    if (share?.trip) setComposing({ kind: "trip", trip: share.trip });
  }, []);

  // Stories from your tribe and this city.
  useEffect(() => {
    let alive = true;
    const get = (q) =>
      api("stories?" + q)
        .then((r) => (Array.isArray(r) ? r : r?.stories || []))
        .catch(() => []);
    Promise.all([signedIn ? get("scope=tribe") : [], get("scope=city&city=" + encodeURIComponent(city))]).then(
      (lists) => alive && setStories(lists),
    );
    return () => {
      alive = false;
    };
  }, [city, signedIn, storyTick]);
  const bubbles = stories ? storyBubbles(stories, seen) : null;
  const openStory = (s) => {
    const next = markSeen(seen, s.key);
    setSeen(next);
    try {
      localStorage.setItem(SEEN, JSON.stringify(next));
    } catch {}
    go("story/" + encodeURIComponent(s.key));
  };

  // The next page when the end of the list comes near.
  const canMore = feed.loaded && !feed.done && !!feed.cursor && !feed.loading && !feed.error;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !canMore) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && load(feed.cursor), { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [canMore, feed.cursor, load]);

  const pickCity = (c) => {
    setCity(c);
    session.set(LAST, c);
  };
  const pickScope = (s) => {
    setScope(s);
    session.set(SCOPE, s);
  };

  // Ask to join: the button changes straight away, and changes back if the server says no.
  const join = async (post) => {
    update(post.id, { status: "Requested" });
    try {
      await api("community/" + encodeURIComponent(post.id), { op: "request" });
      notify(`Asked ${post.author.name} about ${post.title}`);
    } catch (e) {
      update(post.id, { status: post.status || null });
      notify(...failure(e, go));
    }
  };

  const decide = async (post, who, op) => {
    try {
      await api("community/" + encodeURIComponent(post.id), { op, key: who.key });
      const status = op === "Accept" ? "Accepted" : "Declined";
      update(post.id, (p) => ({ applicants: (p.applicants || []).map((a) => (a.key === who.key ? { ...a, status } : a)) }));
      notify(op === "Accept" ? `${who.name} is in` : `Declined ${who.name}`);
    } catch (e) {
      notify(e.message);
    }
  };

  // ⋯: delete yours; report or block someone else's. Either way it leaves your feed.
  const act = async (post, op) => {
    try {
      await api("community/" + encodeURIComponent(post.id), { op });
      notify(op === "delete" ? "Post deleted" : op === "block" ? `Blocked ${post.author.name}` : REPORTED);
      const gone = op === "block" ? feed.posts.filter((p) => sameAuthor(p, post)) : [post];
      gone.forEach((p) => {
        dispatch({ type: "remove", id: p.id });
        dropCached(p.id);
      });
      return true;
    } catch (e) {
      notify(...failure(e, go)); // reporting needs an account
      return false;
    }
  };

  const posted = (d, reply) => {
    setComposing(null);
    forgetFeeds();
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    if (d.kind === "Safety report") notify("Sent for review. Only you see it until then.");
    else if (d.visibility === "tribe")
      notify("Shared with your tribe", scope === "tribe" ? undefined : { label: "See it", onPress: () => pickScope("tribe") });
    else if (scope === "city" && d.city !== city)
      notify(`Posted to the ${d.city} Tribe`, { label: "See it", onPress: () => pickCity(d.city) });
    else notify(d.kind === "trip" ? "Your trip is on the Tribe" : `Posted to the ${d.city} Tribe`);
    const made = reply?.post || (reply?.id && reply?.kind ? reply : null);
    if (made && (scope === "city" ? made.city === city : true)) dispatch({ type: "prepend", post: readPost(made) });
    load();
  };

  const on = { ...actions, menu: setMenu, join, decide };
  const posts = visiblePosts(feed.posts, today);
  const guestTribe = scope === "tribe" && !signedIn;
  const unread = Math.max(0, data.unread || 0);

  return (
    <section className="tt-tribe">
      <header className="tt-tribe-head">
        <h1>
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span key={scope === "tribe" ? "tribe" : city} className="tt-tribe-title" initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0, y: -12 }} transition={springs.sheet}>
              {scope === "tribe" ? (
                <>
                  <span>Your</span> <b>tribe</b>
                </>
              ) : (
                <>
                  <span>Tribe in</span> <b>{city}</b>
                </>
              )}
            </m.span>
          </AnimatePresence>
        </h1>
        <div className="tt-tribe-tools">
          <Pressable className="tt-tribe-tool" aria-label="Find people" onClick={() => go("people")}>
            <TTIcon name="search2" size={21} />
          </Pressable>
          <Pressable className="tt-tribe-tool" aria-label={unread ? `Activity, ${unread} new` : "Activity"} onClick={() => go("activity")}>
            <TTIcon name="bell" size={22} />
            <AnimatePresence>
              {unread > 0 && (
                <m.i className="tt-tribe-dot" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 600, damping: 20 }} />
              )}
            </AnimatePresence>
          </Pressable>
          <Pressable className="tt-tribe-new" aria-label="New post" onClick={() => setComposing({})}>
            <Glyph name="pen" size={21} />
          </Pressable>
        </div>
      </header>

      <StoriesRow bubbles={bubbles} city={city} onYours={() => setMine(true)} onOpen={openStory} />

      <div className="tt-tribe-scope">
        <Segmented label="Whose posts" variant="light" options={SCOPES} value={scope} onChange={pickScope} />
      </div>

      <AnimatePresence initial={false}>
        {scope === "city" && (
          <m.div key="cities" className="tt-tribe-cities-wrap" initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }} exit={reduce ? undefined : { height: 0, opacity: 0 }} transition={springs.sheet}>
            <div className="tt-tribe-cities" role="radiogroup" aria-label="City">
              {cities.map((c) => (
                <Pressable key={c} role="radio" className={"tt-tribe-city" + (c === city ? " is-on" : "")} aria-checked={c === city}
                  onClick={() => pickCity(c)}>
                  <span className="tt-tribe-city-ph" style={{ backgroundImage: `url(${cityPhoto(c).small})` }} />
                  {c}
                </Pressable>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait" initial={false}>
        <m.div key={key} className="tt-feed-list" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}
          exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.18 }}>
          {guestTribe ? (
            <TribeIntro guest onCompose={() => go("welcome")} onPeople={() => go("people")} />
          ) : feed.error && !feed.posts.length ? (
            <div className="tt-tribe-fail" role="alert">
              <b>The Tribe didn't load</b>
              <span>{feed.error}</span>
              <Pressable className="tt-tribe-join" onClick={() => load()}>
                Try again
              </Pressable>
            </div>
          ) : !feed.loaded ? (
            <div role="status" aria-label="Loading posts">
              <PostSkeleton />
              <PostSkeleton tall={false} />
            </div>
          ) : posts.length === 0 ? (
            scope === "tribe" ? (
              <TribeIntro onCompose={() => setComposing({})} onPeople={() => go("people")} />
            ) : (
              <Empty city={city} onCompose={() => setComposing({ kind: "photo" })} />
            )
          ) : (
            <>
              {posts.map((p, i) => (
                <m.div key={p.id} className="tt-feed-item" initial={reduce || i > 5 ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ ...springs.sheet, delay: stagger(i) }}>
                  <PostItem post={p} on={on} copying={actions.copying === p.id} eager={i === 0} now={now} />
                </m.div>
              ))}
              <div ref={sentinel} className="tt-feed-sentinel" aria-hidden="true" />
              {feed.loading && <PostSkeleton tall={false} />}
              {feed.error && (
                <div className="tt-feed-more-fail" role="alert">
                  <span>Couldn't load more just now.</span>
                  <Pressable className="tt-tribe-join is-quiet" onClick={() => load(feed.cursor)}>
                    Try again
                  </Pressable>
                </div>
              )}
              {feed.done && <CaughtUp scope={scope} city={city} onCompose={() => setComposing({ kind: "photo" })} />}
            </>
          )}
        </m.div>
      </AnimatePresence>

      <Composer open={!!composing} start={composing} city={city} onClose={() => setComposing(null)} onPosted={posted} />
      <PostMenu post={menu} onClose={() => setMenu(null)} onAct={act} />
      <YourStorySheet open={mine} onClose={() => setMine(false)} onShared={() => setStoryTick((n) => n + 1)} />
    </section>
  );
}

const sameAuthor = (a, b) =>
  a.author.username ? a.author.username === b.author.username : !b.author.username && a.author.name === b.author.name;

// No posts in this city yet: its photo, and the one thing to do.
function Empty({ city, onCompose }) {
  const photo = cityPhoto(city);
  return (
    <div className="tt-tribe-empty">
      <img className="tt-tribe-empty-ph" src={photo.src} alt="" style={{ objectPosition: photo.position }} />
      <div className="tt-tribe-empty-tx">
        <small className="tt-kicker">{city} Tribe</small>
        <b className="tt-serif">Be the first to post from {city}</b>
        <span>Share a photo, a hidden gem, or a day out people can join.</span>
        <Pressable className="tt-tribe-join is-light" onClick={onCompose}>
          <TTIcon name="camera" size={18} />
          Share a photo
        </Pressable>
      </div>
    </div>
  );
}

// Your tribe, before it has anything to show: what a tribe is, and how to start one.
function TribeIntro({ guest = false, onCompose, onPeople }) {
  return (
    <div className="tt-tribe-intro">
      <div className="tt-tribe-intro-stamps" aria-hidden="true">
        {["Udaipur", "Jaipur", "Kochi"].map((c, i) => (
          <span key={c} className={"tt-tribe-stamp is-" + i}>
            <img src={cityPhoto(c).small} alt="" />
          </span>
        ))}
      </div>
      <small className="tt-kicker">Your tribe</small>
      <h2 className="tt-serif">{guest ? "Travel is better with your people" : "Your tribe is quiet so far"}</h2>
      <p>
        {guest
          ? "Make an account to add the people you travel with. Their photos, trips and stories show up here, from wherever they are."
          : "Add the people you travel with by their @username. Their photos, trips and stories land here, from any city."}
      </p>
      <div className="tt-tribe-intro-acts">
        {guest ? (
          <Pressable className="tt-tribe-join" onClick={onCompose}>
            Create your account
          </Pressable>
        ) : (
          <>
            <Pressable className="tt-tribe-join" onClick={onPeople}>
              <TTIcon name="search2" size={17} />
              Find people
            </Pressable>
            <Pressable className="tt-tribe-join is-quiet" onClick={onCompose}>
              Post something
            </Pressable>
          </>
        )}
      </div>
    </div>
  );
}

// The end of the feed: a postmarked stamp.
function CaughtUp({ scope, city, onCompose }) {
  const photo = cityPhoto(scope === "tribe" ? "Udaipur" : city);
  return (
    <div className="tt-feed-end">
      <span className="tt-feed-end-stamp" aria-hidden="true">
        <img src={photo.small} alt="" loading="lazy" />
      </span>
      <b>You're all caught up</b>
      <span>{scope === "tribe" ? "That's everything from your tribe for now." : `That's every post in ${city} for now.`}</span>
      <Pressable className="tt-feed-end-btn" onClick={onCompose}>
        Share yours
      </Pressable>
    </div>
  );
}
