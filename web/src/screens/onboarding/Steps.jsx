import React, { useEffect, useRef, useState } from "react";
import { m } from "motion/react";
import { api } from "../../app/api.js";
import { Avatar } from "../../app/common.jsx";
import { cityPhoto } from "../../app/photos.js";
import { Button, IconButton } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { STYLES } from "../home/styles.js";
import { searchCities } from "../home/cities.js";
import { nearestCity } from "../home/travel.js";
import { Stamp } from "../home/Stamp";
import { usernameIssue } from "./logic.js";

const ease = [0.32, 0.72, 0, 1];

// ---------- name ----------

export function NameStep({ name, setName, onDone }) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); onDone(); }}>
      <label className="tt-onboarding-field">
        <TTIcon name="solo" size={21} />
        <input
          className="tt-onboarding-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="next"
          placeholder="First name is fine"
          aria-label="Your name"
          autoFocus
        />
      </label>
      <p className="tt-onboarding-hint">Friends see this when you plan together.</p>
    </form>
  );
}

// ---------- @username ----------

const checked = new Map(); // username -> { available, reason }, for this visit
async function availability(u) {
  if (checked.has(u)) return checked.get(u);
  const r = await api("username?u=" + encodeURIComponent(u));
  const res = { available: !!r.available, reason: r.reason || null };
  checked.set(u, res);
  return res;
}

// Live availability: idle | bad | checking | ok | taken | unknown, with a line to show.
export function useAvailability(u, mine) {
  const [st, setSt] = useState({ state: "idle", text: "" });
  useEffect(() => {
    if (!u) return setSt({ state: "idle", text: "Letters, numbers, dots and underscores." });
    const issue = usernameIssue(u);
    if (issue) return setSt({ state: "bad", text: issue });
    if (u === mine) return setSt({ state: "ok", text: "That's your username now." });
    setSt({ state: "checking", text: "Checking…" });
    let live = true;
    const t = setTimeout(async () => {
      try {
        const r = await availability(u);
        if (!live) return;
        setSt(r.available ? { state: "ok", text: `@${u} is free. It's yours if you want it.` } : { state: "taken", text: r.reason || `@${u} is taken.` });
      } catch {
        if (live) setSt({ state: "unknown", text: "Couldn't check just now. We'll check when you continue." });
      }
    }, checked.has(u) ? 0 : 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [u, mine]);
  return [st, setSt];
}

// When a name is taken: up to three ideas that are free right now.
export function useFreeIdeas(want, ideas, current) {
  const [free, setFree] = useState([]);
  useEffect(() => {
    if (!want) return setFree([]);
    let live = true;
    const pool = ideas.filter((x) => x !== current).slice(0, 6);
    Promise.all(pool.map((x) => availability(x).then((r) => (r.available ? x : null), () => null))).then((xs) => {
      if (live) setFree(xs.filter(Boolean).slice(0, 3));
    });
    return () => {
      live = false;
    };
  }, [want, ideas.join(), current]);
  return free;
}

const MARK = { checking: "spin", ok: "check", taken: "x", bad: "x" };

export function UsernameStep({ value, setValue, status, free, onPick, onDone }) {
  const mark = MARK[status.state];
  return (
    <form onSubmit={(e) => { e.preventDefault(); onDone(); }}>
      <label className={"tt-onboarding-field is-" + status.state}>
        <span className="tt-onboarding-at" aria-hidden="true">@</span>
        <input
          className="tt-onboarding-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={20}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          placeholder="yourname"
          aria-label="Username"
          aria-describedby="tt-onboarding-ustatus"
          aria-invalid={status.state === "bad" || status.state === "taken" || undefined}
          autoFocus
        />
        {mark && (
          <span className={"tt-onboarding-umark is-" + status.state} aria-hidden="true">
            {mark === "spin" ? <i className="tt-onboarding-spin" /> : <TTIcon name={mark} size={17} />}
          </span>
        )}
      </label>
      <p id="tt-onboarding-ustatus" className={"tt-onboarding-status is-" + status.state} role="status" aria-live="polite">
        {status.text}
      </p>
      {free.length > 0 && (
        <m.div className="tt-onboarding-ideas" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }}>
          <span className="tt-onboarding-label">Free to take</span>
          <div className="tt-onboarding-chips">
            {free.map((u) => (
              <Chip key={u} onToggle={() => onPick(u)}>
                @{u}
              </Chip>
            ))}
          </div>
        </m.div>
      )}
      <p className="tt-onboarding-hint">Friends find you by it and add you to trips. You can change it later in Profile.</p>
    </form>
  );
}

// ---------- photo ----------

const RING = 2 * Math.PI * 88;

export function PhotoStep({ name, src, progress, error, onPick, onRemove }) {
  const input = useRef(null);
  const open = () => input.current?.click();
  return (
    <div className="tt-onboarding-photo">
      <Pressable className={"tt-onboarding-photo-ring" + (src ? " has-photo" : "")} onClick={open} aria-label={src ? "Choose a different photo" : "Choose a photo"}>
        {src ? (
          <m.img key={src} src={src} alt="" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, ease }} />
        ) : (
          <Avatar name={name || "?"} size={172} className="tt-onboarding-photo-mono" />
        )}
        {progress != null && (
          <svg className="tt-onboarding-photo-progress" viewBox="0 0 184 184" aria-hidden="true">
            <circle cx="92" cy="92" r="88" />
            <m.circle cx="92" cy="92" r="88" className="is-done" strokeDasharray={RING} initial={{ strokeDashoffset: RING }}
              animate={{ strokeDashoffset: RING * (1 - progress) }} transition={{ duration: 0.25 }} />
          </svg>
        )}
        <span className="tt-onboarding-photo-badge" aria-hidden="true">
          <TTIcon name={progress != null ? "clock" : src ? "check" : "camera"} size={19} />
        </span>
      </Pressable>
      <input ref={input} type="file" accept="image/*" hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(f);
        }} />
      <div className="tt-onboarding-photo-acts">
        <Button variant="secondary" icon="camera" onClick={open} disabled={progress != null}>
          {progress != null ? `Uploading ${Math.round(progress * 100)}%` : src ? "Choose another" : "Choose a photo"}
        </Button>
        {src && progress == null && (
          <Pressable className="tt-onboarding-link" onClick={onRemove}>
            Remove
          </Pressable>
        )}
      </div>
      {error ? (
        <p className="tt-onboarding-status is-bad" role="alert">{error}</p>
      ) : (
        <p className="tt-onboarding-hint is-center">A square crop of your face works best. Only people you travel with see it up close.</p>
      )}
    </div>
  );
}

// ---------- home city ----------

export function HomeStep({ cities, home, setHome, notify }) {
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
    <div>
      <div className="tt-onboarding-search">
        <TTIcon name="search2" size={22} />
        <input className="tt-onboarding-search-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search city or airport code"
          aria-label="Search for your home city" autoComplete="off" enterKeyHint="search" />
        {query && <IconButton icon="x" label="Clear search" size={18} onClick={() => setQuery("")} />}
      </div>
      <div className="tt-onboarding-cities" role="radiogroup" aria-label="Home city">
        {!query && (
          <Pressable className="tt-onboarding-city is-locate" onClick={useLocation} disabled={locating}>
            <span className="tt-onboarding-code is-icon" aria-hidden="true">
              {locating ? <i className="tt-onboarding-spin" /> : <TTIcon name="locate" size={21} />}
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
            <m.div key={c.name} ref={(el) => (rows.current[c.name] = el)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease, delay: stagger(i) }}>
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
          <p className="tt-onboarding-none">No city by that name yet. Pick the one nearest to you; travel times are rough anyway.</p>
        )}
      </div>
    </div>
  );
}

// ---------- travel style ----------

const TILT = [-2.5, 2, 1.5, -2, -1.5, 2.5];

export function StyleStep({ style, setStyle }) {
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
                <Stamp src={cityPhoto(s.city).small} label={s.city.toUpperCase()} value={s.value} className="tt-onboarding-stamp" />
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
