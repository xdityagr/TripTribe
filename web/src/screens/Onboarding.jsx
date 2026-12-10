import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { firstName } from "../app/format.js";
import { cityPhoto } from "../app/photos.js";
import { PhotoMelt } from "../kit/PhotoMelt";
import { Pressable } from "../kit/Pressable";
import { Button, IconButton } from "../kit/Button";
import { TTIcon } from "../kit/icons";
import { stagger } from "../kit/motion.js";
import { STYLES } from "./home/styles.js";
import { homeCityList, searchCities } from "./home/cities.js";
import { nearestCity } from "./home/travel.js";
import { Stamp } from "./home/Stamp";

const ease = [0.32, 0.72, 0, 1];
const STEPS = ["name", "home", "style"];
const slide = {
  enter: (d) => ({ x: d * 48, opacity: 0 }),
  center: { x: 0, opacity: 1, transition: { duration: 0.42, ease } },
  exit: (d) => ({ x: d * -48, opacity: 0, transition: { duration: 0.2 } }),
};

// First launch: one question per screen. Your name, your home city, your travel style.
export default function Onboarding() {
  const { data, reload, go, notify } = useApp();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [name, setName] = useState(() => (data.name && data.name !== "Traveller" ? data.name : ""));
  const [home, setHome] = useState(data.home || null);
  const [style, setStyle] = useState(() => (data.style?.name ? data.style.name : null));
  const [saving, setSaving] = useState(false);
  const cities = useMemo(() => homeCityList(data.home_cities, data.cities), [data.home_cities, data.cities]);

  const first = firstName(name.trim());
  const canGo = step === 0 ? name.trim().length > 0 : step === 1 ? !!home : !!style;
  const move = (to) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
    window.scrollTo(0, 0);
  };

  const finish = async () => {
    const pick = STYLES.find((s) => s.name === style);
    setSaving(true);
    try {
      await api("profile", { name: name.trim(), home, style: { name: pick.name, pace: pick.pace, interests: pick.interests } });
      const d = await reload();
      if (!d?.home) throw Error("Couldn't save your home city. Please try again.");
      go("home");
      notify(`Welcome to TripTribe, ${first}. Where to first?`);
    } catch (e) {
      notify(e.message);
      setSaving(false);
    }
  };
  const next = () => {
    if (!canGo || saving) return;
    if (step < STEPS.length - 1) move(step + 1);
    else finish();
  };

  // The photo follows your answers: the home city's, then the style you pick.
  const photoCity = step === 2 && style ? STYLES.find((s) => s.name === style).city : step >= 1 && home && data.cities?.[home] ? home : "Udaipur";
  const cta = step === 0 ? "Continue" : step === 1 ? (home ? `Continue · ${home}` : "Choose your city") : saving ? "Saving…" : "Start exploring";

  return (
    <div className="tt-onboarding">
      <AnimatePresence mode="popLayout" initial={false} custom={dir}>
        <m.div key={step} className="tt-onboarding-page" custom={dir} variants={slide} initial="enter" animate="center" exit="exit">
          <PhotoMelt src={cityPhoto(photoCity).src} position="50% 40%" height={640} className="tt-onboarding-melt">
            <div className="tt-onboarding-top">
              {step > 0 ? <IconButton icon="chevl" label="Back" variant="glass-photo" onClick={() => move(step - 1)} /> : <span className="tt-onboarding-word">TripTribe</span>}
              <span className="tt-onboarding-progress" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={step + 1} aria-label={`Step ${step + 1} of 3`}>
                {STEPS.map((s, i) => <i key={s} className={i <= step ? "is-on" : ""} />)}
              </span>
            </div>
            <Heading step={step} first={first} />
          </PhotoMelt>
          <div className="tt-onboarding-body">
            {step === 0 && <NameStep name={name} setName={setName} onDone={next} />}
            {step === 1 && <HomeStep cities={cities} home={home} setHome={setHome} notify={notify} />}
            {step === 2 && <StyleStep style={style} setStyle={setStyle} />}
          </div>
        </m.div>
      </AnimatePresence>
      <div className="tt-onboarding-cta">
        <Button variant="cta" onClick={next} disabled={!canGo || saving}>
          {cta}
        </Button>
      </div>
    </div>
  );
}

function Heading({ step, first }) {
  const [kicker, title, em, sub] = [
    ["Welcome to TripTribe", "Hello. What should we", "call you?", "Your name goes on the trips you plan and the days you join."],
    [`Nice to meet you${first ? ", " + first : ""}`, "Where do you", "call home?", "We time weekend getaways and trips from here."],
    ["Last one", "How do you like to", "travel?", "Pick a stamp. Every plan starts from it, and you can change it any time."],
  ][step];
  return (
    <div className="tt-onboarding-head">
      <p className="tt-onboarding-kicker">{kicker}</p>
      <h1 className="tt-onboarding-title">
        {title} <em>{em}</em>
      </h1>
      <p className="tt-onboarding-sub">{sub}</p>
    </div>
  );
}

function NameStep({ name, setName, onDone }) {
  return (
    <form className="tt-onboarding-namebox" onSubmit={(e) => { e.preventDefault(); onDone(); }}>
      <label className="tt-onboarding-label" htmlFor="tt-onboarding-name">Your name</label>
      <input
        id="tt-onboarding-name"
        className="tt-onboarding-input"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={40}
        autoComplete="given-name"
        autoCapitalize="words"
        enterKeyHint="next"
        placeholder="First name is fine"
        autoFocus
      />
      <p className="tt-onboarding-hint">Friends see this when you plan together.</p>
    </form>
  );
}

function HomeStep({ cities, home, setHome, notify }) {
  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [near, setNear] = useState(null);
  const list = searchCities(cities, query);
  const rows = useRef({});

  const useLocation = () => {
    if (!("geolocation" in navigator)) return notify("This browser can't share your location. Search for your city instead.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const hit = nearestCity({ lat: pos.coords.latitude, lon: pos.coords.longitude }, Object.fromEntries(cities.filter((c) => c.lat != null).map((c) => [c.name, c])));
        if (!hit) return;
        setQuery("");
        setHome(hit.name);
        setNear(hit);
        requestAnimationFrame(() => rows.current[hit.name]?.scrollIntoView({ block: "center", behavior: "smooth" }));
      },
      (err) => {
        setLocating(false);
        notify(err?.code === 1 ? "Location is blocked for this site. Search for your city instead." : "Couldn't find you just now. Search for your city instead.");
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
    );
  };

  return (
    <div className="tt-onboarding-home">
      <div className="tt-onboarding-search">
        <TTIcon name="search2" size={22} />
        <input
          className="tt-onboarding-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search cities"
          aria-label="Search for your home city"
          autoComplete="off"
          enterKeyHint="search"
        />
        {query && <IconButton icon="x" label="Clear search" size={18} onClick={() => setQuery("")} />}
      </div>
      <div className="tt-onboarding-cities" role="radiogroup" aria-label="Home city">
        {!query && (
          <Pressable className="tt-onboarding-city is-locate" onClick={useLocation} disabled={locating}>
            <span className="tt-onboarding-code is-icon" aria-hidden="true">
              <TTIcon name="locate" size={21} />
            </span>
            <span className="tt-onboarding-city-tx">
              <b>{locating ? "Finding you…" : "Use my location"}</b>
              <small>{near ? `Nearest to you: ${near.name}` : "Picks the nearest city"}</small>
            </span>
          </Pressable>
        )}
        {list.map((c, i) => {
          const on = home === c.name;
          return (
            <m.div key={c.name} ref={(el) => (rows.current[c.name] = el)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease, delay: stagger(i) }}>
              <Pressable className={"tt-onboarding-city" + (on ? " is-on" : "")} role="radio" aria-checked={on} onClick={() => setHome(c.name)}>
                <span className="tt-onboarding-code" aria-hidden="true">
                  {c.code || <TTIcon name="pin" size={19} />}
                </span>
                <span className="tt-onboarding-city-tx">
                  <b>{c.name}</b>
                  <small>{c.state}</small>
                </span>
                <span className="tt-onboarding-tick" aria-hidden="true">
                  {on && <TTIcon name="check" size={18} />}
                </span>
              </Pressable>
            </m.div>
          );
        })}
        {!list.length && (
          <p className="tt-onboarding-none">
            No city by that name yet. Pick the one nearest to you; travel times are rough anyway.
          </p>
        )}
      </div>
    </div>
  );
}

const TILT = [-2.5, 2, 1.5, -2, -1.5, 2.5];

function StyleStep({ style, setStyle }) {
  return (
    <div className="tt-onboarding-styles" role="radiogroup" aria-label="Travel style">
      {STYLES.map((s, i) => {
        const on = style === s.name;
        return (
          <m.div key={s.name} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.36, ease, delay: stagger(i) }}>
            <Pressable className={"tt-onboarding-style" + (on ? " is-on" : style ? " is-dim" : "")} role="radio" aria-checked={on}
              aria-label={`${s.name}. ${s.line}`} onClick={() => setStyle(s.name)}>
              <m.span className="tt-onboarding-stampwrap" animate={{ rotate: on ? 0 : TILT[i], y: on ? -4 : 0, scale: on ? 1.04 : 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 26 }}>
                <Stamp src={cityPhoto(s.city).src} label={s.city.toUpperCase()} value={s.value} className="tt-onboarding-stamp" />
                {on && (
                  <m.span className="tt-onboarding-check" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 24 }} aria-hidden="true">
                    <TTIcon name="check" size={17} />
                  </m.span>
                )}
              </m.span>
              <b className="tt-onboarding-style-name">{s.name}</b>
              <span className="tt-onboarding-style-line">{s.line}</span>
            </Pressable>
          </m.div>
        );
      })}
    </div>
  );
}
