import React from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { Faces, Monogram } from "../../app/common.jsx";
import { dayLabel } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { photoSpot } from "../place/spot.js";
import { Carousel, useDoubleTap } from "../feed/Carousel";
import { TripTicket } from "../feed/TripTicket";
import { isPhotoPost, isTripPost } from "../feed/posts.js";
import { accepted, dateBlock, joinState, kindOf, pending, spacesLabel } from "./feed.js";

// The body of a post, by kind. The byline (who, when, ⋯) and the like / comment / share bar
// sit around it in feed/PostItem. `preview` renders without actions (the composer's review).

function InReview({ post }) {
  if (post.review === "visible" || !post.review || !post.mine) return null;
  return <span className="tt-tribe-review">In review</span>;
}

// The Join button for someone else's post, or its state once asked.
function JoinButton({ post, onJoin }) {
  const reduce = useReducedMotion();
  const s = joinState(post);
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {s.done ? (
        <m.span key="done" className={"tt-tribe-state is-" + s.tone} initial={reduce ? false : { scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }} transition={springs.press}>
          {s.tone === "ok" && <TTIcon name="check" size={15} />}
          {s.label}
        </m.span>
      ) : (
        <m.span key="join" exit={reduce ? undefined : { scale: 0.85, opacity: 0 }}>
          <Pressable className="tt-tribe-join" disabled={!onJoin} onClick={() => onJoin?.(post)}>
            {s.label}
          </Pressable>
        </m.span>
      )}
    </AnimatePresence>
  );
}

// Requests to join your post: accept or decline each.
function Applicants({ post, onDecide }) {
  const waiting = pending(post);
  const inNames = (post.applicants || []).filter((a) => a.status === "Accepted").map((a) => a.name);
  const full = accepted(post) >= post.capacity;
  if (!waiting.length && !inNames.length) {
    return <p className="tt-tribe-apps-empty">No requests yet. People who ask to join show up here.</p>;
  }
  return (
    <div className="tt-tribe-apps">
      {inNames.length > 0 && (
        <div className="tt-tribe-apps-in">
          <Faces names={inNames} size={28} />
          <span>{inNames.length === 1 ? `${inNames[0]} is in` : `${inNames.length} people are in`}</span>
        </div>
      )}
      {waiting.map((a) => (
        <div key={a.key} className="tt-tribe-app">
          <Monogram name={a.name} size={36} />
          <span className="tt-tribe-app-name">
            <b>{a.name}</b>
            <small>asked to join</small>
          </span>
          <Pressable className="tt-tribe-decide is-no" disabled={!onDecide} onClick={() => onDecide?.(post, a, "Decline")}>
            Decline
          </Pressable>
          <Pressable className="tt-tribe-decide is-yes" disabled={!onDecide || full} onClick={() => onDecide?.(post, a, "Accept")}
            title={full ? "Every place is taken" : undefined}>
            Accept
          </Pressable>
        </div>
      ))}
    </div>
  );
}

// Join a day: a ticket with a date stub.
export function JoinCard({ post, onJoin, onDecide, preview = false }) {
  const { data, go } = useApp();
  const d = dateBlock(post.date);
  const place = post.place && data.places[post.place];
  return (
    <div className="tt-tribe-ticket">
      <div className="tt-tribe-ticket-in">
        <div className="tt-tribe-stub" aria-label={dayLabel(post.date)}>
          <small>{d.wd}</small>
          <b className="tt-num">{d.day}</b>
          <span>{d.mon}</span>
        </div>
        <div className="tt-tribe-ticket-bd">
          <h3>{post.title}</h3>
          {post.text && <p className="tt-tribe-text is-3">{post.text}</p>}
          {place && (
            <Pressable className="tt-tribe-place" disabled={preview} onClick={() => go("place/" + place.id)}>
              <TTIcon name="pin" size={15} />
              {place.name}
            </Pressable>
          )}
          <div className="tt-tribe-ticket-ft">
            <span className="tt-tribe-spaces tt-num">{post.mine ? `You're hosting · ${spacesLabel(post)}` : spacesLabel(post)}</span>
            <InReview post={post} />
            {!post.mine && <JoinButton post={post} onJoin={preview ? null : onJoin} />}
          </div>
        </div>
      </div>
      {post.mine && !preview && <Applicants post={post} onDecide={onDecide} />}
    </div>
  );
}

// Hidden gems and stories: their photos (or the place's), the title in serif, the words.
export function StoryCard({ post, preview = false, onDoubleTap, eager, full }) {
  const { data, go } = useApp();
  const place = post.place && data.places[post.place];
  const photo = place ? placePhoto(place) : cityPhoto(post.city);
  const k = kindOf(post.kind);
  const tap = useDoubleTap(preview ? null : onDoubleTap);
  // A real place photo is centred; a city photo is cropped differently for each post, so posts in one city vary.
  const spot = photo.google ? "center" : photoSpot(post.place || post.title || "");
  const overlay = (
    <>
      <span className="tt-tribe-badge">
        <TTIcon name={k.icon} size={15} />
        {k.label}
      </span>
      {place && (
        <Pressable className="tt-tribe-story-place" disabled={preview} onClick={() => go("place/" + place.id)}>
          <TTIcon name="pin" size={15} />
          <span>{place.name}</span>
          <TTIcon name="chev" size={15} />
        </Pressable>
      )}
    </>
  );
  return (
    <div className="tt-tribe-story">
      {post.photos?.length ? (
        <Carousel photos={post.photos} alt={post.title} eager={eager} full={full} onDoubleTap={preview ? null : onDoubleTap}
          className="tt-tribe-story-frame">
          {overlay}
        </Carousel>
      ) : (
        <div className="tt-tribe-story-ph" onPointerUp={tap.onPointerUp}>
          <img src={photo.small || photo.src} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false}
            style={{ objectPosition: spot, transformOrigin: spot }} />
          {overlay}
          {tap.layer}
        </div>
      )}
      <div className="tt-tribe-story-bd">
        <h3 className="tt-serif">{post.title}</h3>
        {post.text && <p className={"tt-tribe-text" + (full ? "" : " is-4")}>{post.text}</p>}
        <InReview post={post} />
      </div>
    </div>
  );
}

// Buddies and carpools: the day, what they're after, and how many they're looking for.
export function CompanyCard({ post, onJoin, onDecide, preview = false }) {
  const k = kindOf(post.kind);
  return (
    <div className="tt-tribe-co">
      <span className="tt-tribe-co-kind">
        <TTIcon name={k.icon} size={15} />
        {k.label} · {dayLabel(post.date)}
      </span>
      <h3>{post.title}</h3>
      {post.text && <p className="tt-tribe-text is-3">{post.text}</p>}
      <div className="tt-tribe-co-ft">
        <span className="tt-tribe-spaces tt-num">{spacesLabel(post)}</span>
        <InReview post={post} />
        {!post.mine && <JoinButton post={post} onJoin={preview ? null : onJoin} />}
      </div>
      {post.mine && !preview && <Applicants post={post} onDecide={onDecide} />}
    </div>
  );
}

// A safety note you sent, waiting for a reviewer.
export function SafetyCard({ post }) {
  return (
    <div className="tt-tribe-safety">
      <div className="tt-tribe-co-top">
        <span className="tt-tribe-safety-ic">
          <TTIcon name="info" size={22} />
        </span>
        <b>{post.title}</b>
      </div>
      {post.text && <p className="tt-tribe-text is-3">{post.text}</p>}
      <p className="tt-tribe-safety-fine">A reviewer reads safety notes before anyone else sees them.</p>
    </div>
  );
}

// Photos: the carousel, edge to edge in its rounded frame.
export function PhotoCard({ post, onDoubleTap, eager, full, preview }) {
  return (
    <Carousel photos={post.photos} alt={post.text ? post.text.slice(0, 80) : `Photo by ${post.author?.name || "a traveller"}`}
      eager={eager} full={full} onDoubleTap={preview ? null : onDoubleTap} className="tt-feed-photo" />
  );
}

export function PostBody(props) {
  const p = props.post;
  if (isPhotoPost(p)) return <PhotoCard {...props} />;
  if (isTripPost(p)) return <TripTicket {...props} />;
  if (p.kind === "Join a day") return <JoinCard {...props} />;
  if (p.kind === "Hidden gem" || p.kind === "Travel story") return <StoryCard {...props} />;
  if (p.kind === "Safety report") return <SafetyCard {...props} />;
  return <CompanyCard {...props} />;
}
