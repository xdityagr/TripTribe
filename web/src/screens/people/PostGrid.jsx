import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";

const KIND = { photo: "Photo", trip: "Trip", dayout: "Day out", gem: "Hidden gem", story: "Story", buddy: "Buddy", ride: "Ride", safety: "Safety" };
const kindLabel = (k) => KIND[k] || (k ? k[0].toUpperCase() + k.slice(1) : "Post");
const firstPhoto = (p) => {
  const ph = Array.isArray(p.photos) ? p.photos[0] : null;
  return ph ? ph.thumb || ph.url : null;
};

// Recent posts as a three-across grid. Photo posts show their first photo; trip posts their
// city; words-only posts become a small serif card. Each opens post/<id>.
export function PostGrid({ posts = [], go }) {
  return (
    <ul className="tt-account-grid" role="list">
      {posts.map((p, i) => {
        const src = firstPhoto(p) || (p.kind === "trip" && p.city ? cityPhoto(p.city).small : null);
        const many = Array.isArray(p.photos) && p.photos.length > 1;
        const words = p.text || p.title || p.caption || "";
        return (
          <m.li key={p.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: stagger(i), duration: 0.28, ease: [0.32, 0.72, 0, 1] }}>
            <Pressable className={"tt-account-tile" + (src ? "" : " is-words")} onClick={() => go(`post/${p.id}`)}
              aria-label={`${kindLabel(p.kind)}${p.city ? " in " + p.city : ""}: ${words.slice(0, 80) || "open"}`}>
              {src ? (
                <>
                  <img src={src} alt="" loading="lazy" decoding="async" />
                  {p.kind === "trip" && <span className="tt-account-tile-k">{p.city || "Trip"}</span>}
                  {many && (
                    <span className="tt-account-tile-many" aria-hidden="true">
                      <TTIcon name="camera" size={14} />
                      {p.photos.length}
                    </span>
                  )}
                </>
              ) : (
                <>
                  <small>{kindLabel(p.kind)}</small>
                  <b>{words.slice(0, 70) || kindLabel(p.kind)}</b>
                </>
              )}
            </Pressable>
          </m.li>
        );
      })}
    </ul>
  );
}
