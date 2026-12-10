import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { Segmented } from "../../kit/Segmented";
import { Glyph } from "../people/Glyph";
import { PRIVACY_OPTIONS, PROVIDERS, privacyHelp, privacyOf, privacySummary } from "./account.js";
import { homeCityList, searchCities } from "./cities.js";
import { PACE_LABEL, styleFromDna } from "./styles.js";
import { CHOICES, currentTheme, onThemeChange, readChoice, setChoice } from "../../app/theme.js";

const focusSoon = (ref, open) => {
  if (!open) return;
  const id = setTimeout(() => ref.current?.focus(), 80);
  return () => clearTimeout(id);
};

export function dnaSummary(dna) {
  if (!dna || (!dna.pace && !dna.interests?.length)) return "Nothing learned yet";
  return [dna.pace && PACE_LABEL[dna.pace], dna.interests?.slice(0, 2).join(", ")].filter(Boolean).join(" · ");
}

// Settings as a short list; each row opens its own sheet, except Appearance, which switches in
// place. Accounts see how they signed in, privacy and sign out; guests edit their name and home here.
export function settingsRows(data) {
  const a = data.account;
  const appearance = { key: "appearance", icon: "moon", label: "Appearance", inline: true };
  const learn = { key: "learn", icon: "spark", label: "How trips learn from you", value: dnaSummary(data.dna) };
  const credits = { key: "credits", icon: "image", label: "Photo credits", value: "Who took the city photos" };
  if (!a)
    return [
      { key: "name", icon: "solo", label: "Name", value: data.name || "Traveller" },
      { key: "home", icon: "home", label: "Home city", value: data.home || "Not set" },
      appearance,
      learn,
      credits,
    ];
  const how = PROVIDERS[a.provider] || "TripTribe";
  return [
    { key: "account", icon: a.provider === "email" ? "mail" : "at", label: a.email || `Signed in with ${how}`,
      value: a.email ? `Signed in with ${how}` : `@${a.username || "you"}`, still: true },
    { key: "privacy", icon: "lock", label: "Privacy", value: privacySummary(privacyOf(a)) },
    { key: "home", icon: "home", label: "Home city", value: data.home || "Not set" },
    appearance,
    learn,
    credits,
    { key: "signout", icon: "logout", label: "Sign out", value: "This phone goes back to being a guest", tone: "out" },
    { key: "everywhere", icon: "logout", label: "Sign out of all devices", value: "Every phone and browser signed in as you",
      tone: "out" },
  ];
}

export function SettingsList({ data, onOpen }) {
  const rows = settingsRows(data);
  return (
    <div className="tt-profile-settings">
      {rows.map((r) => {
        if (r.key === "appearance") return <Appearance key={r.key} icon={r.icon} label={r.label} />;
        const inner = (
          <>
            <Glyph name={r.icon} size={21} />
            <span className="tt-profile-setting-text">
              <b>{r.label}</b>
              <small>{r.value}</small>
            </span>
            {!r.still && <TTIcon name="chev" size={18} className="tt-profile-setting-chev" />}
          </>
        );
        if (r.still)
          return (
            <div key={r.key} className="tt-profile-setting is-still">
              {inner}
            </div>
          );
        return (
          <Pressable key={r.key} className={"tt-profile-setting" + (r.tone ? " is-" + r.tone : "")} onClick={() => onOpen(r.key)}
            aria-label={`${r.label}: ${r.value}`}>
            {inner}
          </Pressable>
        );
      })}
    </div>
  );
}

const APPEARANCE = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const appearanceHelp = (choice, showing) =>
  choice === "system" ? `Follows your phone, ${showing} now` : choice === "dark" ? "Always dark" : "Always light";

// Appearance: System (follow the phone), Light or Dark, switched right here. The choice is kept on
// this device (theme.js); the page cross-fades into the new theme where the browser can.
export function Appearance({ icon, label }) {
  const [choice, setValue] = useState(readChoice);
  const [showing, setShowing] = useState(currentTheme);
  useEffect(() => onThemeChange(setShowing), []);
  const pick = (next) => {
    if (!CHOICES.includes(next) || next === choice) return;
    setValue(next);
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (document.startViewTransition && !calm) document.startViewTransition(() => setChoice(next));
    else setChoice(next);
  };
  return (
    <div className="tt-profile-setting is-still tt-profile-appearance">
      <Glyph name={icon} size={21} />
      <span className="tt-profile-setting-text">
        <b>{label}</b>
        <small>{appearanceHelp(choice, showing)}</small>
      </span>
      <div className="tt-profile-appearance-seg">
        <Segmented variant="light" label={label} options={APPEARANCE} value={choice} onChange={pick} />
      </div>
    </div>
  );
}

// Who can find you and who can add you to trips: two switches with a line each.
export function PrivacyFields({ value, onChange, disabled }) {
  return (
    <div className="tt-profile-privacy">
      {[
        ["discoverable", "Who can find you"],
        ["add_to_trips", "Who can add you to trips"],
      ].map(([key, title]) => (
        <div key={key} className="tt-profile-privacy-row">
          <p className="tt-profile-privacy-t">{title}</p>
          <div className={disabled ? "is-busy" : undefined}>
            <Segmented variant="light" label={title} options={PRIVACY_OPTIONS} value={value[key]}
              onChange={(v) => !disabled && onChange({ ...value, [key]: v })} />
          </div>
          <p className="tt-profile-privacy-help">{privacyHelp(key, value[key])}</p>
        </div>
      ))}
    </div>
  );
}

// Privacy straight from Settings: each change saves at once.
export function PrivacySheet({ open, onClose, data, onSave, busy }) {
  const [value, setValue] = useState(() => privacyOf(data.account));
  useEffect(() => {
    if (open) setValue(privacyOf(data.account));
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Privacy">
      <p className="tt-profile-sheet-lead">Your trips stay private to the people on them. These choose who can reach you.</p>
      <PrivacyFields value={value} disabled={busy} onChange={(v) => {
        setValue(v);
        onSave(v);
      }} />
    </Sheet>
  );
}

// Signing out, here or on every device: what happens, then one button.
export function SignOutSheet({ open, onClose, onConfirm, busy, email, everywhere = false }) {
  const kept = `Your trips, tribe and posts stay safe in your account${email ? ` (${email})` : ""}.`;
  return (
    <Sheet open={open} onClose={onClose} title={everywhere ? "Sign out of all devices?" : "Sign out?"}>
      <p className="tt-profile-sheet-lead">
        {everywhere
          ? `Every phone and browser signed in as you is signed out, this one too. Use it if you lost a phone or signed in somewhere public. ${kept}`
          : `${kept} Sign back in any time to pick up where you left off.`}
      </p>
      <div className="tt-profile-signout">
        <Button variant="cta" disabled={busy} onClick={onConfirm}>
          {busy ? "Signing out…" : everywhere ? "Sign out everywhere" : "Sign out"}
        </Button>
        <Button variant="secondary" onClick={onClose}>Stay signed in</Button>
      </div>
    </Sheet>
  );
}

export function NameSheet({ open, onClose, name, onSave, busy }) {
  const [value, setValue] = useState(name || "");
  const input = useRef(null);
  useEffect(() => {
    if (open) setValue(name && name !== "Traveller" ? name : "");
    return focusSoon(input, open);
  }, [open]);
  const clean = value.trim();
  const ok = clean.length > 0 && clean.length <= 40 && clean !== name;
  return (
    <Sheet open={open} onClose={onClose} title="Your name">
      <form className="tt-profile-form" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(clean); }}>
        <p className="tt-profile-sheet-lead">The people you travel with see this on shared trips.</p>
        <label className="tt-profile-field">
          <input ref={input} className="tt-profile-input" value={value} maxLength={40} autoComplete="name"
            onChange={(e) => setValue(e.target.value)} placeholder="Your name" aria-label="Your name" />
        </label>
        <Button variant="cta" type="submit" disabled={!ok || busy}>
          {busy ? "Saving…" : "Save name"}
        </Button>
      </form>
    </Sheet>
  );
}

export function HomeSheet({ open, onClose, data, onPick, busy }) {
  const [q, setQ] = useState("");
  const input = useRef(null);
  useEffect(() => {
    if (open) setQ("");
    return focusSoon(input, open);
  }, [open]);
  const list = useMemo(() => homeCityList(data), [data.home_cities, data.cities]);
  const hits = searchCities(list, q);
  return (
    <Sheet open={open} onClose={onClose} title="Home city">
      <p className="tt-profile-sheet-lead">Trips start from here: flight codes on your tickets and weekend ideas nearby.</p>
      <label className="tt-profile-search">
        <TTIcon name="search2" size={20} />
        <input ref={input} className="tt-profile-input is-search" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search cities" aria-label="Search cities" type="search" />
      </label>
      <div className="tt-profile-cityopts" aria-label="Cities" role="group">
        {hits.map((c) => {
          const on = c.name === data.home;
          return (
            <Pressable key={c.name} className={"tt-profile-cityopt" + (on ? " is-on" : "")} aria-current={on ? "true" : undefined}
              disabled={busy} onClick={() => (on ? onClose() : onPick(c.name))}>
              <span>
                <b>{c.name}</b>
                {c.state && <small>{c.state}</small>}
              </span>
              {c.airport && <code>{c.airport}</code>}
              {on && <TTIcon name="check" size={20} className="tt-profile-cityopt-check" />}
            </Pressable>
          );
        })}
        {!hits.length && <p className="tt-profile-none">No city called “{q.trim()}” yet. Try the nearest big city.</p>}
      </div>
    </Sheet>
  );
}

const FEEDBACK = {
  "Too rushed": "You said a trip felt too rushed, so plans now start at an easy pace.",
  "I wanted more stops": "You wanted more stops, so plans now pack the days fuller.",
  Comfortable: "You said the pace felt right, so we kept it.",
};

export function LearnSheet({ open, onClose, data, onKeep, busy }) {
  const dna = data.dna || {};
  const learned = dna.pace || dna.interests?.length;
  const asStyle = styleFromDna(dna);
  const same = asStyle && data.style && asStyle.name === data.style.name && asStyle.pace === data.style.pace;
  return (
    <Sheet open={open} onClose={onClose} title="How trips learn from you">
      <p className="tt-profile-sheet-lead">
        When a trip ends, its Journal asks one question: how did the pace feel? Your answer, and the things you chose to see, shape
        the next plan.
      </p>
      {learned ? (
        <div className="tt-profile-learned">
          <span className="tt-profile-label">What your next plan starts from</span>
          {dna.pace && (
            <div className="tt-profile-learned-row">
              <TTIcon name="walk" size={20} />
              <span>
                <b>{PACE_LABEL[dna.pace] || dna.pace}</b>
                {FEEDBACK[dna.feedback] && <small>{FEEDBACK[dna.feedback]}</small>}
              </span>
            </div>
          )}
          {dna.interests?.length > 0 && (
            <div className="tt-profile-learned-row">
              <TTIcon name="heart" size={20} />
              <span>
                <b>{dna.interests.join(", ")}</b>
                <small>From the interests on your last trip.</small>
              </span>
            </div>
          )}
          {asStyle && !same && (
            <Button variant="secondary" icon="check" className="tt-profile-learned-btn" disabled={busy} onClick={() => onKeep(asStyle)}>
              Make this my travel style
            </Button>
          )}
        </div>
      ) : (
        <div className="tt-profile-learned is-empty">
          <b>Nothing learned yet</b>
          <small>After your first trip, answer the pace question in its Journal. Until then, plans follow your travel style.</small>
        </div>
      )}
    </Sheet>
  );
}
