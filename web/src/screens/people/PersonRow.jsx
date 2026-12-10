import React from "react";
import { m } from "motion/react";
import { Avatar } from "../../app/common.jsx";
import { Pressable } from "../../kit/Pressable";
import { IconButton } from "../../kit/Button";
import { stagger } from "../../kit/motion.js";
import { Glyph } from "./Glyph";
import { personLine, relationButton, relationNote } from "./relation.js";

// A small pill for an action on a person: "Add", "Requested", "Accept", "Invite"…
// tone: primary (ink) | quiet (outlined) | done (soft, with a check)
export function Pill({ icon, tone = "primary", busy, children, ...rest }) {
  return (
    <Pressable className={`tt-account-pill is-${tone}`} disabled={busy} aria-busy={busy || undefined} {...rest}>
      {icon && <Glyph name={icon} size={16} />}
      <span>{children}</span>
    </Pressable>
  );
}

// The relation action for a person row. Incoming requests get Accept plus a quiet decline.
export function RelationAction({ person, busy, onOp }) {
  const rel = person.relation;
  const b = relationButton(rel);
  const first = (person.name || person.username || "").split(" ")[0];
  if (rel === "self") return <span className="tt-account-you">You</span>;
  if (rel === "incoming")
    return (
      <span className="tt-account-pair">
        <IconButton icon="x" label={`Decline ${first}`} variant="soft" size={17} className="tt-account-decline" disabled={busy}
          onClick={() => onOp(person, "decline")} />
        <Pill icon="check" busy={busy} onClick={() => onOp(person, "accept")} aria-label={`Accept ${first} into your tribe`}>
          Accept
        </Pill>
      </span>
    );
  if (rel === "tribe")
    return (
      <span className="tt-account-pill is-done is-static">
        <Glyph name="check" size={15} />
        <span>Tribe</span>
      </span>
    );
  return (
    <Pill icon={b.icon} tone={b.tone} busy={busy} onClick={() => onOp(person, b.op)}
      aria-label={rel === "requested" ? `Cancel your request to ${first}` : `Add ${first} to your tribe`}>
      {b.short}
    </Pill>
  );
}

// A person: avatar, name, @username · home (or how you're connected), and an action on the right.
// Tapping the person opens their profile.
export function PersonRow({ person, i = 0, onOpen, action, note, avatarSize = 50 }) {
  const line = note ?? (personLine(person) || relationNote(person.relation));
  return (
    <m.li className="tt-account-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: stagger(i), duration: 0.28, ease: [0.32, 0.72, 0, 1] }}>
      <Pressable className="tt-account-row-open" onClick={onOpen} aria-label={`${person.name || person.username}, ${line}. Open profile`}>
        <Avatar name={person.name || person.username} src={person.avatar} size={avatarSize} />
        <span className="tt-account-row-tx">
          <b>{person.name || person.username}</b>
          {line && <small>{line}</small>}
        </span>
      </Pressable>
      {action}
    </m.li>
  );
}
