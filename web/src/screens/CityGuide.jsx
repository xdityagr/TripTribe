import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { duration, inr, rangeLabel, todayIso } from "../app/format.js";
import { cityPhoto, placePhoto } from "../app/photos.js";
import { useSaved } from "../app/saved.js";
import { BackButton } from "../app/common.jsx";
import { IconButton } from "../kit/Button";
import { Chip } from "../kit/Chip";
import { Pressable } from "../kit/Pressable";
import { TTIcon } from "../kit/icons";
import { PhotoMelt } from "../kit/PhotoMelt";
import { springs, stagger } from "../kit/motion.js";
import { MODE_ICON, groupByCategory, monthRibbon, monthsLabel, moodOf, moodsFor, seasonLine, startHere } from "./guide/moods.js";
import { firstSentence, nowMinutes, openState } from "./place/hours.js";
import { tripsInCity } from "./place/fit.js";
import { planTripTo } from "./place/useCityTrip.js";
import { photoSpot } from "./place/spot.js";

const rise = (i, reduce) =>
  reduce ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { ...springs.sheet, delay: stagger(i) } };

// City guide: what a mood tile or a city card opens. guide/<City>[/<mood>].
export default function CityGuide({ city }) {
  const { data, route } = useApp();
  const want = decodeURIComponent(city || "").toLowerCase();
  const name = Object.keys(data?.cities || {}).find((c) => c.toLowerCase() === want);
  if (!name) return <Missing />;
  const mood = route.split("/")[2];
  return <Guide key={name} city={name} initialMood={mood} />;
}

function Missing() {
  const { go } = useApp();
  return (
    <section className="tt-guide-missing">
      <div className="tt-guide-top is-light">
        <BackButton />
      </div>
      <h1 className="tt-serif">We don't have a guide for that city yet</h1>
      <p className="tt-mute">Home lists every city we cover.</p>
      <Pressable className="tt-guide-pill" onClick={() => go("home")}>Back to Home</Pressable>
    </section>
  );
}

function Guide({ city, initialMood }) {
  const { data, go, notify } = useApp();
  const reduce = useReducedMotion();
  const [state, line] = data.cities[city];
  const info = data.city_info?.[city];
  const photo = cityPhoto(city);
  const places = useMemo(() => Object.values(data.places).filter((p) => p.city === city), [city, data.places]);
  const moods = moodsFor(places);
  const [mood, setMood] = useState(() => (moods.some((x) => x.key === initialMood) ? initialMood : "all"));
  const shown = places.filter(moodOf(mood).match);
  const first = startHere(shown);
  const groups = groupByCategory(shown.filter((p) => p !== first));
  // A mood opened from Home starts selected; bring its chip into view.
  const moodRow = useRef(null);
  useEffect(() => {
    const row = moodRow.current, on = row?.querySelector(".is-on");
    if (row && on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - 20;
  }, []);
  const { cities: savedCities, places: savedPlaces, toggleCity, togglePlace } = useSaved();
  const cityOn = savedCities.includes(city);
  const today = todayIso();
  const trip = tripsInCity(data.trips || [], city, today)[0];

  const heartCity = () => {
    const now = toggleCity(city);
    notify(now ? `Saved ${city}` : `Removed ${city} from saved`, now ? { label: "See saved", onPress: () => go("saved") } : undefined);
  };
  const heartPlace = (p) => {
    const now = togglePlace(p.id);
    notify(now ? `Saved ${p.name}` : `Removed ${p.name} from saved`);
  };

  return (
    <article className="tt-guide">
      <PhotoMelt src={photo.src} position={photo.position}>
        <div className="tt-guide-top">
          <BackButton onPhoto fallback="home" />
          <span className="tt-guide-sp" />
          <Pressable className={"tt-guide-heart" + (cityOn ? " is-on" : "")} aria-pressed={cityOn}
            aria-label={cityOn ? `Saved ${city}. Remove it` : `Save ${city}`} onClick={heartCity}>
            <m.span key={String(cityOn)} className="tt-guide-heart-ic" initial={reduce || !cityOn ? false : { scale: 0.6 }}
              animate={{ scale: 1 }} transition={springs.press}>
              <TTIcon name={cityOn ? "heartf" : "heart"} size={21} />
            </m.span>
          </Pressable>
        </div>
        <header className="tt-guide-head">
          <div className="tt-guide-kick">{state} · City guide</div>
          <h1 className="tt-guide-name tt-serif">{city}</h1>
          <p className="tt-guide-line">{line}</p>
        </header>

        <div className="tt-guide-body">
          {info && (
            <m.div {...rise(0, reduce)}>
              <Season info={info} />
            </m.div>
          )}

          <m.div {...rise(1, reduce)}>
            {trip ? (
              <Pressable className="tt-guide-trip" onClick={() => go("trip/" + trip.id)}>
                <span className="tt-guide-trip-ph" style={{ backgroundImage: `url(${photo.src})` }} />
                <span className="tt-guide-trip-tx">
                  <small>Your trip</small>
                  <b>{trip.title}</b>
                  <span>{rangeLabel(trip.date, trip.duration)} · {trip.stops} {trip.stops === 1 ? "stop" : "stops"}</span>
                </span>
                <TTIcon name="chev" size={20} />
              </Pressable>
            ) : (
              <Pressable className="tt-guide-plan" onClick={() => planTripTo(city, go)}>
                <span>Plan a trip to {city}</span>
                <TTIcon name="arrow" size={21} />
              </Pressable>
            )}
          </m.div>

          <m.div {...rise(2, reduce)} ref={moodRow} className="tt-guide-moods" role="group" aria-label="Filter by mood">
            {moods.map((x) => (
              <Chip key={x.key} icon={x.icon} selected={mood === x.key} onToggle={() => setMood(x.key)} className="tt-guide-chip">
                {x.key === "all" ? "Everything" : x.label}
              </Chip>
            ))}
          </m.div>

          <AnimatePresence mode="wait" initial={false}>
            <m.div key={mood} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -6, transition: { duration: 0.12 } }} transition={springs.sheet}>
              {first && (
                <>
                  <div className="tt-guide-sec">
                    <h2>{mood === "all" ? "Start here" : moodOf(mood).label}</h2>
                    <span className="tt-num">{shown.length} {shown.length === 1 ? "place" : "places"}</span>
                  </div>
                  <Feature place={first} saved={savedPlaces.includes(first.id)} onHeart={() => heartPlace(first)} />
                </>
              )}
              {groups.map((g, i) => (
                <section key={g.tag} className="tt-guide-group" aria-label={g.title}>
                  <div className="tt-guide-sec">
                    <h2>{g.title}</h2>
                  </div>
                  <ul className="tt-guide-list">
                    {g.places.map((p) => (
                      <li key={p.id}>
                        <PlaceRow place={p} saved={savedPlaces.includes(p.id)} onHeart={() => heartPlace(p)} />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </m.div>
          </AnimatePresence>

          <p className="tt-guide-foot">From the TripTribe guide. Hours and fares are indicative; check before you go.</p>
        </div>
      </PhotoMelt>
    </article>
  );
}

// Best months on a year ribbon, then the day cost and the usual way around.
function Season({ info }) {
  const month = new Date().getMonth() + 1;
  const ribbon = monthRibbon(info.best_months, month);
  const lead = seasonLine(info.best_months, month);
  return (
    <section className="tt-guide-season" aria-label="When to go">
      <div className="tt-guide-season-top">
        <small>When to go</small>
        <b className="tt-num">{monthsLabel(info.best_months)}</b>
      </div>
      {info.season && <p className="tt-guide-season-note">{info.season}</p>}
      <ol className="tt-guide-ribbon" aria-label={"Best months: " + monthsLabel(info.best_months)}>
        {ribbon.map((c, i) => {
          // Runs are drawn within the year: January and December end their bars.
          const prev = i > 0 && ribbon[i - 1].best, next = i < 11 && ribbon[i + 1].best;
          const cls = ["tt-guide-mo", c.best && "is-best", c.best && !prev && "is-from", c.best && !next && "is-to", c.now && "is-now"]
            .filter(Boolean).join(" ");
          return (
            <li key={c.name} className={cls} aria-label={c.name + (c.best ? ", a good month" : "") + (c.now ? ", this month" : "")}>
              <i />
              <span>{c.label}</span>
            </li>
          );
        })}
      </ol>
      {lead && (
        <p className={"tt-guide-now" + (info.best_months.includes(month) ? " is-in" : "")}>
          <i />
          {lead}
        </p>
      )}
      <div className="tt-guide-facts">
        <span>
          <TTIcon name="wallet" size={19} />
          <span>
            <b className="tt-num">{inr(info.day_cost)}</b> a day
          </span>
        </span>
        <span>
          <TTIcon name={MODE_ICON[info.mode] || "nav2"} size={19} />
          <span>
            Mostly by <b>{info.mode === "Bus / metro" ? "bus and metro" : info.mode.toLowerCase()}</b>
          </span>
        </span>
      </div>
      <p className="tt-guide-season-fine">Per person, with a stay, food, local travel and entries.</p>
    </section>
  );
}

function meta(p) {
  return [duration(p.minutes), p.fee ? inr(p.fee) : "Free"].join(" · ");
}

function Feature({ place, saved, onHeart }) {
  const { go } = useApp();
  const photo = placePhoto(place);
  const open = openState(place, nowMinutes());
  return (
    <div className="tt-guide-feature">
      <Pressable className="tt-guide-feature-open" onClick={() => go("place/" + place.id)} aria-label={`${place.name}. ${place.tag}, ${meta(place)}`}>
        <span className="tt-guide-feature-ph" style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: photoSpot(place.id) }} />
        <span className="tt-guide-feature-glass">
          <small>{place.tag}{place.gem ? " · Hidden gem" : ""}</small>
          <b className="tt-serif">{place.name}</b>
          <span className="tt-guide-feature-meta tt-num">
            {meta(place)} · <span className={open.open ? "is-open" : ""}>{open.label}</span>
          </span>
          <span className="tt-guide-feature-go" aria-hidden="true">
            <TTIcon name="arrow" size={20} />
          </span>
        </span>
      </Pressable>
      <SaveHeart saved={saved} onHeart={onHeart} name={place.name} glass />
    </div>
  );
}

function PlaceRow({ place, saved, onHeart }) {
  const { go } = useApp();
  const photo = placePhoto(place);
  const open = openState(place, nowMinutes());
  return (
    <div className="tt-guide-row">
      <Pressable className="tt-guide-row-open" onClick={() => go("place/" + place.id)}>
        <span className="tt-guide-row-ph" style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: photoSpot(place.id) }}>
          {place.gem && (
            <span className="tt-guide-gem" title="Hidden gem">
              <TTIcon name="spark" size={13} />
            </span>
          )}
        </span>
        <span className="tt-guide-row-tx">
          <b className="tt-serif">{place.name}</b>
          <span className="tt-guide-row-meta tt-num">
            {meta(place)}
            {place.indoor ? " · Indoor" : ""}
          </span>
          <span className="tt-guide-row-note">{firstSentence(place.note)}</span>
          <span className={"tt-guide-row-open-state" + (open.open ? " is-open" : "")}>
            {open.open && <i />}
            {open.label}
          </span>
        </span>
      </Pressable>
      <SaveHeart saved={saved} onHeart={onHeart} name={place.name} />
    </div>
  );
}

function SaveHeart({ saved, onHeart, name, glass = false }) {
  const reduce = useReducedMotion();
  return (
    <Pressable className={"tt-guide-save" + (glass ? " is-glass" : "") + (saved ? " is-on" : "")} aria-pressed={saved}
      aria-label={saved ? `Saved ${name}. Remove it` : `Save ${name}`} onClick={onHeart}>
      <m.span key={String(saved)} className="tt-guide-heart-ic" initial={reduce || !saved ? false : { scale: 0.6 }}
        animate={{ scale: 1 }} transition={springs.press}>
        <TTIcon name={saved ? "heartf" : "heart"} size={19} />
      </m.span>
    </Pressable>
  );
}
