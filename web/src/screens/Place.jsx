import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { duration, inr } from "../app/format.js";
import { placePhoto } from "../app/photos.js";
import { useSaved } from "../app/saved.js";
import { BackButton, Monogram } from "../app/common.jsx";
import { IconButton } from "../kit/Button";
import { Pressable } from "../kit/Pressable";
import { TTIcon } from "../kit/icons";
import { PhotoMelt } from "../kit/PhotoMelt";
import { springs, stagger } from "../kit/motion.js";
import { bestTime, firstSentence, hourLabel, hoursLabel, listenLabel, nowMinutes, openState, restOfNote } from "./place/hours.js";
import { nearby } from "./place/near.js";
import { photoSpot } from "./place/spot.js";
import { useCityTrip, planTripTo } from "./place/useCityTrip.js";
import { monthLabel, tipFor } from "./tribe/feed.js";
import { Glyph } from "./tribe/Glyph";

const rise = (i, reduce) =>
  reduce ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { ...springs.sheet, delay: stagger(i) } };

// Place page: melt header, admission ticket, audio guide, best time, a local tip,
// what's within a short walk, and a sticky bar to save it or add it to your trip.
export default function Place({ id }) {
  const { data } = useApp();
  const place = data?.places?.[id];
  if (!place) return <Missing />;
  return <PlacePage key={id} place={place} />;
}

const spot = photoSpot;
const nameSize = (name) => (name.length > 20 ? " is-longer" : name.length > 12 ? " is-long" : "");

function Missing() {
  const { go } = useApp();
  return (
    <section className="tt-place-missing">
      <div className="tt-place-top is-light">
        <BackButton />
      </div>
      <h1 className="tt-serif">This place isn't in the guide</h1>
      <p className="tt-mute">The link may be old. The city guides list every place we cover.</p>
      <Pressable className="tt-place-missing-btn" onClick={() => go("home")}>Back to Home</Pressable>
    </section>
  );
}

function PlacePage({ place }) {
  const { data, go, notify } = useApp();
  const reduce = useReducedMotion();
  const photo = placePhoto(place);
  // Real galleries come with photo round 2: photos.js will list them, and then the
  // counter and the "Inside" strip appear. A fallback photo is never a gallery.
  const gallery = [photo].filter((p) => !p.fallback);
  const tagline = firstSentence(place.note);
  const near = useMemo(() => nearby(place, data.places), [place.id]);
  const tip = useTip(place);
  const cityTrip = useCityTrip(place.city);
  const { places: saved, togglePlace } = useSaved();
  const isSaved = saved.includes(place.id);

  const share = async () => {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: place.name, text: `${place.name}, ${place.city}`, url });
      else {
        await navigator.clipboard.writeText(url);
        notify("Link copied");
      }
    } catch {}
  };

  return (
    <article className="tt-place">
      <PhotoMelt src={photo.src} position={photo.position}>
        <div className="tt-place-top">
          <BackButton onPhoto fallback={"guide/" + place.city} />
          <span className="tt-place-sp" />
          <IconButton icon="share" label={"Share " + place.name} variant="glass-photo" size={21} onClick={share} />
        </div>
        <header className="tt-place-head">
          {gallery.length > 1 && (
            <span className="tt-place-count tt-num">
              <TTIcon name="camera" size={14} />1 / {gallery.length}
            </span>
          )}
          <div className="tt-place-kick">
            {place.tag} · {place.city}
          </div>
          <h1 className={"tt-place-name tt-serif" + nameSize(place.name)}>{place.name}</h1>
          {tagline && <p className="tt-place-tagline">{tagline}</p>}
        </header>

        <div className="tt-place-body">
          <m.div {...rise(0, reduce)}>
            <Ticket place={place} photo={photo} />
          </m.div>
          <m.div {...rise(1, reduce)}>
            <AudioGuide place={place} photo={photo} />
          </m.div>
          <m.div {...rise(2, reduce)}>
            <BestTime place={place} photo={photo} />
          </m.div>
          <m.div {...rise(3, reduce)}>
            <LocalTip place={place} tip={tip} />
          </m.div>

          {gallery.length > 1 && <Inside photos={gallery} />}

          {near.length > 0 && <Nearby list={near} cityTrip={cityTrip} />}
        </div>
      </PhotoMelt>
      <ActionBar place={place} cityTrip={cityTrip} saved={isSaved} onHeart={() => {
        const now = togglePlace(place.id);
        notify(now ? `Saved ${place.name}` : `Removed ${place.name} from saved`, now ? { label: "See saved", onPress: () => go("saved") } : undefined);
      }} />
    </article>
  );
}

// A Tribe post about this place, if anyone has written one.
function useTip(place) {
  const [tip, setTip] = useState(null);
  useEffect(() => {
    let live = true;
    api("community/" + encodeURIComponent(place.city))
      .then((posts) => live && setTip(tipFor(posts, place.id)))
      .catch(() => {});
    return () => void (live = false);
  }, [place.id]);
  return tip;
}

function Price({ fee }) {
  if (!fee) return <b className="tt-place-price">Free</b>;
  return (
    <b className="tt-place-price tt-num">
      <span className="tt-place-rupee">₹</span>
      {inr(fee).slice(1)}
    </b>
  );
}

function Ticket({ place, photo }) {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const t = setInterval(() => setNow(nowMinutes()), 60000);
    return () => clearInterval(t);
  }, []);
  const state = openState(place, now);
  const facts = [hoursLabel(place.opens, place.closes), "stay " + duration(place.minutes), place.indoor ? "indoor" : "open air"];
  return (
    <section className="tt-place-ticket" aria-label="Admission">
      <div className="tt-place-ticket-in">
        <div className="tt-place-stub" style={{ backgroundImage: `url(${photo.src})` }}>
          <span>ADMIT ONE</span>
        </div>
        <div className="tt-place-ticket-bd">
          <small>{place.fee ? "ENTRY · PER PERSON" : "ENTRY"}</small>
          <div className="tt-place-pr">
            <Price fee={place.fee} />
            <em className={state.open ? "is-open" : ""}>
              {state.open && <i />}
              {state.label}
            </em>
          </div>
          <p className="tt-num">{facts.join(" · ")}</p>
        </div>
      </div>
    </section>
  );
}

// Deterministic bar heights so a place's waveform never changes between visits.
function bars(seed, n = 30) {
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: n }, () => {
    h = (h * 1103515245 + 12345) >>> 0;
    return 5 + ((h >>> 16) % 12);
  });
}

function AudioGuide({ place, photo }) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
  const text = `${place.name}. ${place.note}`;
  const heights = useMemo(() => bars(place.id), [place.id]);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const started = useRef(0);
  const estimate = Math.max(4, (text.split(/\s+/).length / 150) * 60) * 1000;

  useEffect(() => () => supported && speechSynthesis.cancel(), []);
  // Not every voice reports word boundaries; a clock keeps the waveform moving.
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => setProgress((p) => Math.max(p, Math.min(0.97, (Date.now() - started.current) / estimate))), 120);
    return () => clearInterval(t);
  }, [playing]);

  if (!supported) return null;
  const stop = () => {
    speechSynthesis.cancel();
    setPlaying(false);
    setProgress(0);
  };
  const toggle = () => {
    if (playing) return stop();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    u.rate = 0.95;
    u.onboundary = (e) => setProgress((p) => Math.max(p, e.charIndex / text.length));
    u.onend = () => {
      setPlaying(false);
      setProgress(0);
    };
    u.onerror = u.onend;
    started.current = Date.now();
    speechSynthesis.speak(u);
    setPlaying(true);
  };
  const played = Math.round(progress * heights.length);
  return (
    <section className="tt-place-listen" style={{ backgroundImage: `url(${photo.src})` }}>
      <div className="tt-place-listen-in">
        <Pressable className="tt-place-play" aria-label={playing ? "Pause the story" : "Play the story of " + place.name}
          aria-pressed={playing} onClick={toggle}>
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span key={playing ? "pause" : "play"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.6, opacity: 0 }} transition={springs.press} className="tt-place-play-ic">
              {playing ? <Glyph name="pause" size={22} /> : <TTIcon name="play" size={22} />}
            </m.span>
          </AnimatePresence>
        </Pressable>
        <div className="tt-place-listen-tx">
          <small>LISTEN AS YOU WALK · {listenLabel(text).toUpperCase()}</small>
          <b>The story of {place.name}</b>
          <div className={"tt-place-wave" + (playing ? " is-playing" : "")} aria-hidden="true">
            {heights.map((h, i) => (
              <i key={i} className={i < played ? "is-p" : ""} style={{ height: h * 1.3, animationDelay: `${(i % 7) * -0.13}s` }} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function BestTime({ place, photo }) {
  const b = bestTime(place);
  const n = b.columns.length;
  const busiest = b.columns.reduce((a, c) => (c.level > a.level ? c : a), b.columns[0]);
  return (
    <section className="tt-place-best" style={{ backgroundImage: `url(${photo.src})` }}>
      <div className="tt-place-best-t">
        <small>BEST TIME</small>
        <b>{b.headline}</b>
      </div>
      <span className="tt-place-est">Estimate</span>
      <div className="tt-place-strip" role="img"
        aria-label={`Usually quieter ${b.quietLabel}, busiest around ${busiest.label} o'clock. An estimate from the opening hours.`}
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, "--q": b.quietCols / n }}>
        <span className="tt-place-lens">
          <span>QUIET</span>
        </span>
        {b.columns.map((c) => (
          <div key={c.hour} className={c.quiet ? "is-q" : ""}>
            <i style={{ height: Math.round(8 + c.level * 34) }} />
            <small className="tt-num">{c.label}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

// A Tribe post about this place, or the editorial "Good to know" with no person.
function LocalTip({ place, tip }) {
  if (tip) {
    return (
      <figure className="tt-place-tip">
        <div className="tt-place-qm" aria-hidden="true">“</div>
        <blockquote>{tip.text}</blockquote>
        <figcaption>
          <Monogram name={tip.host} size={34} />
          <span>
            <b>{tip.host}</b> · {tip.kind === "Hidden gem" ? "hidden gem" : "travel story"} · {monthLabel(tip.date)}
          </span>
        </figcaption>
      </figure>
    );
  }
  const more = restOfNote(place.note);
  const practical = place.indoor
    ? `Mostly indoors, so it works on a hot or rainy afternoon. Give it about ${duration(place.minutes)}.`
    : `Mostly open air: go early on a hot day. Give it about ${duration(place.minutes)}.`;
  return (
    <section className="tt-place-tip is-note">
      <div className="tt-place-tip-k">GOOD TO KNOW</div>
      <p>{more || practical}</p>
      <div className="tt-place-tip-src">
        <TTIcon name="info" size={16} />
        From the TripTribe guide. Hours and fares are indicative.
      </div>
    </section>
  );
}

// Hook for photo round 2: only real photos, never the fallback.
function Inside({ photos }) {
  return (
    <section>
      <div className="tt-place-sec">
        <h2>Inside</h2>
        <span>{photos.length} photos</span>
      </div>
      <div className="tt-place-inside">
        {photos.map((p, i) => (
          <img key={i} src={p.src} alt={p.caption || ""} loading="lazy" />
        ))}
      </div>
    </section>
  );
}

function Nearby({ list, cityTrip }) {
  const { go, notify } = useApp();
  const { places: saved, togglePlace } = useSaved();
  const hasTrip = !!cityTrip.summary;
  return (
    <section>
      <div className="tt-place-sec">
        <h2>Within a short walk</h2>
      </div>
      <div className="tt-place-near">
        {list.map(({ place: p, minutes }) => {
          const ph = placePhoto(p);
          const plan = hasTrip ? cityTrip.planFor(p.id) : null;
          const inTrip = plan?.kind === "planned";
          const isSaved = saved.includes(p.id);
          const onPlus = () => {
            if (hasTrip) {
              if (plan.kind === "fits") cityTrip.add(p.id);
              else if (plan.kind === "full") notify(`${p.name} doesn't fit your current days`);
              return;
            }
            const now = togglePlace(p.id);
            notify(now ? `Saved ${p.name}` : `Removed ${p.name} from saved`);
          };
          const done = hasTrip ? inTrip : isSaved;
          const label = hasTrip
            ? inTrip ? `${p.name} is in your trip` : `Add ${p.name} to your trip`
            : isSaved ? `Remove ${p.name} from saved` : `Save ${p.name}`;
          return (
            <div key={p.id} className="tt-place-nc">
              <Pressable className="tt-place-nc-open" onClick={() => go("place/" + p.id)}>
                <span className="tt-place-nc-ph" style={{ backgroundImage: `url(${ph.src})`, backgroundPosition: spot(p.id) }} />
                <b>{p.name}</b>
                <span className="tt-place-nc-meta tt-num">
                  {minutes} min walk · {p.fee ? inr(p.fee) : "free"}
                </span>
              </Pressable>
              <Pressable className={"tt-place-plus" + (done ? " is-done" : "")} aria-label={label}
                disabled={cityTrip.busy === p.id || (hasTrip && (plan.kind === "loading" || inTrip))} onClick={onPlus}>
                <TTIcon name={done ? "check" : "plus"} size={18} />
              </Pressable>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ActionBar({ place, cityTrip, saved, onHeart }) {
  const { go } = useApp();
  const plan = cityTrip.planFor(place.id);
  const trip = cityTrip.summary;
  let title, sub, onPress, disabled = false;
  if (plan.kind === "none") {
    title = `Plan a trip to ${place.city}`;
    sub = "Start with this place in mind";
    onPress = () => planTripTo(place.city, go);
  } else if (plan.kind === "loading") {
    title = `Add to your ${place.city} trip`;
    sub = "Finding the best day…";
    disabled = true;
  } else if (plan.kind === "planned") {
    title = `In your ${place.city} trip`;
    sub = `Day ${plan.day + 1} · ${hourLabel(plan.stop.arrival)} · open the plan`;
    onPress = () => go("trip/" + trip.id);
  } else if (plan.kind === "full") {
    title = `Open your ${place.city} trip`;
    sub = "No free slot on the days left";
    onPress = () => go("trip/" + trip.id);
  } else {
    title = `Add to your ${place.city} trip`;
    sub = `Fits best on Day ${plan.day + 1} ${plan.part}`;
    onPress = () => cityTrip.add(place.id);
    disabled = cityTrip.busy === place.id;
  }
  return (
    <div className="tt-place-bar">
      <Pressable className={"tt-place-heart" + (saved ? " is-on" : "")} aria-pressed={saved}
        aria-label={saved ? `Saved. Remove ${place.name} from saved` : `Save ${place.name}`} onClick={onHeart}>
        <AnimatePresence mode="popLayout" initial={false}>
          <m.span key={saved ? "on" : "off"} initial={{ scale: 0.5 }} animate={{ scale: 1 }} exit={{ scale: 0.5, opacity: 0 }}
            transition={{ type: "spring", stiffness: 600, damping: 18 }} className="tt-place-heart-ic">
            <TTIcon name={saved ? "heartf" : "heart"} size={24} />
          </m.span>
        </AnimatePresence>
      </Pressable>
      <Pressable className="tt-place-go" onClick={onPress} disabled={disabled}>
        <b>{cityTrip.busy === place.id ? "Adding…" : title}</b>
        <small>{sub}</small>
      </Pressable>
    </div>
  );
}
