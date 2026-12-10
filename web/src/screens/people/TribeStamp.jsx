import React from "react";
import { m } from "motion/react";
import { Avatar } from "../../app/common.jsx";
import { cityPhoto } from "../../app/photos.js";
import { firstName } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { stagger } from "../../kit/motion.js";
import { tilt } from "../profile/stamps.js";

// Someone in your tribe as a perforated postage stamp: their cover city inside the perforations,
// their face pinned on the stamp, and their first name underneath. Opens their profile.
export function TribeStamp({ person, i = 0, onOpen }) {
  const p = cityPhoto(person.cover || person.home);
  const name = person.name || person.username;
  return (
    <m.li initial={{ opacity: 0, scale: 0.88, rotate: tilt(i) * 2 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 26, delay: 0.04 + stagger(i) }}>
      <Pressable className="tt-account-stamp-b" onClick={onOpen} aria-label={`${name}, @${person.username}${person.home ? ", " + person.home : ""}. Open profile`}>
        <span className="tt-account-stamp-w" style={{ "--tilt": tilt(i) + "deg" }}>
          <span className="tt-account-stamp">
            <span className="tt-account-stamp-img">
              <img src={p.small || p.src} alt="" loading="lazy" style={{ objectPosition: p.position }} />
              {person.home && <em>{person.home.toUpperCase()}</em>}
            </span>
          </span>
          <span className="tt-account-stamp-ava">
            <Avatar name={name} src={person.avatar} size={48} />
          </span>
        </span>
        <b>{firstName(name)}</b>
        <small>@{person.username}</small>
      </Pressable>
    </m.li>
  );
}

// Empty slots in the same shape, while your tribe is still to come (or loading).
export function StampSlot({ i = 0, loading = false }) {
  return (
    <li aria-hidden="true">
      <span className={"tt-account-stamp-slot" + (loading ? " is-loading" : "")} style={{ "--tilt": tilt(i) + "deg" }} />
    </li>
  );
}
