import React from "react";
import { AnimatePresence, m } from "motion/react";
import { useApp } from "../../app/context.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";

// The activity bell with an unread dot (data.unread). onPhoto: a glass circle for photo headers;
// otherwise a soft circle for white pages. Opens the activity screen.
export function Bell({ onPhoto = true, className = "" }) {
  const { data, go } = useApp();
  const unread = Math.max(0, Number(data?.unread) || 0);
  return (
    <Pressable
      className={`tt-account-bell ${onPhoto ? "is-photo" : "is-light"} ${className}`.trim()}
      aria-label={unread ? `Activity, ${unread} new` : "Activity"}
      onClick={() => go("activity")}
    >
      <TTIcon name="bell" size={21} />
      <AnimatePresence>
        {unread > 0 && (
          <m.i key="dot" className="tt-account-bell-dot" aria-hidden="true" initial={{ scale: 0 }} animate={{ scale: 1 }}
            exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 520, damping: 22 }} />
        )}
      </AnimatePresence>
    </Pressable>
  );
}
