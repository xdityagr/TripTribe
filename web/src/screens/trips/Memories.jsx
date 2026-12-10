import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";
import { monthName } from "../../app/format.js";
import { memoryRoute } from "./list.js";

// Oval story bubbles for past trips (home.html .memories, x1.3). A bubble replays the
// shared story, or opens the trip's journal when the trip was never shared.
export function Memories({ trips, go }) {
  const anyStory = trips.some((t) => t.story);
  return (
    <section className="tt-trips-block" aria-labelledby="tt-trips-mem-h">
      <div className="tt-trips-sec is-stacked">
        <h2 id="tt-trips-mem-h">Memories</h2>
        <p>{anyStory ? "Tap one to replay the trip as a story" : "Tap one to look back through its journal"}</p>
      </div>
      <ul className="tt-trips-mem" role="list">
        {trips.map((t, i) => {
          const days = t.duration || 1;
          const when = `${monthName(t.date)} · ${days} ${days === 1 ? "day" : "days"}`;
          return (
            <m.li key={t.id} className="tt-trips-mem-item" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 + stagger(i), duration: 0.32, ease: [0.32, 0.72, 0, 1] }}>
              <Pressable className="tt-trips-oval" onClick={() => go(memoryRoute(t))}
                aria-label={`${t.title}, ${when}. ${t.story ? "Replay the story" : "Open the journal"}`}>
                <img src={cityPhoto(t.city).src} alt="" loading="lazy" />
                <span className="tt-trips-oval-badge">
                  <TTIcon name={t.story ? "play" : "scroll"} size={t.story ? 14 : 16} />
                </span>
              </Pressable>
              <b>{t.city}</b>
              <span className="tt-num">{when}</span>
            </m.li>
          );
        })}
        <li className="tt-trips-mem-item">
          <Pressable className="tt-trips-oval is-add" onClick={() => go("plan")} aria-label="Plan a new trip">
            <TTIcon name="plus" size={22} />
          </Pressable>
          <b className="is-dim">Add a trip</b>
        </li>
      </ul>
    </section>
  );
}
