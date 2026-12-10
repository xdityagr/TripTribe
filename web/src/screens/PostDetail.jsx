import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { failure } from "../app/signin.js";
import { Avatar } from "../app/common.jsx";
import { cityPhoto } from "../app/photos.js";
import { IconButton } from "../kit/Button";
import { Pressable } from "../kit/Pressable";
import { TTIcon } from "../kit/icons";
import { springs, stagger } from "../kit/motion.js";
import { Glyph } from "./tribe/Glyph";
import { PostMenu, REPORTED } from "./tribe/PostMenu";
import { PostItem, PostSkeleton } from "./feed/PostItem";
import { UserLink } from "./feed/Social";
import { usePostActions } from "./feed/actions.js";
import { canDelete, postedAt, readComment, readPostReply, timeAgo, timeAgoLong } from "./feed/posts.js";
import { dropCached, patchCached, takeFocus } from "./feed/store.js";

const enc = encodeURIComponent;
const MAX = 500;

// One post on its own page (post/<id>): the whole post, its comments, and a comment bar
// that stays at the bottom. Shared links open here too.
export default function PostDetail({ id }) {
  const { data, back, go, notify } = useApp();
  const reduce = useReducedMotion();
  const [post, setPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [failed, setFailed] = useState(null);
  const [menu, setMenu] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [arming, setArming] = useState(null); // the comment whose delete is waiting for a second tap
  const input = useRef(null);
  const listEnd = useRef(null);
  const me = data.account?.username || null;
  const meName = data.name && data.name !== "Traveller" ? data.name : "You";
  const now = Date.now();

  const load = useCallback(async () => {
    setFailed(null);
    try {
      const r = readPostReply(await api("posts/" + enc(id)));
      setPost(r.post);
      setComments(r.comments);
    } catch (e) {
      setFailed({ message: e.message, gone: e.status === 404 || e.status === 403 });
    }
  }, [id]);
  useEffect(() => {
    setPost(null);
    setComments([]);
    if (!id) setFailed({ message: "This link is incomplete.", gone: true });
    else load();
  }, [id, load]);

  // "Comment" on a card opens the page with the comment box ready.
  useEffect(() => {
    if (post && takeFocus(post.id)) setTimeout(() => input.current?.focus({ preventScroll: false }), 380);
  }, [!!post]);

  // Changes here show on the post's card in the feed too.
  const update = useCallback(
    (pid, patch) => {
      setPost((p) => (p && p.id === pid ? { ...p, ...(typeof patch === "function" ? patch(p) : patch) } : p));
      patchCached(pid, patch);
    },
    [],
  );
  const actions = usePostActions(update);

  // The comment box grows with the text, up to four lines.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 112) + "px";
  }, [text]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const reply = await api(`posts/${enc(post.id)}/comments`, { text: body });
      const c = reply && reply.id !== undefined && reply.text !== undefined
        ? readComment(reply)
        : reply?.comment
          ? readComment(reply.comment)
          : null;
      if (c) setComments((list) => [...list, { ...c, mine: true, author: c.author.name === "Traveller" && !c.author.username ? { ...c.author, name: meName, avatar: data.account?.avatar || null } : c.author }]);
      else {
        const r = readPostReply(await api("posts/" + enc(post.id)));
        setComments(r.comments);
      }
      update(post.id, (p) => ({ comments: Number.isFinite(reply?.comments) ? reply.comments : (p.comments || 0) + 1 }));
      setText("");
      requestAnimationFrame(() => listEnd.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "end" }));
    } catch (e) {
      notify(e.status === 429 ? "That's a lot of comments at once. Give it a minute." : e.message);
    }
    setSending(false);
  };

  // Delete takes a second tap: the bin turns into a red "Delete".
  const remove = async (c) => {
    if (arming !== c.id) {
      setArming(c.id);
      return;
    }
    setArming(null);
    const before = comments;
    setComments((list) => list.filter((x) => x.id !== c.id));
    update(post.id, (p) => ({ comments: Math.max(0, (p.comments || 0) - 1) }));
    try {
      const reply = await api("comments/" + enc(c.id), { op: "delete" });
      if (Number.isFinite(reply?.comments)) update(post.id, { comments: reply.comments });
    } catch (e) {
      setComments(before);
      update(post.id, (p) => ({ comments: (p.comments || 0) + 1 }));
      notify(e.message);
    }
  };
  useEffect(() => {
    if (!arming) return;
    const t = setTimeout(() => setArming(null), 3200);
    return () => clearTimeout(t);
  }, [arming]);

  const act = async (p, op) => {
    try {
      await api("community/" + enc(p.id), { op });
      dropCached(p.id);
      notify(op === "delete" ? "Post deleted" : op === "block" ? `Blocked ${p.author.name}` : REPORTED);
      back("community");
      return true;
    } catch (e) {
      notify(...failure(e, go));
      return false;
    }
  };

  const join = async (p) => {
    update(p.id, { status: "Requested" });
    try {
      await api("community/" + enc(p.id), { op: "request" });
      notify(`Asked ${p.author.name} about ${p.title}`);
    } catch (e) {
      update(p.id, { status: null });
      notify(...failure(e, go));
    }
  };

  const title = post ? (post.mine ? "Your post" : `${post.author.name.split(" ")[0]}'s post`) : "Post";

  return (
    <section className="tt-post">
      <header className="tt-post-bar">
        <IconButton icon="chevl" label="Back" variant="soft" onClick={() => back("community")} />
        <h1>{title}</h1>
        {post ? (
          <IconButton icon="more" label="More for this post" variant="soft" onClick={() => setMenu(post)} />
        ) : (
          <span className="tt-post-bar-sp" />
        )}
      </header>

      {failed ? (
        failed.gone ? (
          <Gone onBack={() => go("community")} />
        ) : (
          <div className="tt-tribe-fail tt-post-g" role="alert">
            <b>The post didn't load</b>
            <span>{failed.message}</span>
            <Pressable className="tt-tribe-join" onClick={load}>
              Try again
            </Pressable>
          </div>
        )
      ) : !post ? (
        <div className="tt-post-g" role="status" aria-label="Opening the post">
          <PostSkeleton />
        </div>
      ) : (
        <>
          <div className="tt-post-g">
            <PostItem post={post} full eager now={now}
              on={{ ...actions, comment: () => input.current?.focus(), join }} copying={actions.copying === post.id} />
            {postedAt(post) && <p className="tt-post-when tt-num">{timeAgoLong(postedAt(post), now)}</p>}
          </div>

          <section className="tt-post-comments" aria-labelledby="tt-post-c-h">
            <h2 id="tt-post-c-h">
              Comments {comments.length > 0 && <span className="tt-num">{comments.length.toLocaleString("en-IN")}</span>}
            </h2>
            {comments.length === 0 ? (
              <div className="tt-post-none">
                <span className="tt-post-none-ic" aria-hidden="true">
                  <Glyph name="comment" size={24} />
                </span>
                <b>No comments yet</b>
                <span>{post.mine ? "When people reply, you'll see it here and in Activity." : `Say something nice to ${post.author.name.split(" ")[0]}.`}</span>
              </div>
            ) : (
              <ul className="tt-post-list" role="list">
                <AnimatePresence initial={false}>
                  {comments.map((c, i) => {
                    const at = postedAt(c);
                    const del = canDelete(c, post, me);
                    return (
                      <m.li key={c.id} className="tt-post-c" layout={reduce ? false : "position"}
                        initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, x: -24, height: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }}
                        transition={{ ...springs.sheet, delay: i < 6 ? stagger(i) : 0 }}>
                        <UserLink author={c.author} className="tt-post-c-face" label={`${c.author.name}'s profile`}>
                          <Avatar name={c.author.name} src={c.author.avatar} size={36} you={c.mine} />
                        </UserLink>
                        <div className="tt-post-c-tx">
                          <span className="tt-post-c-top">
                            <UserLink author={c.author} className="tt-post-c-name">
                              {c.author.name}
                            </UserLink>
                            {post.author.username && c.author.username === post.author.username && <span className="tt-post-c-op">Author</span>}
                            {at && (
                              <time className="tt-num" dateTime={new Date(at).toISOString()} title={timeAgoLong(at, now)}>
                                {timeAgo(at, now)}
                              </time>
                            )}
                          </span>
                          <p>{c.text}</p>
                        </div>
                        {del && (
                          <Pressable className={"tt-post-c-del" + (arming === c.id ? " is-armed" : "")} onClick={() => remove(c)}
                            aria-label={arming === c.id ? "Tap again to delete the comment" : "Delete comment"}>
                            <AnimatePresence mode="popLayout" initial={false}>
                              {arming === c.id ? (
                                <m.span key="sure" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                                  Delete
                                </m.span>
                              ) : (
                                <m.span key="bin" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                  <Glyph name="trash" size={18} />
                                </m.span>
                              )}
                            </AnimatePresence>
                          </Pressable>
                        )}
                      </m.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
            <div ref={listEnd} className="tt-post-end" />
          </section>

          {!data.account ? (
            <div className="tt-post-say is-guest">
              <span>Make an account to comment and like.</span>
              <Pressable className="tt-tribe-join" onClick={() => go("welcome")}>
                Sign in
              </Pressable>
            </div>
          ) : (
          <form className="tt-post-say" onSubmit={(e) => (e.preventDefault(), send())}>
            <Avatar name={meName} src={data.account?.avatar} size={36} you />
            <label className="tt-post-say-box">
              <span className="tt-feed-sr">Add a comment</span>
              <textarea ref={input} rows={1} value={text} maxLength={MAX} placeholder={`Comment as ${meName.split(" ")[0]}…`}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    send();
                  }
                }} />
            </label>
            <AnimatePresence initial={false}>
              {(text.trim() || sending) && (
                <m.button key="send" type="submit" className="tt-post-send" aria-label="Post comment" disabled={sending}
                  initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
                  whileTap={{ scale: 0.9 }} transition={springs.press}>
                  {sending ? <i className="tt-feed-spin" /> : <Glyph name="send" size={20} />}
                </m.button>
              )}
            </AnimatePresence>
          </form>
          )}
        </>
      )}

      <PostMenu post={menu} onClose={() => setMenu(null)} onAct={act} />
    </section>
  );
}

// The post was deleted, or its author blocked you, or it's only for their tribe.
function Gone({ onBack }) {
  const photo = cityPhoto("Udaipur");
  return (
    <div className="tt-post-g">
      <div className="tt-tribe-empty is-gone">
        <img className="tt-tribe-empty-ph" src={photo.src} alt="" style={{ objectPosition: photo.position }} />
        <div className="tt-tribe-empty-tx">
          <small className="tt-kicker">Post</small>
          <b className="tt-serif">This post isn't here any more</b>
          <span>It may have been deleted, or shared only with its author's tribe.</span>
          <Pressable className="tt-tribe-join is-light" onClick={onBack}>
            <TTIcon name="tribe" size={18} />
            Back to the Tribe
          </Pressable>
        </div>
      </div>
    </div>
  );
}
