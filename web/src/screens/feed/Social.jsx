import React, { useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Avatar } from "../../app/common.jsx";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { Glyph } from "../tribe/Glyph";
import { timeAgo, timeAgoLong, postedAt } from "./posts.js";

const BOUNCE = { type: "spring", stiffness: 560, damping: 15 };
const ROLL = { type: "spring", stiffness: 520, damping: 34 };

// A person's name or face that opens their profile. Posts from before accounts have no
// username, so they stay plain.
export function UserLink({ author, className = "", children, label, disabled }) {
  if (!author?.username || disabled) return <span className={className}>{children}</span>;
  return (
    <Pressable as="a" href={"#user/" + encodeURIComponent(author.username)} className={className}
      aria-label={label || `${author.name}, @${author.username}`}>
      {children}
    </Pressable>
  );
}

// A number that rolls up or down when it changes.
export function RollingCount({ value, className = "" }) {
  const reduce = useReducedMotion();
  const prev = useRef(value);
  const up = value >= prev.current;
  if (prev.current !== value) prev.current = value;
  return (
    <span className={"tt-feed-roll tt-num " + className}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.span key={value} initial={reduce ? { opacity: 0 } : { y: up ? 14 : -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { y: up ? -14 : 14, opacity: 0 }} transition={ROLL}>
          {value.toLocaleString("en-IN")}
        </m.span>
      </AnimatePresence>
    </span>
  );
}

export function LikeButton({ liked, likes, onToggle, disabled }) {
  const reduce = useReducedMotion();
  return (
    <Pressable className={"tt-feed-act is-like" + (liked ? " is-on" : "")} aria-pressed={liked} disabled={disabled}
      aria-label={liked ? `Unlike. ${likes} ${likes === 1 ? "like" : "likes"}` : `Like. ${likes} ${likes === 1 ? "like" : "likes"}`}
      onClick={onToggle}>
      <m.span key={liked ? "on" : "off"} className="tt-feed-heart" initial={liked && !reduce ? { scale: 0.55 } : false}
        animate={{ scale: 1 }} transition={BOUNCE}>
        <TTIcon name={liked ? "heartf" : "heart"} size={26} />
      </m.span>
      {likes > 0 && <RollingCount value={likes} />}
    </Pressable>
  );
}

// Who posted, when, and where. The ⋯ menu sits on the right.
export function Byline({ post, context, onMenu, onContext, preview, now }) {
  const { author } = post;
  const at = postedAt(post);
  return (
    <header className="tt-feed-by">
      <UserLink author={author} className="tt-feed-by-face" disabled={preview} label={`${author.name}'s profile`}>
        <Avatar name={author.name} src={author.avatar} size={42} you={post.mine} />
      </UserLink>
      <div className="tt-feed-by-tx">
        <span className="tt-feed-by-top">
          <UserLink author={author} className="tt-feed-by-name" disabled={preview}>
            {author.name}
          </UserLink>
          {at && (
            <time className="tt-feed-by-time tt-num" dateTime={new Date(at).toISOString()} title={timeAgoLong(at, now)}>
              {timeAgo(at, now)}
            </time>
          )}
        </span>
        <span className="tt-feed-by-sub">
          {onContext && !preview ? (
            <button type="button" className="tt-feed-by-ctx" onClick={onContext}>
              <TTIcon name="pin" size={13} />
              {context}
            </button>
          ) : (
            <span>{context}</span>
          )}
          {post.visibility === "tribe" && (
            <span className="tt-feed-by-vis">
              <Glyph name="lock" size={12} />
              Tribe
            </span>
          )}
        </span>
      </div>
      {onMenu && !preview && (
        <Pressable className="tt-feed-more" aria-label={`More for ${author.name}'s post`} onClick={() => onMenu(post)}>
          <TTIcon name="more" size={21} />
        </Pressable>
      )}
    </header>
  );
}

// Like, comment, share; anything else (a Join button) at the end.
export function ActionBar({ post, onLike, onComment, onShare, children }) {
  return (
    <div className="tt-feed-acts">
      <LikeButton liked={post.liked} likes={post.likes} onToggle={() => onLike?.(post, !post.liked)} disabled={!onLike} />
      <Pressable className="tt-feed-act" disabled={!onComment}
        aria-label={post.comments ? `${post.comments} ${post.comments === 1 ? "comment" : "comments"}. Add one` : "Comment"}
        onClick={() => onComment?.(post)}>
        <Glyph name="comment" size={25} />
        {post.comments > 0 && <RollingCount value={post.comments} />}
      </Pressable>
      <Pressable className="tt-feed-act" aria-label="Share this post" disabled={!onShare} onClick={() => onShare?.(post)}>
        <TTIcon name="share" size={24} />
      </Pressable>
      <span className="tt-feed-acts-sp" />
      {children}
    </div>
  );
}

// The caption under a photo or trip: the name, then the words, three lines until you ask for more.
export function Caption({ post, full = false, preview }) {
  const [open, setOpen] = useState(full);
  const text = (post.text || "").trim();
  if (!text) return null;
  const long = text.length > 140 || text.split("\n").length > 3;
  return (
    <div className="tt-feed-cap-wrap">
      <p className={"tt-feed-cap" + (open || !long ? " is-open" : "")}>
        <UserLink author={post.author} className="tt-feed-cap-name" disabled={preview}>
          {post.author.name}
        </UserLink>{" "}
        {text}
      </p>
      {long && !open && (
        <button type="button" className="tt-feed-cap-more" onClick={() => setOpen(true)}>
          Read more
        </button>
      )}
    </div>
  );
}
