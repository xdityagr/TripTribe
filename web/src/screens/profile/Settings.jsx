import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { homeCityList, searchCities } from "./cities.js";
import { PACE_LABEL, styleFromDna } from "./styles.js";

const focusSoon = (ref, open) => {
  if (!open) return;
  const id = setTimeout(() => ref.current?.focus(), 80);
  return () => clearTimeout(id);
};

export function dnaSummary(dna) {
  if (!dna || (!dna.pace && !dna.interests?.length)) return "Nothing learned yet";
  return [dna.pace && PACE_LABEL[dna.pace], dna.interests?.slice(0, 2).join(", ")].filter(Boolean).join(" · ");
}

// Settings as a short list; each row opens its own sheet.
export function SettingsList({ data, onOpen }) {
  const rows = [
    { key: "name", icon: "solo", label: "Name", value: data.name || "Traveller" },
    { key: "home", icon: "home", label: "Home city", value: data.home || "Not set" },
    { key: "learn", icon: "spark", label: "How trips learn from you", value: dnaSummary(data.dna) },
  ];
  return (
    <div className="tt-profile-settings">
      {rows.map((r) => (
        <Pressable key={r.key} className="tt-profile-setting" onClick={() => onOpen(r.key)} aria-label={`${r.label}: ${r.value}`}>
          <TTIcon name={r.icon} size={21} />
          <span className="tt-profile-setting-text">
            <b>{r.label}</b>
            <small>{r.value}</small>
          </span>
          <TTIcon name="chev" size={18} className="tt-profile-setting-chev" />
        </Pressable>
      ))}
    </div>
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
