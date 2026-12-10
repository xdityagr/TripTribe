import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Avatar } from "../../app/common.jsx";
import { cityPhoto } from "../../app/photos.js";
import { IconButton } from "../../kit/Button";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { Postmark } from "../home/Stamp";
import { styleByName } from "../home/styles.js";
import { passportLines } from "./logic.js";

// Where the progress dot was last drawn, so on the next step it travels from there.
let lastShown = null;
const travel = { duration: 0.5, delay: 0.1, ease: [0.32, 0.72, 0, 1] };

// Back, a dotted route with a dot per question, and "2 of 5". White, on the photo.
export function Progress({ i, n, onBack, mark }) {
  const X = Array.from({ length: n }, (_, j) => 8 + (j * 184) / Math.max(1, n - 1));
  const [from] = useState(() => (lastShown === null || lastShown >= n ? i : lastShown));
  useEffect(() => {
    lastShown = i;
  }, [i]);
  return (
    <div className="tt-onboarding-prog">
      {onBack ? <IconButton icon="chevl" label="Back" variant="glass-photo" onClick={onBack} /> : mark}
      <svg className="tt-onboarding-route" viewBox="0 0 200 16" aria-hidden="true">
        <path className="tt-onboarding-route-dash" d="M8 8H192" />
        <m.line className="tt-onboarding-route-done" x1="8" y1="8" y2="8" initial={{ x2: X[from] }} animate={{ x2: X[i] }} transition={travel} />
        {X.map((x, j) =>
          j < i ? <circle key={j} className="tt-onboarding-dot-done" cx={x} cy="8" r="4" /> : j > i ? <circle key={j} className="tt-onboarding-dot-todo" cx={x} cy="8" r="3.5" /> : null,
        )}
        <m.g initial={{ x: X[from] - X[i] }} animate={{ x: 0 }} transition={travel}>
          <circle className="tt-onboarding-dot-ring" cx={X[i]} cy="8" r="6" />
          <circle className="tt-onboarding-dot-done" cx={X[i]} cy="8" r="2" />
        </m.g>
      </svg>
      <span className="tt-onboarding-n" role="progressbar" aria-valuemin={1} aria-valuemax={n} aria-valuenow={i + 1} aria-label={`Question ${i + 1} of ${n}`}>
        {i + 1} of {n}
      </span>
    </div>
  );
}

// A card value: a skeleton bar until answered; pops in when a choice lands (pop), and is
// coral while it is the question being answered (now).
function Val({ value, now, pop, className = "", sk = "" }) {
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  if (!value) return <i className={"tt-onboarding-sk " + sk} />;
  return (
    <m.b key={pop ? value : "v"} className={`tt-onboarding-val ${className}${now ? " is-now" : ""}`}
      initial={first.current || !pop ? false : { scale: 0.7, opacity: 0, y: 5 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={springs.press}>
      {value}
    </m.b>
  );
}

function Face({ name, src, live }) {
  if (src || name) return <Avatar name={name || "?"} src={src} size={70} className={"tt-onboarding-face" + (live ? " is-now" : "")} />;
  return (
    <span className={"tt-onboarding-face is-empty" + (live ? " is-now" : "")} aria-hidden="true">
      <TTIcon name="camera" size={22} />
    </span>
  );
}

// The traveller card that fills in as you answer: photo, name, @username, home and the
// travel-style stamp, with machine lines along the foot. It becomes your passport in Profile.
export function Passport({ name, username, avatar, home, code, style, live, guest, stamped }) {
  const now = new Date();
  const [l1, l2] = passportLines({ name, code, username: guest ? null : username, guest, year: now.getFullYear() });
  const def = styleByName(style);
  return (
    <div className="tt-onboarding-passw">
      <div className="tt-onboarding-pass">
        <div className="tt-onboarding-pass-top">
          <span className="tt-onboarding-label">{guest ? "Traveller · guest" : "Traveller"}</span>
          <span className="tt-onboarding-pass-word">TripTribe</span>
        </div>
        <div className="tt-onboarding-pass-main">
          <Face name={name.trim()} src={avatar} live={live === "photo"} />
          <div className="tt-onboarding-pass-id">
            <span className="tt-onboarding-label">Name</span>
            <Val value={name.trim()} now={live === "name"} className="tt-onboarding-pass-name" sk="is-wide" />
            <div className="tt-onboarding-pass-sub">
              {!guest && <Val value={username ? "@" + username : ""} now={live === "username"} className="tt-onboarding-pass-user" />}
              <Val value={home ? code : ""} now={live === "home"} pop className="tt-onboarding-pass-code" sk="is-short" />
            </div>
          </div>
          <span className="tt-onboarding-pass-stamp">
            <AnimatePresence mode="popLayout" initial={false}>
              {def ? (
                <m.span key={def.name} className={"tt-onboarding-mini" + (live === "style" ? " is-now" : "")}
                  initial={{ scale: 1.5, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: 5 }} exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: "spring", stiffness: 480, damping: 22 }}>
                  <span className="tt-onboarding-mini-paper">
                    <span className="tt-onboarding-mini-img" style={{ backgroundImage: `url(${cityPhoto(def.city).small})` }} />
                  </span>
                </m.span>
              ) : (
                <m.span key="empty" className={"tt-onboarding-mini is-empty" + (live === "style" ? " is-now" : "")} exit={{ opacity: 0 }}>
                  Style
                </m.span>
              )}
            </AnimatePresence>
          </span>
        </div>
        <div className="tt-onboarding-pass-perf" />
        <div className="tt-onboarding-mrz" aria-hidden="true">
          <span>{l1}</span>
          <span>{l2}</span>
        </div>
      </div>
      <AnimatePresence>
        {stamped && (
          <m.span className="tt-onboarding-postmark" initial={{ scale: 1.9, opacity: 0, rotate: -24 }} animate={{ scale: 1, opacity: 1, rotate: -12 }}
            transition={{ type: "spring", stiffness: 520, damping: 17 }} aria-hidden="true">
            <Postmark month={now.toLocaleDateString("en-GB", { month: "short" }).toUpperCase()} year={now.getFullYear()} />
          </m.span>
        )}
      </AnimatePresence>
    </div>
  );
}
