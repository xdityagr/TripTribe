import React from "react";
import { useApp } from "../../app/context.js";
import { Pressable } from "../../kit/Pressable";
import { PostBody } from "../tribe/Cards";
import { ActionBar, Byline, Caption } from "./Social";
import { isPhotoPost, isTripPost, postContext } from "./posts.js";

// One post in the feed (or on its own page): who and when, the post itself by kind, then
// like / comment / share, the caption, and a way into the comments.
//   on: { like, comment, share, menu, join, decide, copy }, any of them optional
//   full: the post page (full-size photos, the whole caption, no comments link)
export function PostItem({ post, on = {}, copying = false, preview = false, full = false, eager = false, now }) {
  const { data, go } = useApp();
  const social = isPhotoPost(post) || isTripPost(post);
  const place = post.place && data.places[post.place];
  const context = postContext(post, data.places);
  const onContext = isPhotoPost(post) && (place || data.cities?.[post.city])
    ? () => go(place ? "place/" + place.id : "guide/" + encodeURIComponent(post.city))
    : null;
  // A double tap only ever likes (never unlikes), like every photo app.
  const likeIt = on.like ? () => !post.liked && on.like(post, true) : null;
  const kind = isPhotoPost(post) ? "photo" : isTripPost(post) ? "trip" : "kind";

  return (
    <article className={`tt-feed-post is-${kind}` + (preview ? " is-preview" : "")} aria-label={`Post by ${post.author.name}`}>
      <Byline post={post} context={context} onMenu={on.menu} onContext={onContext} preview={preview} now={now} />
      <div className="tt-feed-body">
        <PostBody post={post} preview={preview} eager={eager} full={full} onDoubleTap={likeIt}
          onJoin={on.join} onDecide={on.decide} onCopy={on.copy} copying={copying} />
      </div>
      {post.review !== "pending" && (
        <ActionBar post={post} onLike={preview ? null : on.like} onComment={preview ? null : on.comment}
          onShare={preview ? null : on.share} />
      )}
      {social && <Caption post={post} full={full} preview={preview} />}
      {!preview && !full && post.comments > 0 && (
        <Pressable as="a" href={"#post/" + encodeURIComponent(post.id)} className="tt-feed-clink">
          {post.comments === 1 ? "View 1 comment" : `View all ${post.comments.toLocaleString("en-IN")} comments`}
        </Pressable>
      )}
    </article>
  );
}

// A grey-free placeholder while a page loads: the byline and a photo frame, shimmering.
export function PostSkeleton({ tall = true }) {
  return (
    <div className="tt-feed-post is-skeleton" aria-hidden="true">
      <div className="tt-feed-by">
        <i className="tt-feed-sk is-face" />
        <span className="tt-feed-by-tx">
          <i className="tt-feed-sk" style={{ width: "42%", height: 13 }} />
          <i className="tt-feed-sk" style={{ width: "28%", height: 11, marginTop: 7 }} />
        </span>
      </div>
      <i className={"tt-feed-sk is-frame" + (tall ? "" : " is-short")} />
      <i className="tt-feed-sk" style={{ width: "36%", height: 14, marginTop: 14 }} />
    </div>
  );
}
