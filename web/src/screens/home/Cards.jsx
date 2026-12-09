import React, { useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";
import { inr } from "../../app/format.js";
import { readiness, tripKicker, weatherLine } from "./pick.js";
import { useWeather } from "./hooks.js";

const ease = [0.32, 0.72, 0, 1];
export const listItem = (i) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.36, ease, delay: stagger(i) },
});

export function SectionHead({ title, sub, action, onAction, id }) {
  return (
    <div className="tt-home-sec">
      <div>
        <h2 id={id}>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action && (
        <Pressable className="tt-home-seeall" onClick={onAction}>
          {action}
        </Pressable>
      )}
    </div>
  );
}

// Your next trip: a slim card with how ready the plan is.
export function NextTripCard({ trip, today, onOpen }) {
  const ready = readiness(trip);
  const going = Array.isArray(trip.members) ? trip.members.length : null;
  return (
    <Pressable as="div" role="link" tabIndex={0} className="tt-home-next" onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()} aria-label={`${trip.title}, ${tripKicker(trip, today).toLowerCase()}. Open the trip`}>
      <span className="tt-home-next-th" style={{ backgroundImage: `url(${cityPhoto(trip.city).src})` }} />
      <span className="tt-home-next-tx">
        <small className="tt-num">{tripKicker(trip, today)}</small>
        <strong>{trip.title}</strong>
        <span className="tt-home-next-bar" aria-hidden="true">
          <i style={{ width: ready + "%" }} />
        </span>
        <span className="tt-home-next-meta">
          <span className="tt-num">Plan {ready}% ready</span>
          {going != null && <span className="tt-num">{going} going</span>}
        </span>
      </span>
      <span className="tt-home-next-chev" aria-hidden="true">
        <TTIcon name="chev" size={21} />
      </span>
    </Pressable>
  );
}

// First run (or nothing coming up): an admission ticket that starts the plan flow.
export function FirstTripCard({ city, first, onPlan }) {
  return (
    <Pressable className="tt-home-first" onClick={onPlan}>
      <span className="tt-home-first-tk">
        <span className="tt-home-first-stub" style={{ backgroundImage: `url(${cityPhoto(city).src})` }}>
          <span>ADMIT ONE</span>
        </span>
        <span className="tt-home-first-body">
          <small>{first ? "START HERE" : "NOTHING PLANNED YET"}</small>
          <b>{first ? "Plan your first trip" : "Plan your next trip"}</b>
          <span>A few quick questions, then a day-by-day plan.</span>
          <span className="tt-home-first-cta">
            Start planning
            <TTIcon name="arrow" size={18} />
          </span>
        </span>
      </span>
    </Pressable>
  );
}

const NATIVE = {
  Kochi: ["കൊച്ചി", "ml"], Jaipur: ["जयपुर", "hi"], Udaipur: ["उदयपुर", "hi"],
  Panaji: ["पणजी", "kok"], Mysuru: ["ಮೈಸೂರು", "kn"], Delhi: ["दिल्ली", "hi"],
};

const DECK = {
  enter: { scale: 0.93, y: -10, opacity: 0.7 },
  center: { scale: 1, y: 0, x: 0, opacity: 1, rotate: 0, transition: { type: "spring", stiffness: 380, damping: 32 } },
  exit: (d) => ({ x: d * 420, rotate: d * 10, opacity: 0, transition: { duration: 0.32, ease } }),
};

// Popular this season: a deck of photo cards. Swipe the front card to see the next city.
export function SeasonDeck({ picks, places, cities, cityInfo, saved, onToggleSave, onOpen }) {
  const [front, setFront] = useState(0);
  const [dir, setDir] = useState(1);
  const dragged = useRef(false);
  const n = picks.length;
  if (!n) return null;
  const at = (k) => picks[(front + k) % n];
  const city = at(0);
  const backs = [n > 2 && at(2), n > 1 && at(1)].filter(Boolean);
  const advance = (d) => {
    setDir(d);
    setFront((f) => (f + 1) % n);
  };
  return (
    <div className="tt-home-deck">
      {backs.map((c, i) => (
        <span key={c} className={`tt-home-deck-back ${backs.length === 2 && i === 0 ? "b2" : "b1"}`}
          style={{ backgroundImage: `url(${cityPhoto(c).src})` }} aria-hidden="true" />
      ))}
      <AnimatePresence initial={false} custom={dir}>
        <m.div
          key={city}
          className="tt-home-deck-front"
          custom={dir}
          variants={DECK}
          initial="enter"
          animate="center"
          exit="exit"
          drag={n > 1 ? "x" : false}
          dragSnapToOrigin
          dragElastic={0.7}
          onDragStart={() => (dragged.current = true)}
          onDragEnd={(e, info) => {
            setTimeout(() => (dragged.current = false), 0);
            if (Math.abs(info.offset.x) > 90 || Math.abs(info.velocity.x) > 600) advance(info.offset.x < 0 ? -1 : 1);
          }}
        >
          <DeckFace city={city} places={places} cities={cities} info={cityInfo?.[city]} saved={saved.includes(city)}
            onToggleSave={() => onToggleSave(city)} onOpen={() => !dragged.current && onOpen(city)} />
        </m.div>
      </AnimatePresence>
    </div>
  );
}

function DeckFace({ city, places, cities, info, saved, onToggleSave, onOpen }) {
  const wx = weatherLine(useWeather(city));
  const count = Object.values(places || {}).filter((p) => p.city === city).length;
  const ideal = Math.min(3, Math.max(1, Math.round(count / 4)));
  const meta = info?.day_cost
    ? `${ideal} ${ideal === 1 ? "day" : "days"} ideal · from ${inr(info.day_cost)} a day`
    : cities?.[city]?.[1] || `${count} places to see`;
  const native = NATIVE[city];
  return (
    <>
      <span className="tt-home-deck-photo" style={{ backgroundImage: `url(${cityPhoto(city).src})` }} />
      <button type="button" className="tt-home-deck-open" onClick={onOpen} aria-label={`Open the ${city} guide`} />
      {wx && (
        <span className="tt-home-deck-wx tt-num" aria-label={`${wx.temp} degrees, ${wx.condition}`}>
          <TTIcon name={wx.icon} size={18} />
          {wx.temp}° · {wx.condition.toLowerCase()}
        </span>
      )}
      <Pressable className={"tt-home-deck-fav" + (saved ? " is-on" : "")} onClick={onToggleSave}
        aria-label={saved ? `Remove ${city} from saved` : `Save ${city}`} aria-pressed={saved}>
        <TTIcon name={saved ? "heartf" : "heart"} size={22} />
      </Pressable>
      <span className="tt-home-deck-info">
        {native && <span className="tt-home-native" lang={native[1]}>{native[0]}</span>}
        <b>{city}</b>
        <span className="tt-num">{meta}</span>
      </span>
      <span className="tt-home-deck-go" aria-hidden="true">
        <TTIcon name="arrow" size={26} />
      </span>
    </>
  );
}

// Travel by mood: four frosted photo tiles.
export function MoodTiles({ tiles, onOpen }) {
  return (
    <div className="tt-home-moods">
      {tiles.map((t, i) => (
        <m.div key={t.key} {...listItem(i)}>
          <Pressable className="tt-home-mood" onClick={() => onOpen(t)} aria-label={`${t.label}: ${t.count} places. Open the ${t.city} guide`}
            style={{ backgroundImage: `url(${cityPhoto(t.city).src})` }}>
            <span className="tt-home-mood-ic" aria-hidden="true">
              <TTIcon name="arrowne" size={18} />
            </span>
            <span className="tt-home-mood-lb">
              <b>{t.label}</b>
              <span className="tt-num">{t.count} places</span>
            </span>
          </Pressable>
        </m.div>
      ))}
    </div>
  );
}

// Weekend from your home city: a photo rail with rough travel times.
export function WeekendRail({ rows, onOpen }) {
  return (
    <div className="tt-home-rail" role="list">
      {rows.map((r, i) => (
        <m.div key={r.city} role="listitem" {...listItem(i)}>
          <Pressable className="tt-home-wk" onClick={() => onOpen(r.city)} aria-label={`${r.city}, ${r.label}`}>
            <img className="tt-home-wk-pic" src={cityPhoto(r.city).src} alt="" loading="lazy" />
            <b>{r.city}</b>
            <span>
              <TTIcon name={r.mode === "road" ? "car" : "plane"} size={17} />
              {r.label}
            </span>
          </Pressable>
        </m.div>
      ))}
    </div>
  );
}
