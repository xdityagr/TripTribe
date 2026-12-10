import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { springs } from "../../kit/motion.js";
import { Glyph } from "./Glyph";

// The ⋯ sheet on a post: report or block for other people's posts, delete for yours.
// Block and delete ask once more before they happen. A report hides the post for you straight away;
// when three people report it, it's hidden for everyone until a reviewer looks.
export const REPORTED = "Reported. It's gone from your feed, and if others report it too, a reviewer checks it.";
export function PostMenu({ post: open, onClose, onAct }) {
  // Keep the last post while the sheet animates away.
  const last = useRef(open);
  if (open) last.current = open;
  const post = open || last.current;
  const who = post?.author?.name || post?.host || "them";
  const [confirm, setConfirm] = useState(null); // "block" | "delete"
  const [busy, setBusy] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    setConfirm(null);
    setBusy(false);
  }, [open?.id]);

  const run = async (op) => {
    setBusy(true);
    const ok = await onAct(post, op);
    setBusy(false);
    if (ok) onClose();
  };

  const items = !post
    ? []
    : post.mine
      ? [{ op: "delete", icon: "trash", label: "Delete post", sub: "It goes for everyone, with its likes and comments.", danger: true }]
      : [
          { op: "report", icon: "flag", label: "Report post", sub: "It's hidden for you now. If others report it too, a reviewer checks it." },
          { op: "block", icon: "block", label: `Block ${who}`, sub: "You won't see each other's posts.", danger: true },
        ];
  const slide = reduce ? {} : { initial: { opacity: 0, x: 24 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -24 }, transition: springs.sheet };

  return (
    <Sheet open={!!open} onClose={onClose} title={post?.title || (post?.mine ? "Your post" : `${who}'s post`)}>
      <AnimatePresence mode="wait" initial={false}>
        {!confirm ? (
          <m.div key="list" className="tt-tribe-menu" {...slide}>
            {items.map((it) => (
              <Pressable key={it.op} className={"tt-tribe-menu-row" + (it.danger ? " is-danger" : "")} disabled={busy}
                onClick={() => (it.op === "report" ? run("report") : setConfirm(it.op))}>
                <span className="tt-tribe-menu-ic">
                  <Glyph name={it.icon} size={21} />
                </span>
                <span className="tt-tribe-menu-tx">
                  <b>{it.label}</b>
                  <small>{it.sub}</small>
                </span>
              </Pressable>
            ))}
          </m.div>
        ) : (
          <m.div key="confirm" className="tt-tribe-confirm" {...slide}>
            <h3>{confirm === "delete" ? "Delete this post?" : `Block ${who}?`}</h3>
            <p>
              {confirm === "delete"
                ? "It disappears from the Tribe, and anyone who asked to join won't see it any more."
                : `Neither of you will see the other's posts or requests. ${who} isn't told.`}
            </p>
            <div className="tt-tribe-confirm-row">
              <Pressable className="tt-tribe-confirm-no" onClick={() => setConfirm(null)} disabled={busy}>
                Cancel
              </Pressable>
              <Pressable className="tt-tribe-confirm-yes" onClick={() => run(confirm)} disabled={busy}>
                {busy ? "One moment…" : confirm === "delete" ? "Delete" : "Block"}
              </Pressable>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}
