import React, { forwardRef } from "react";
import { AnimatePresence, m } from "motion/react";
import { useApp } from "../../app/context.js";
import { useSaved } from "../../app/saved.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { distanceLabel } from "../place/near.js";
import { metaLine, openStatus, placeFacts, ratingText } from "./card.js";
import { kindVars, typeLook } from "./kinds.js";
import { spotPhotoUrl } from "./photo-url.js";
import { SpotThumb } from "./Thumb";

// Saving a place from anywhere on the map. One per screen (MapScreen), so every heart agrees:
// catalogue places save with the app's saves, everything else stays on the map (map.saved).
export function useSpotSave(mapSaved) {
  const { go, notify } = useApp();
  const saved = useSaved();
  const isSaved = (spot) => (spot?.place ? saved.places.includes(spot.place.id) : mapSaved.has(spot?.id));
  const toggle = (spot) => {
    if (spot.place) {
      const now = saved.togglePlace(spot.place.id);
      notify(now ? `Saved ${spot.name}` : `Removed ${spot.name} from saved`, now ? { label: "See saved", onPress: () => go("saved") } : undefined);
    } else {
      const now = mapSaved.toggle(spot);
      notify(now ? `Saved ${spot.name}. It stays on your map.` : `Removed ${spot.name} from saved`);
    }
  };
  return { isSaved, toggle, places: saved.places };
}

export const Star = ({ size = 13 }) => <TTIcon name="star" size={size} className="tt-star" />;

// The heart on a photo: round glass, filled when saved, with a small spring when it changes.
// `quiet` keeps it out of the tab order and the accessibility tree (search results, where the
// row itself is the option and the place sheet saves it).
export function Heart({ spot, save, className = "", size = 16, quiet = false }) {
  const on = save.isSaved(spot);
  const a11y = quiet ? { "aria-hidden": true, tabIndex: -1 } : { "aria-label": on ? `Saved. Remove ${spot.name} from saved` : `Save ${spot.name}`, "aria-pressed": on };
  return (
    <Pressable className={"tt-heart " + className + (on ? " is-on" : "")} {...a11y}
      onClick={(e) => {
        e.stopPropagation();
        save.toggle(spot);
      }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={on ? "on" : "off"} className="tt-heart-ic" initial={{ scale: 0.4 }} animate={{ scale: 1 }}
          exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 16 }}>
          <TTIcon name={on ? "heartf" : "heart"} size={size} />
        </m.span>
      </AnimatePresence>
    </Pressable>
  );
}

// A photo filling its card, or the place's type tile when it has none of its own.
function Face({ spot, url, size }) {
  if (url) return <img className="tt-card-img" src={url} alt="" loading="lazy" decoding="async" draggable={false} />;
  const look = typeLook(spot);
  return (
    <span className="tt-card-bare tt-k" style={kindVars(look.palette)} aria-hidden="true">
      <TTIcon name={look.icon} size={size} />
    </span>
  );
}

// The Tribe picks carousel's card: 190 x 240, photo, rating, heart, serif name, "type · distance".
// Also a city (no rating, no heart) and your upcoming trip (`kicker`).
export const Poster = forwardRef(function Poster({ spot, title, line, url, chip, save, on, delay = 0, onPress, label, kicker }, ref) {
  const bare = !url;
  return (
    <div ref={ref} className={"tt-poster" + (bare ? " is-bare" : "") + (on ? " is-on" : "")} style={{ "--d": `${delay}ms` }}>
      <Pressable className="tt-poster-hit" aria-label={label} aria-pressed={on || undefined} onClick={onPress}>
        <Face spot={spot} url={url} size={46} />
        {!bare && <span className="tt-card-shade" aria-hidden="true" />}
        {chip && <span className="tt-photo-chip tt-poster-chip">{chip}</span>}
        <span className="tt-poster-tx">
          {kicker && <em>{kicker}</em>}
          <b>{title}</b>
          {line && <small className="tt-num">{line}</small>}
        </span>
      </Pressable>
      {save && spot && <Heart spot={spot} save={save} className="tt-poster-heart" size={15} />}
    </div>
  );
});

export function PickPoster({ spot, save, on, delay, onPress, refFor }) {
  const f = placeFacts(spot, null);
  const r = ratingText(f.rating);
  const line = [f.type, Number.isFinite(spot.km) ? distanceLabel(spot.km) : null].filter(Boolean).join(" · ");
  return (
    <Poster ref={refFor} spot={spot} title={spot.name} line={line} url={spotPhotoUrl(spot, 480)} save={save} on={on} delay={delay}
      onPress={onPress} label={[spot.name, spot.gem ? "hidden gem" : null, r ? `rated ${r}` : null, line].filter(Boolean).join(", ")}
      chip={r ? <><Star size={12} />{r}</> : spot.gem ? <><TTIcon name="spark" size={12} />Hidden gem</> : null} />
  );
}

// Open, closing soon or closed, as a dot and words.
export function Status({ status, short = false, className = "" }) {
  if (!status) return null;
  return (
    <span className={`tt-status is-${status.tone} ${className}`}>
      <i aria-hidden="true" />
      {short ? status.short : status.text}
    </span>
  );
}

// A layer list's card: the full width, 196 px, open-status pill, heart, serif name and
// "4.6 (1,284) · type · ₹₹ · 350 m". The search's top match is the same card, a little taller.
export function ListCard({ spot, save, now, onPress, delay = 0, tall = false, quietHeart = false, ...rest }) {
  const url = spotPhotoUrl(spot, 900);
  const f = placeFacts(spot, null);
  const status = openStatus(spot, null, now);
  const meta = metaLine(spot, f);
  const r = ratingText(f.rating);
  return (
    <div className={"tt-lcard" + (url ? "" : " is-bare") + (tall ? " is-tall" : "")} style={{ "--d": `${delay}ms` }}>
      <Pressable className="tt-lcard-hit" onClick={onPress} aria-label={[spot.name, meta, status?.text].filter(Boolean).join(", ")} {...rest}>
        <Face spot={spot} url={url} size={54} />
        {url && <span className="tt-card-shade" aria-hidden="true" />}
        {status && <Status status={status} short className="tt-photo-chip tt-lcard-status" />}
        <span className="tt-lcard-tx">
          <b>{spot.name}</b>
          {meta && <small className="tt-num">{r && <Star />}<span>{meta}</span></small>}
        </span>
      </Pressable>
      <Heart spot={spot} save={save} className="tt-lcard-heart" quiet={quietHeart} />
    </div>
  );
}

// A search result's row: photo or tile, serif name, "★ 4.7 (540) · Coffee shop · 1.1 km", open status.
export const SpotRow = forwardRef(function SpotRow({ spot, now, line, active, delay = 0, ...rest }, ref) {
  const f = placeFacts(spot, null);
  const r = ratingText(f.rating);
  const status = openStatus(spot, null, now);
  const meta = line ?? metaLine(spot, f, { price: false });
  return (
    <Pressable ref={ref} className={"tt-srow" + (active ? " is-active" : "")} style={{ "--d": `${delay}ms` }} {...rest}>
      <SpotThumb spot={spot} size={66} radius={18} />
      <span className="tt-srow-tx">
        <b>{spot.name}</b>
        {meta && <small className="tt-num">{r && line == null && <Star size={12} />}<span>{meta}</span></small>}
        <Status status={status} />
      </span>
    </Pressable>
  );
});
