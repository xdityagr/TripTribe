import React, { useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { cityPhoto } from "../../app/photos.js";
import { Avatar } from "../../app/common.jsx";
import { firstName, monthName } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { springs, stagger } from "../../kit/motion.js";
import { Glyph } from "../tribe/Glyph";
import { latestShared, storyTrips } from "./stories.js";

const EASE = [0.32, 0.72, 0, 1];

// The row of oval story bubbles at the top of Tribe. "Your story" first, then stories from
// your tribe and this city (unwatched ones first, with a coral ring).
export function StoriesRow({ bubbles, city, onYours, onOpen }) {
  const { data } = useApp();
  const me = data.account;
  const mine = latestShared(data.trips || []);
  const myPhoto = mine ? cityPhoto(mine.city) : null;
  const myName = data.name && data.name !== "Traveller" ? data.name : "You";
  const empty = bubbles && bubbles.length === 0;

  return (
    <div className="tt-tribe-stories" role="list" aria-label="Stories">
      <m.div role="listitem" className="tt-tribe-bub is-mine" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE }}>
        <Pressable className={"tt-tribe-bub-oval" + (mine ? " has-photo" : " is-add")} onClick={onYours}
          aria-label={mine ? "Your story. Watch it or share another trip" : "Share a trip as your story"}>
          {mine ? (
            <span className="tt-tribe-bub-ring is-seen">
              <img src={myPhoto.small || myPhoto.src} alt="" style={{ objectPosition: myPhoto.position }} />
            </span>
          ) : (
            <Avatar name={myName} src={me?.avatar} size={50} you />
          )}
          <span className="tt-tribe-bub-plus" aria-hidden="true">
            <TTIcon name="plus" size={15} />
          </span>
        </Pressable>
        <b>Your story</b>
      </m.div>

      {bubbles === null &&
        [0, 1, 2].map((i) => (
          <div key={i} className="tt-tribe-bub is-ghost" aria-hidden="true">
            <i className="tt-tribe-bub-oval" />
            <i className="tt-tribe-bub-line" />
          </div>
        ))}

      {empty && (
        <m.p className="tt-tribe-stories-hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
          <b>Stories show up here</b>
          Trips your tribe and travellers in {city} share as stories. Tap <i>Your story</i> to share one of yours.
        </m.p>
      )}

      {(bubbles || []).map((s, i) => {
        const photo = s.cover ? { src: s.cover.thumb, position: "50% 50%" } : cityPhoto(s.city);
        const who = firstName(s.author.name);
        return (
          <m.div role="listitem" key={s.key} className="tt-tribe-bub" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04 + stagger(i + 1), duration: 0.3, ease: EASE }}>
            <Pressable className="tt-tribe-bub-oval" onClick={() => onOpen(s)}
              aria-label={`${s.author.name}'s story from ${s.city}${s.seen ? ", watched" : ""}`}>
              <span className={"tt-tribe-bub-ring" + (s.seen ? " is-seen" : "")}>
                <img src={photo.small || photo.src} alt="" loading="lazy" decoding="async" style={{ objectPosition: photo.position }} />
                <em>{s.city}</em>
              </span>
            </Pressable>
            <span className="tt-tribe-bub-who">
              <Avatar name={s.author.name} src={s.author.avatar} size={20} />
              <b>{who}</b>
            </span>
          </m.div>
        );
      })}
    </div>
  );
}

// "Your story": pick one of your trips; the places you visited and its photos become a story.
// Trips already shared can be watched (or brought up to date).
export function YourStorySheet({ open, onClose, onShared }) {
  const { data, go, notify, reload } = useApp();
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState(null);
  const trips = storyTrips(data.trips || []);

  const share = async (t) => {
    setBusy(t.id);
    try {
      const trip = await api("trips/" + t.id);
      const done = await api(`trips/${t.id}/action`, { op: "share", version: trip.version, day: 0, photos: true });
      await reload().catch(() => {});
      onShared?.();
      onClose();
      const key = done?.story;
      notify(`Your ${t.city} story is up for your tribe to watch.`, key ? { label: "Watch", onPress: () => go("story/" + key) } : undefined);
    } catch (e) {
      notify(e.status === 403 ? "Only the trip's organiser can share its story." : e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Your story">
      <div className="tt-tribe-mine">
        <p className="tt-tribe-mine-lead">
          Pick a trip. The places you visited and its journal photos become a story your tribe can tap through.
        </p>
        {trips.length === 0 ? (
          <div className="tt-tribe-mine-empty">
            <span className="tt-tribe-mine-empty-ic" aria-hidden="true">
              <TTIcon name="ticket2" size={26} />
            </span>
            <b>No trips yet</b>
            <span>Plan one, and once you're back it can be your first story.</span>
            <Pressable className="tt-tribe-join" onClick={() => (onClose(), go("plan"))}>
              Plan a trip
            </Pressable>
          </div>
        ) : (
          <ul className="tt-tribe-mine-list" role="list">
            {trips.map((t, i) => {
              const photo = cityPhoto(t.city);
              const days = t.duration || 1;
              return (
                <m.li key={t.id} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ ...springs.sheet, delay: stagger(i) }}>
                  <div className="tt-tribe-mine-row">
                    <img className="tt-tribe-mine-ph" src={photo.small || photo.src} alt="" loading="lazy"
                      style={{ objectPosition: photo.position }} />
                    <span className="tt-tribe-mine-tx">
                      <b>{t.title || t.city}</b>
                      <small className="tt-num">
                        {t.city} · {t.date ? monthName(t.date) + " · " : ""}
                        {days} {days === 1 ? "day" : "days"}
                      </small>
                      {t.state === "shared" && (
                        <span className="tt-tribe-mine-on">
                          <Glyph name="check" size={13} />
                          Shared
                        </span>
                      )}
                    </span>
                    {t.state === "shared" ? (
                      <span className="tt-tribe-mine-acts">
                        <Pressable className="tt-tribe-mine-btn is-light" onClick={() => (onClose(), go("story/" + t.story))}>
                          <TTIcon name="play" size={14} />
                          Watch
                        </Pressable>
                        {t.owner !== false && (
                          <Pressable className="tt-tribe-mine-redo" aria-label={`Update the ${t.city} story with the latest`}
                            disabled={!!busy} onClick={() => share(t)}>
                            {busy === t.id ? <i className="tt-feed-spin is-dark" /> : <Glyph name="refresh" size={18} />}
                          </Pressable>
                        )}
                      </span>
                    ) : t.state === "share" ? (
                      <Pressable className="tt-tribe-mine-btn" disabled={!!busy} onClick={() => share(t)}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <m.span key={busy === t.id ? "b" : "i"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            {busy === t.id ? "Sharing…" : "Share"}
                          </m.span>
                        </AnimatePresence>
                      </Pressable>
                    ) : (
                      <span className="tt-tribe-mine-lock">The organiser can share it</span>
                    )}
                  </div>
                </m.li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}
