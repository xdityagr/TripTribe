import React, { useRef, useState } from "react";
import { m } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { stagger } from "../../kit/motion.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { duration, monthName } from "../../app/format.js";
import { goodIn, searchPlaces, travelEstimate, cityNames } from "./places.js";

const Speech = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
const VIA = { road: ["car", "by road"], flight: ["plane", "flight"] };

function CityTile({ city, on, est, i, onPick }) {
  const [icon, how] = VIA[est?.mode] || [];
  return (
    <m.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + stagger(i), duration: 0.3 }}>
      <Pressable className={"tt-plan-tile" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => onPick(city)}
        style={{ backgroundImage: `url(${cityPhoto(city).src})` }}>
        {on && (
          <span className="tt-plan-ok">
            <TTIcon name="check" size={16} />
          </span>
        )}
        <b>{city}</b>
        {icon && (
          <small aria-label={`about ${duration(est.minutes)} ${how}`} title={`About ${duration(est.minutes)} ${how}, an estimate`}>
            <TTIcon name={icon} size={13} />
            {duration(est.minutes)}
          </small>
        )}
        {est?.mode === "here" && (
          <small>
            <TTIcon name="home" size={13} />
            Home
          </small>
        )}
      </Pressable>
    </m.div>
  );
}

export function Where({ draft, update, data, today }) {
  const [q, setQ] = useState("");
  const [listening, setListening] = useState(false);
  const input = useRef(null);
  const ref = draft.date || today;
  const good = goodIn(data, +ref.slice(5, 7));
  const tiles = draft.city && !good.includes(draft.city) ? [draft.city, ...good] : good;
  const results = searchPlaces(data, q);
  const pick = (city) => {
    update({ city });
    setQ("");
  };
  const surprise = () => {
    const pool = good.filter((c) => c !== draft.city);
    if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)]);
  };
  const listen = () => {
    const r = new Speech();
    r.lang = "en-IN";
    r.onresult = (e) => setQ(e.results[0][0].transcript.replace(/[.?!]$/, ""));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    setListening(true);
    r.start();
  };

  return (
    <>
      <div className="tt-plan-search" onClick={() => input.current?.focus()}>
        <TTIcon name="search" size={22} />
        <input ref={input} className="tt-plan-search-in" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search"
          placeholder={listening ? "Listening…" : "Search a city or a place"} aria-label="Search a city or a place" autoComplete="off" />
        {q ? (
          <IconButton icon="x" label="Clear search" size={18} onClick={() => setQ("")} />
        ) : (
          Speech && <IconButton icon="mic" label="Search by voice" size={22} className={listening ? "is-live" : ""} onClick={listen} />
        )}
      </div>

      {q.trim() ? (
        results.length ? (
          <ul className="tt-plan-results" aria-label="Results">
            {results.map((r, i) => (
              <m.li key={r.key} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.2 }}>
                <Pressable className="tt-plan-res" onClick={() => pick(r.city)}>
                  <span className="tt-plan-res-ph"
                    style={{ backgroundImage: `url(${(r.kind === "place" ? placePhoto(data.places[r.id]) : cityPhoto(r.city)).src})` }} />
                  <span className="tt-plan-res-tx">
                    <b>{r.title}</b>
                    <small>{r.sub}</small>
                  </span>
                  <TTIcon name="chev" size={18} />
                </Pressable>
              </m.li>
            ))}
          </ul>
        ) : (
          <p className="tt-plan-empty">
            Nothing by that name yet. TripTribe plans trips to {cityNames(data).join(", ")} for now.
          </p>
        )
      ) : (
        <>
          <div className="tt-plan-lab">
            <span>Good in {monthName(ref, true)}</span>
            <Pressable className="tt-plan-surprise" onClick={surprise}>
              <TTIcon name="spark" size={17} />
              Surprise me
            </Pressable>
          </div>
          <div className="tt-plan-tiles">
            {tiles.map((c, i) => (
              <CityTile key={c} city={c} i={i} on={draft.city === c} onPick={pick}
                est={data?.home ? travelEstimate(data, data.home, c) : null} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
