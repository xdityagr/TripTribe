import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { cityPhoto, placePhoto } from "../app/photos.js";
import { Button, IconButton } from "../kit/Button";
import { PhotoMelt } from "../kit/PhotoMelt";
import { TTIcon } from "../kit/icons";
import { storyPages, tapTarget } from "./trips/story.js";
import { planIn } from "./trips/prefill.js";

const EASE = [0.32, 0.72, 0, 1];
// Buttons on a page act on their own; a tap anywhere else turns the page.
const keepButtons = (e) => {
  if (e.target.closest?.("button, a")) e.stopPropagation();
};

// A shared story, replayed full screen: the city photo melt with the title, a page per
// place visited or photo kept, then an invitation to plan your own trip there.
// Tap the right of the screen (or press →) to go on, the left third to go back.
export default function Story({ storyKey }) {
  const { data, go, back, notify } = useApp();
  const [story, setStory] = useState(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let alive = true;
    setStory(null);
    setIndex(0);
    if (!storyKey) {
      notify("This story link is incomplete.");
      go("home");
      return;
    }
    api("stories/" + encodeURIComponent(storyKey))
      .then((s) => alive && setStory(s))
      .catch((e) => {
        if (!alive) return;
        notify(e.status === 404 ? "This story is no longer shared." : e.message);
        go("home");
      });
    return () => {
      alive = false;
    };
  }, [storyKey]);

  const pages = useMemo(() => (story ? storyPages(story, data.places) : []), [story, data.places]);
  const count = pages.length;
  const close = useCallback(() => back("home"), [back]);
  const step = useCallback((to) => setIndex((i) => Math.max(0, Math.min(count - 1, typeof to === "function" ? to(i) : to))), [count]);

  useEffect(() => {
    if (!count) return;
    const onKey = (e) => {
      if (e.defaultPrevented || e.target.closest?.("input, textarea")) return;
      if (e.key === " " && e.target.closest?.("button, a")) return; // Space presses the focused button
      if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        step((i) => i + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        step((i) => i - 1);
      } else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [count, step, close]);

  if (!story)
    return (
      <section className="tt-story is-loading" aria-busy="true">
        <span className="tt-story-loading">Opening the story…</span>
      </section>
    );

  const page = pages[index];
  const onTap = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    step(tapTarget(index, count, (e.clientX - r.left) / r.width));
  };

  return (
    <section className="tt-story" aria-roledescription="story" aria-label={`${story.title}, a story from ${story.city}`}>
      <div className="tt-story-stage" onClick={onTap}>
        <AnimatePresence initial={false}>
          <m.div key={index} className="tt-story-page" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.32, ease: EASE }}>
            <Page page={page} story={story} count={count}
              onPlan={() => planIn(go, story.city)} onReplay={() => step(0)} onHome={() => go("home")} />
          </m.div>
        </AnimatePresence>
      </div>

      <header className="tt-story-top">
        <div className="tt-story-bars" role="progressbar" aria-label="Story progress" aria-valuemin={1} aria-valuemax={count}
          aria-valuenow={index + 1} aria-valuetext={`Page ${index + 1} of ${count}`}>
          {pages.map((_, n) => (
            <span key={n}>
              <m.i initial={false} animate={{ scaleX: n <= index ? 1 : 0 }}
                transition={{ duration: n === index ? 0.5 : 0.2, ease: EASE }} />
            </span>
          ))}
        </div>
        <div className="tt-story-bar">
          <span className="tt-story-brand">
            <b>TripTribe</b>
            <span>{story.city}</span>
          </span>
          <IconButton icon="x" label="Close story" variant="glass-photo" size={20} className="tt-story-close" onClick={close} />
        </div>
      </header>

      <div className="tt-story-nav">
        <button type="button" className="tt-story-step" aria-label="Previous page" disabled={index === 0} onClick={() => step(index - 1)} />
        <button type="button" className="tt-story-step" aria-label="Next page" disabled={index === count - 1} onClick={() => step(index + 1)} />
      </div>
    </section>
  );
}

function Drift({ src, className = "", position }) {
  return (
    <m.img className={className} src={src} alt="" style={position ? { objectPosition: position } : undefined}
      initial={{ scale: 1.08 }} animate={{ scale: 1 }} transition={{ duration: 7, ease: "easeOut" }} />
  );
}

function Page({ page, story, count, onPlan, onReplay, onHome }) {
  const { src: city, position: cityAt } = cityPhoto(story.city);
  if (page.kind === "cover") {
    const visits = story.visits?.length || 0, photos = story.photos?.length || 0;
    const meta = [visits && `${visits} ${visits === 1 ? "place" : "places"}`, photos && `${photos} ${photos === 1 ? "photo" : "photos"}`]
      .filter(Boolean)
      .join(" · ");
    const h = Math.round((typeof window !== "undefined" ? window.innerHeight : 844) * 0.8);
    return (
      <div className="tt-story-cover">
        <PhotoMelt src={city} height={h} position={cityAt} />
        <div className="tt-story-cover-body">
          <small className="tt-kicker">A story from {story.city}</small>
          <h1 className="tt-story-title">{story.title}</h1>
          {meta && <p className="tt-num">{meta}</p>}
          <span className="tt-story-hint">
            Tap to begin <TTIcon name="chev" size={16} />
          </span>
        </div>
      </div>
    );
  }
  if (page.kind === "visit") {
    const place = page.place;
    const src = place ? placePhoto(place).src : city;
    return (
      <div className="tt-story-visit">
        <img className="tt-story-backdrop" src={src} alt="" />
        <m.div className="tt-story-ticket-wrap" initial={{ y: 26, scale: 0.97 }} animate={{ y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}>
          <div className="tt-story-ticket">
            <div className="tt-story-ticket-ph">
              <Drift src={src} position={`${30 + ((page.n * 23) % 40)}% ${30 + ((page.n * 17) % 30)}%`} />
              <span>ADMIT ONE</span>
            </div>
            <div className="tt-story-ticket-bd">
              <small className="tt-num">STOP {page.n} OF {page.of}</small>
              <b>{page.name}</b>
              <p>{[place?.tag, story.city].filter(Boolean).join(" · ")}</p>
              {place?.note && <q>{place.note}</q>}
            </div>
          </div>
          <Postmark city={story.city} />
        </m.div>
      </div>
    );
  }
  if (page.kind === "photo") {
    return (
      <div className="tt-story-photo">
        <Drift src={page.src} className="tt-story-full" />
        <div className="tt-story-photo-cap">
          <small className="tt-kicker">
            From the journal{typeof page.day === "number" ? ` · Day ${page.day + 1}` : ""}
          </small>
          <span className="tt-num">
            Photo {page.n} of {page.of}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="tt-story-end">
      <Drift src={city} className="tt-story-full" position="50% 40%" />
      <div className="tt-story-end-body" onClick={keepButtons}>
        <small className="tt-kicker">Your turn</small>
        <h2 className="tt-story-end-h">Make your own {story.city} story</h2>
        <p>Choose your dates and who's coming, and we'll plan the days around what you love.</p>
        <Button variant="secondary" icon="plus" className="tt-story-cta" onClick={onPlan}>
          Plan a trip to {story.city}
        </Button>
        <div className="tt-story-end-row">
          <Button variant="glass" icon="play" onClick={onReplay}>
            Replay
          </Button>
          <Button variant="glass" icon="home" onClick={onHome}>
            TripTribe home
          </Button>
        </div>
      </div>
    </div>
  );
}

// The "visited" postmark struck across the ticket corner.
function Postmark({ city }) {
  const name = String(city || "").toUpperCase();
  return (
    <svg className="tt-story-postmark" viewBox="0 0 132 64" aria-hidden="true">
      <circle cx="32" cy="32" r="28" />
      <circle cx="32" cy="32" r="22" strokeDasharray="1.5 2.5" />
      <text x="32" y="29" textAnchor="middle">VISITED</text>
      <text x="32" y="40" textAnchor="middle">{name.length > 9 ? name.slice(0, 9) : name}</text>
      <path d="M66 18 q7 -5 14 0 t14 0 t14 0 t14 0" />
      <path d="M66 32 q7 -5 14 0 t14 0 t14 0 t14 0" />
      <path d="M66 46 q7 -5 14 0 t14 0 t14 0 t14 0" />
    </svg>
  );
}
