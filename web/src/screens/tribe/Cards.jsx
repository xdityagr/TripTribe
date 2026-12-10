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
import { accepted, dateBlock, joinState, kindOf, monthLabel, pending, spacesLabel } from "./feed.js";

// Feed cards. `preview` renders a card without its actions (the composer's review step).

function More({ post, onMenu, onPhoto = false }) {
  if (!onMenu) return null;
  return (
    <Pressable className={"tt-tribe-more" + (onPhoto ? " is-photo" : "")} aria-label={`More for ${post.title}`} onClick={() => onMenu(post)}>
      <TTIcon name="more" size={20} />
    </Pressable>
  );
}

function InReview({ post }) {
  if (post.review === "visible" || !post.mine) return null;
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
export function JoinCard({ post, onJoin, onMenu, onDecide, preview = false }) {
  const { data, go } = useApp();
  const d = dateBlock(post.date);
  const place = post.place && data.places[post.place];
  return (
    <article className="tt-tribe-ticket">
      <div className="tt-tribe-ticket-in">
        <div className="tt-tribe-stub" aria-label={dayLabel(post.date)}>
          <small>{d.wd}</small>
          <b className="tt-num">{d.day}</b>
          <span>{d.mon}</span>
        </div>
        <div className="tt-tribe-ticket-bd">
          <div className="tt-tribe-ticket-top">
            <h3>{post.title}</h3>
            {!preview && <More post={post} onMenu={onMenu} />}
          </div>
          {post.text && <p className="tt-tribe-text is-2">{post.text}</p>}
          {place && (
            <Pressable className="tt-tribe-place" disabled={preview} onClick={() => go("place/" + place.id)}>
              <TTIcon name="pin" size={15} />
              {place.name}
            </Pressable>
          )}
          <div className="tt-tribe-ticket-ft">
            <span className="tt-tribe-host">
              <Monogram name={post.host} size={28} you={post.mine} />
              <span className="tt-tribe-host-tx">
                <b>{post.mine ? "You're hosting" : post.host}</b>
                <small className="tt-num">{spacesLabel(post)}</small>
              </span>
            </span>
            <InReview post={post} />
            {!post.mine && <JoinButton post={post} onJoin={preview ? null : onJoin} />}
          </div>
        </div>
      </div>
      {post.mine && !preview && <Applicants post={post} onDecide={onDecide} />}
    </article>
  );
}

// Hidden gems and stories: the place's photo, the words, and who wrote it.
export function StoryCard({ post, onMenu, preview = false }) {
  const { data, go } = useApp();
  const place = post.place && data.places[post.place];
  const photo = place ? placePhoto(place) : cityPhoto(post.city);
  const k = kindOf(post.kind);
  return (
    <article className="tt-tribe-story">
      <div className="tt-tribe-story-ph" style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: photoSpot(post.place || post.title) }}>
        <span className="tt-tribe-badge">
          <TTIcon name={k.icon} size={15} />
          {k.label}
        </span>
        {!preview && <More post={post} onMenu={onMenu} onPhoto />}
        {place && (
          <Pressable className="tt-tribe-story-place" disabled={preview} onClick={() => go("place/" + place.id)}>
            <TTIcon name="pin" size={15} />
            <span>{place.name}</span>
            <TTIcon name="chev" size={15} />
          </Pressable>
        )}
      </div>
      <div className="tt-tribe-story-bd">
        <h3 className="tt-serif">{post.title}</h3>
        {post.text && <p className="tt-tribe-text is-4">{post.text}</p>}
        <div className="tt-tribe-by">
          <Monogram name={post.host} size={30} you={post.mine} />
          <span>
            <b>{post.mine ? "You" : post.host}</b>
            <small className="tt-num"> · {monthLabel(post.date)}</small>
          </span>
          <InReview post={post} />
        </div>
      </div>
    </article>
  );
}

// Buddies and carpools: a person, a day and how many they're looking for.
export function CompanyCard({ post, onJoin, onMenu, onDecide, preview = false }) {
  const k = kindOf(post.kind);
  return (
    <article className="tt-tribe-co">
      <div className="tt-tribe-co-top">
        <Monogram name={post.host} size={46} you={post.mine} />
        <span className="tt-tribe-co-who">
          <small>
            <TTIcon name={k.icon} size={14} />
            {post.kind} · {dayLabel(post.date)}
          </small>
          <b>{post.mine ? "You" : post.host}</b>
        </span>
        {!preview && <More post={post} onMenu={onMenu} />}
      </div>
      <h3>{post.title}</h3>
      {post.text && <p className="tt-tribe-text is-3">{post.text}</p>}
      <div className="tt-tribe-co-ft">
        <span className="tt-tribe-spaces tt-num">{spacesLabel(post)}</span>
        <InReview post={post} />
        {!post.mine && <JoinButton post={post} onJoin={preview ? null : onJoin} />}
      </div>
      {post.mine && !preview && <Applicants post={post} onDecide={onDecide} />}
    </article>
  );
}

// A safety note you sent, waiting for a reviewer.
export function SafetyCard({ post, onMenu, preview = false }) {
  return (
    <article className="tt-tribe-safety">
      <div className="tt-tribe-co-top">
        <span className="tt-tribe-safety-ic">
          <TTIcon name="info" size={22} />
        </span>
        <span className="tt-tribe-co-who">
          <small>Safety note · {monthLabel(post.date)}</small>
          <b>{post.title}</b>
        </span>
        {!preview && <More post={post} onMenu={onMenu} />}
      </div>
      {post.text && <p className="tt-tribe-text is-3">{post.text}</p>}
      <p className="tt-tribe-safety-fine">A reviewer reads safety notes before anyone else sees them.</p>
    </article>
  );
}

export function PostCard(props) {
  const kind = props.post.kind;
  if (kind === "Join a day") return <JoinCard {...props} />;
  if (kind === "Hidden gem" || kind === "Travel story") return <StoryCard {...props} />;
  if (kind === "Safety report") return <SafetyCard {...props} />;
  return <CompanyCard {...props} />;
}
