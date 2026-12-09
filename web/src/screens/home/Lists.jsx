import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { inr, monthName } from "../../app/format.js";
import { Faces } from "../../app/common.jsx";
import { PACE_LABEL } from "./styles.js";
import { EmptyStamp, Postmark, Stamp } from "./Stamp";
import { listItem } from "./Cards";
import { tripWhen } from "./pick.js";

const WEEKDAY = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const wd = (iso) => WEEKDAY[new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay()];

// Join a day: community days out with a spare seat.
export function JoinDays({ posts, busy, onJoin, onHost }) {
  if (posts && !posts.length)
    return (
      <div className="tt-home-joins-empty">
        <span className="tt-home-date is-blank" aria-hidden="true">
          <small>ANY</small>
          <b>+</b>
        </span>
        <span className="tt-home-joins-empty-tx">
          <b>No open days yet</b>
          <span>Host one and travellers nearby can ask to join you.</span>
        </span>
        <Pressable className="tt-home-btn" onClick={onHost}>
          Host a day
        </Pressable>
      </div>
    );
  return (
    <div className="tt-home-joins">
      {(posts || []).map((p, i) => {
        const state = p.mine ? "Yours" : p.status === "Accepted" ? "You're in" : p.status ? "Requested" : null;
        return (
          <m.div key={p.id} className="tt-home-join" {...listItem(i)}>
            <span className="tt-home-date" aria-label={p.date}>
              <small>{wd(p.date)}</small>
              <b className="tt-num">{+p.date.slice(8)}</b>
            </span>
            <span className="tt-home-join-tx">
              <strong>{p.title}</strong>
              <span className="tt-home-join-meta">
                <Faces names={[p.host || "Host"]} size={26} />
                <span className="tt-num">
                  {p.city} · {p.capacity} {p.capacity === 1 ? "seat" : "seats"}
                </span>
              </span>
            </span>
            {state ? (
              <span className={"tt-home-join-state" + (state === "You're in" ? " is-in" : "")}>{state}</span>
            ) : (
              <Pressable className="tt-home-btn" onClick={() => onJoin(p)} disabled={busy === p.id} aria-label={`Ask to join ${p.title}`}>
                Join
              </Pressable>
            )}
          </m.div>
        );
      })}
    </div>
  );
}

// Hidden gems: rows with a + that adds the place to your trip there, or saves it.
export function GemRows({ gems, done, busy, onAdd, onOpen }) {
  return (
    <div className="tt-home-gems">
      {gems.map((p, i) => {
        const on = done.includes(p.id);
        return (
          <m.div key={p.id} className="tt-home-gem" {...listItem(i)}>
            <Pressable className="tt-home-gem-open" onClick={() => onOpen(p)} aria-label={`${p.name}, ${p.city}`}>
              <img className="tt-home-gem-pic" src={placePhoto(p).src} alt="" loading="lazy" />
              <span>
                <strong>{p.name}</strong>
                <span className="tt-num">
                  {p.city} · {p.tag.toLowerCase()} · {p.fee ? inr(p.fee) : "free"}
                </span>
              </span>
            </Pressable>
            <Pressable className={"tt-home-gem-add" + (on ? " is-on" : "")} onClick={() => onAdd(p)} disabled={busy === p.id}
              aria-label={on ? `${p.name}: added` : `Add ${p.name} to your trip or saved places`} aria-pressed={on}>
              <TTIcon name={on ? "check" : "plus"} size={21} />
            </Pressable>
          </m.div>
        );
      })}
    </div>
  );
}

// The stamp positions from the mockup (x1.3), left to right.
const SLOTS = [
  { left: "0.8%", top: 18, rotate: -6 },
  { left: "25.9%", top: 10, rotate: 3 },
  { left: "51%", top: 21, rotate: -3 },
  { left: "76.4%", top: 16, rotate: 4 },
];

// Your travel style: a stamps card. Stamps are the places you have been; the next trip is
// the dashed stamp still to collect. Opens Profile.
export function StyleCard({ style, stamps, today, tripCount, placeCount, onOpen }) {
  if (!style)
    return (
      <Pressable className="tt-home-style is-empty" onClick={onOpen}>
        <span className="tt-home-style-hd">
          <span>YOUR TRAVEL STYLE</span>
        </span>
        <b className="tt-home-style-name">Find your style</b>
        <span className="tt-home-style-line">Pick how you like to travel and every plan starts from it.</span>
        <span className="tt-home-style-foot">
          <span>Takes ten seconds</span>
          <span className="tt-home-style-go">
            Choose <TTIcon name="chev" size={16} />
          </span>
        </span>
      </Pressable>
    );
  const been = stamps.stamps;
  const shown = been.length ? been.map((s) => ({ city: s.city, faded: false })) : [{ city: style.city || "Jaipur", faded: true }];
  const traits = [...style.interests.slice(0, 2), PACE_LABEL[style.pace] || style.pace];
  const pm = stamps.postmark || today;
  return (
    <Pressable className="tt-home-style" onClick={onOpen} aria-label={`Your travel style: ${style.name}. Open your profile`}>
      <span className="tt-home-style-hd">
        <span>YOUR TRAVEL STYLE</span>
        <span className="tt-home-style-go">Tune</span>
      </span>
      <b className="tt-home-style-name">{style.name}</b>
      <span className="tt-home-style-line">{style.line}</span>
      <span className="tt-home-style-row" aria-hidden="true">
        {shown.slice(0, 3).map((s, i) => (
          <Stamp key={s.city} src={cityPhoto(s.city).src} label={s.city.toUpperCase()} value={[2, 2, 3][i]} faded={s.faded}
            style={{ left: SLOTS[i].left, top: SLOTS[i].top, transform: `rotate(${SLOTS[i].rotate}deg)` }} />
        ))}
        {stamps.next ? (
          <EmptyStamp label={stamps.next.city.toUpperCase()} sub={tripWhen(stamps.next, today)}
            style={{ left: SLOTS[3].left, top: SLOTS[3].top, transform: `rotate(${SLOTS[3].rotate}deg)` }} />
        ) : (
          <EmptyStamp label="NEXT" sub="plan one" style={{ left: SLOTS[3].left, top: SLOTS[3].top, transform: `rotate(${SLOTS[3].rotate}deg)` }} />
        )}
        <Postmark month={monthName(pm).toUpperCase()} year={pm.slice(0, 4)} style={{ left: "62%", top: 0 }} />
      </span>
      <span className="tt-home-style-traits">
        {traits.map((t, i) => (
          <React.Fragment key={t}>
            {i > 0 && <i />}
            {t}
          </React.Fragment>
        ))}
      </span>
      <span className="tt-home-style-foot">
        <span className="tt-num">
          {tripCount} {tripCount === 1 ? "trip" : "trips"}
          {placeCount ? ` · ${placeCount} places` : ""}
          {!been.length ? " · stamps fill in as you travel" : ""}
        </span>
        <span className="tt-home-style-go">
          Profile <TTIcon name="chev" size={16} />
        </span>
      </span>
    </Pressable>
  );
}
