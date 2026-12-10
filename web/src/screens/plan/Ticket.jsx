import React, { useEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { IconButton } from "../../kit/Button";
import { springs } from "../../kit/motion.js";
import { inr } from "../../app/format.js";
import { STEPS, vibeLabel, perDayOf } from "./draft.js";
import { tripDays, compactRange } from "./dates.js";
import { whoLabel } from "./people.js";
import { cityCode, travelEstimate } from "./places.js";

// Where the progress dot was last drawn, so on the next step it travels from there.
let lastShown = null;
const X = [8, 54, 100, 146, 192];
const travel = { duration: 0.5, delay: 0.12, ease: [0.32, 0.72, 0, 1] };

export function Progress({ step, onClose }) {
  const i = STEPS.indexOf(step);
  const [from] = useState(() => (lastShown === null ? i : lastShown));
  useEffect(() => {
    lastShown = i;
  }, [i]);
  return (
    <div className="tt-plan-prog">
      <IconButton icon="x" label="Close" variant="soft" size={21} className="tt-plan-x" onClick={onClose} />
      <svg className="tt-plan-route" viewBox="0 0 200 16" aria-hidden="true">
        <path className="tt-plan-route-dash" d="M8 8H192" />
        <m.line className="tt-plan-route-done" x1="8" y1="8" y2="8" initial={{ x2: X[from] }} animate={{ x2: X[i] }} transition={travel} />
        {X.map((x, j) =>
          j < i ? <circle key={j} className="tt-plan-dot-done" cx={x} cy="8" r="4" /> : j > i ? <circle key={j} className="tt-plan-dot-todo" cx={x} cy="8" r="3.5" /> : null,
        )}
        <m.g initial={{ x: X[from] - X[i] }} animate={{ x: 0 }} transition={travel}>
          <circle className="tt-plan-dot-ring" cx={X[i]} cy="8" r="6" />
          <circle className="tt-plan-dot-done" cx={X[i]} cy="8" r="2" />
        </m.g>
      </svg>
      <span className="tt-plan-n">
        {i + 1} of {STEPS.length}
      </span>
    </div>
  );
}

// A ticket value that pops in when it changes (not on first paint).
function Val({ value, now }) {
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  if (!value) return <i className="tt-plan-sk" />;
  return (
    <m.b key={value} className={"tt-plan-val" + (now ? " is-now" : "")} initial={first.current ? false : { scale: 0.7, opacity: 0, y: 5 }}
      animate={{ scale: 1, opacity: 1, y: 0 }} transition={springs.press}>
      {value}
    </m.b>
  );
}

const FIELD = { where: "to", when: "dates", who: "who", vibe: "vibe", budget: "budget" };

// The boarding pass that fills in as you answer; the field being answered is coral.
export function Ticket({ draft, data, step }) {
  const live = FIELD[step];
  const has = (s) => draft.answered.includes(s) || step === s;
  const home = data?.home || null;
  const est = home && draft.city ? travelEstimate(data, home, draft.city) : null;
  const via = est?.mode === "road" ? "car" : est?.mode === "here" ? "home" : "plane";
  const days = tripDays(draft);
  const fields = [
    ["dates", "Dates", draft.date ? compactRange(draft.date, days) : ""],
    ["who", "Who", has("who") ? whoLabel(draft.group, draft.count) : ""],
    ["vibe", "Vibe", has("vibe") ? vibeLabel(draft.interests, draft.pace) : ""],
    ["budget", "Per day", has("budget") && draft.city ? inr(perDayOf(draft, data)) : ""],
  ];
  return (
    <div className="tt-plan-tkw">
      <div className="tt-plan-tk">
        <div className="tt-plan-tk-rt">
          <div>
            <b>{home ? cityCode(home, data.home_cities) : "YOU"}</b>
            <small>{home || "Home"}</small>
          </div>
          <div className="tt-plan-tk-mid">
            <span>
              <TTIcon name={via} size={14} />
            </span>
          </div>
          <div className={"tt-plan-tk-to" + (draft.city ? "" : " is-tbd")}>
            <Val value={draft.city ? cityCode(draft.city, data?.home_cities) : ""} now={live === "to"} />
            <small>{draft.city || "Pick a city"}</small>
          </div>
        </div>
        <div className="tt-plan-tk-perf" />
        <dl className="tt-plan-tk-st">
          {fields.map(([key, label, value]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                <Val value={value} now={live === key} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
