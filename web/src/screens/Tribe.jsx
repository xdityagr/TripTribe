import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { todayIso } from "../app/format.js";
import { cityPhoto } from "../app/photos.js";
import { Monogram } from "../app/common.jsx";
import { Pressable } from "../kit/Pressable";
import { springs, stagger } from "../kit/motion.js";
import { defaultCity, sections } from "./tribe/feed.js";
import { PostCard } from "./tribe/Cards";
import { Composer } from "./tribe/Composer";
import { PostMenu } from "./tribe/PostMenu";
import { Glyph } from "./tribe/Glyph";

const LAST = "tt.tribe.city";
const readLast = () => {
  try {
    return sessionStorage.getItem(LAST);
  } catch {
    return null;
  }
};

// Tribe: travellers in one city. Join a day, hidden gems and stories, buddies and rides.
export default function Tribe() {
  const { data, notify } = useApp();
  const reduce = useReducedMotion();
  const cities = Object.keys(data.cities);
  const today = todayIso();
  const [city, setCity] = useState(() => defaultCity(cities, { last: readLast(), home: data.home, trips: data.trips, today }));
  const [posts, setPosts] = useState(null);
  const [failed, setFailed] = useState(null);
  const [composing, setComposing] = useState(false);
  const [menu, setMenu] = useState(null);
  const ask = useRef(0);

  const load = useCallback(() => {
    const n = ++ask.current;
    setFailed(null);
    return api("community/" + encodeURIComponent(city))
      .then((list) => n === ask.current && setPosts(list))
      .catch((e) => n === ask.current && setFailed(e.message));
  }, [city]);

  useEffect(() => {
    setPosts(null);
    load();
  }, [load]);

  const pick = (c) => {
    setCity(c);
    try {
      sessionStorage.setItem(LAST, c);
    } catch {}
  };

  // Ask to join: the button changes straight away, and changes back if the server says no.
  const join = async (post) => {
    setPosts((ps) => ps.map((p) => (p.id === post.id ? { ...p, status: "Requested" } : p)));
    try {
      await api("community/" + post.id, { op: "request" });
      notify(`Asked ${post.host} about ${post.title}`);
    } catch (e) {
      notify(e.message);
      load();
    }
  };

  const decide = async (post, who, op) => {
    try {
      await api("community/" + post.id, { op, key: who.key });
      notify(op === "Accept" ? `${who.name} is in` : `Declined ${who.name}`);
    } catch (e) {
      notify(e.message);
    }
    load();
  };

  const act = async (post, op) => {
    try {
      await api("community/" + post.id, { op });
      notify(
        op === "delete" ? "Post deleted" : op === "block" ? `Blocked ${post.host}` : "Reported. Thanks for looking out for people.",
      );
      load();
      return true;
    } catch (e) {
      notify(e.message);
      return false;
    }
  };

  const posted = (d) => {
    setComposing(false);
    notify(d.kind === "Safety report" ? "Sent for review. Only you see it until then." : `Posted to the ${d.city} Tribe`);
    load();
  };

  const groups = posts ? sections(posts, today) : [];
  const handlers = { onJoin: join, onMenu: setMenu, onDecide: decide };

  return (
    <section className="tt-tribe">
      <header className="tt-tribe-head">
        <h1>
          <span>Tribe in</span>{" "}
          <AnimatePresence mode="popLayout" initial={false}>
            <m.b key={city} initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -12 }} transition={springs.sheet}>
              {city}
            </m.b>
          </AnimatePresence>
        </h1>
        <Pressable className="tt-tribe-new" aria-label="New post" onClick={() => setComposing(true)}>
          <Glyph name="pen" size={21} />
        </Pressable>
      </header>

      <div className="tt-tribe-cities" role="group" aria-label="City">
        {cities.map((c) => (
          <Pressable key={c} className={"tt-tribe-city" + (c === city ? " is-on" : "")} aria-pressed={c === city} onClick={() => pick(c)}>
            <span className="tt-tribe-city-ph" style={{ backgroundImage: `url(${cityPhoto(c).src})` }} />
            {c}
          </Pressable>
        ))}
      </div>

      <Pressable className="tt-tribe-prompt" onClick={() => setComposing(true)}>
        <Monogram name={data.name || "You"} size={42} you />
        <span>
          <b>Share something</b>
          <small>A day out, a hidden gem or a spare seat</small>
        </span>
        <span className="tt-tribe-prompt-pen" aria-hidden="true">
          <Glyph name="pen" size={18} />
        </span>
      </Pressable>

      {failed ? (
        <div className="tt-tribe-fail" role="alert">
          <b>The Tribe didn't load</b>
          <span>{failed}</span>
          <Pressable className="tt-tribe-join" onClick={load}>Try again</Pressable>
        </div>
      ) : !posts ? (
        <div className="tt-tribe-loading" aria-label="Loading posts" role="status">
          <i />
          <i />
        </div>
      ) : groups.length === 0 ? (
        <Empty city={city} onCompose={() => setComposing(true)} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <m.div key={city} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduce ? undefined : { opacity: 0 }}
            transition={{ duration: 0.18 }}>
            {groups.map((g, gi) => (
              <section key={g.key} className={"tt-tribe-sec is-" + g.key} aria-label={g.title}>
                <div className="tt-tribe-sec-head">
                  <h2>{g.title}</h2>
                  <span>{g.sub}</span>
                </div>
                <div className="tt-tribe-list">
                  {g.posts.map((p, i) => (
                    <m.div key={p.id} layout={reduce ? false : "position"}
                      initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ ...springs.sheet, delay: stagger(Math.min(gi + i, 6)) }}>
                      <PostCard post={p} {...handlers} />
                    </m.div>
                  ))}
                </div>
              </section>
            ))}
          </m.div>
        </AnimatePresence>
      )}

      <Composer open={composing} city={city} onClose={() => setComposing(false)} onPosted={posted} />
      <PostMenu post={menu} onClose={() => setMenu(null)} onAct={act} />
    </section>
  );
}

function Empty({ city, onCompose }) {
  const photo = cityPhoto(city);
  return (
    <div className="tt-tribe-empty">
      <span className="tt-tribe-empty-ph" style={{ backgroundImage: `url(${photo.src})` }} />
      <div className="tt-tribe-empty-tx">
        <b className="tt-serif">Nobody has posted in {city} yet</b>
        <span>Invite people to a day out, or tell them about a place most people walk past.</span>
        <Pressable className="tt-tribe-join is-light" onClick={onCompose}>Start a post</Pressable>
      </div>
    </div>
  );
}
