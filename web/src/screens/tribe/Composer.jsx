import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { dayLabel, todayIso } from "../../app/format.js";
import { placePhoto } from "../../app/photos.js";
import { Sheet } from "../../kit/Sheet";
import { Calendar } from "../../kit/Calendar";
import { Stepper } from "../../kit/Stepper";
import { IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { photoSpot } from "../place/spot.js";
import { KINDS, PROMPTS, draftErrors, kindOf, payload, steps } from "./feed.js";
import { PostCard } from "./Cards";

const BLANK = { kind: null, date: null, place: null, title: "", text: "", capacity: 3 };
const START_CAPACITY = { "Join a day": 4, Buddy: 1, Carpool: 2 };

const QUESTIONS = {
  kind: "What would you like to share?",
  when: "Which day?",
  where: "Which place is it about?",
  details: "Tell people about it",
  review: "Looks good?",
};

// The guided composer: one question at a time, then a preview of the card as it will appear.
export function Composer({ open, city, onClose, onPosted }) {
  const { data } = useApp();
  const reduce = useReducedMotion();
  const today = todayIso();
  const [d, setD] = useState(BLANK);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open) return;
    setD(BLANK);
    setStep(0);
    setTried(false);
    setError(null);
  }, [open]);

  const flow = d.kind ? steps(d.kind) : ["kind", "", "", ""];
  const name = flow[step];
  const k = d.kind ? kindOf(d.kind) : null;
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const forward = () => {
    setDir(1);
    setStep((s) => s + 1);
  };
  const backward = () => {
    setDir(-1);
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };
  const errs = draftErrors({ ...d, city });
  const places = useMemo(() => Object.values(data.places).filter((p) => p.city === city), [city, data.places]);
  const marks = useMemo(() => Object.fromEntries((data.holidays || []).map((h) => [h.date, "holiday"])), [data.holidays]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("community", payload({ ...d, city }, today));
      onPosted({ ...d, city });
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const slide = reduce
    ? {}
    : {
        initial: { opacity: 0, x: 28 * dir },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -28 * dir, transition: { duration: 0.14 } },
        transition: springs.sheet,
      };

  let body, footer;
  if (name === "kind") {
    body = (
      <div className="tt-tribe-compose-kinds">
        {KINDS.map((x) => (
          <Pressable key={x.kind} className={"tt-tribe-compose-kind" + (d.kind === x.kind ? " is-on" : "")}
            onClick={() => {
              set({ kind: x.kind, capacity: START_CAPACITY[x.kind] || 1, place: null, date: null });
              forward();
            }}>
            <TTIcon name={x.icon} size={24} />
            <b>{x.label}</b>
            <small>{x.blurb}</small>
          </Pressable>
        ))}
      </div>
    );
  } else if (name === "when") {
    body = (
      <div className="tt-tribe-compose-cal">
        <Calendar value={{ start: d.date, end: null }} onChange={(r) => set({ date: r.end || r.start })} today={today}
          marks={marks} maxDays={1000} />
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={!d.date} onClick={forward}>
        {d.date ? `Next · ${dayLabel(d.date)}` : "Pick a day"}
      </Pressable>
    );
  } else if (name === "where") {
    const optional = !k.needsPlace;
    body = (
      <div className="tt-tribe-compose-places" role="radiogroup" aria-label="Place">
        {optional && (
          <Pressable role="radio" aria-checked={!d.place} className={"tt-tribe-compose-place is-none" + (!d.place ? " is-on" : "")}
            onClick={() => set({ place: null })}>
            <span className="tt-tribe-compose-place-ph">
              <TTIcon name="map" size={22} />
            </span>
            <span className="tt-tribe-compose-place-tx">
              <b>Not one place</b>
              <small>About {city} in general</small>
            </span>
            <Radio on={!d.place} />
          </Pressable>
        )}
        {places.map((p) => (
          <Pressable key={p.id} role="radio" aria-checked={d.place === p.id} className={"tt-tribe-compose-place" + (d.place === p.id ? " is-on" : "")}
            onClick={() => set({ place: p.id })}>
            <span className="tt-tribe-compose-place-ph" style={{ backgroundImage: `url(${placePhoto(p).src})`, backgroundPosition: photoSpot(p.id) }} />
            <span className="tt-tribe-compose-place-tx">
              <b>{p.name}</b>
              <small>{p.tag}</small>
            </span>
            <Radio on={d.place === p.id} />
          </Pressable>
        ))}
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={k.needsPlace && !d.place} onClick={forward}>
        {k.needsPlace && !d.place ? "Pick the place" : "Next"}
      </Pressable>
    );
  } else if (name === "details") {
    const prompt = PROMPTS[d.kind];
    const show = (f) => tried && errs[f];
    body = (
      <div className="tt-tribe-compose-form">
        <label className={"tt-tribe-compose-field" + (show("title") ? " is-bad" : "")}>
          <span>Title</span>
          <input value={d.title} maxLength={100} placeholder={prompt.title} onChange={(e) => set({ title: e.target.value })}
            aria-invalid={!!show("title")} />
          {show("title") && <em>{errs.title}</em>}
        </label>
        <label className={"tt-tribe-compose-field" + (show("text") ? " is-bad" : "")}>
          <span>
            Details
            <i className="tt-num">{d.text.length > 800 ? `${1000 - d.text.length} left` : ""}</i>
          </span>
          <textarea value={d.text} maxLength={1000} rows={5} placeholder={prompt.text} onChange={(e) => set({ text: e.target.value })}
            aria-invalid={!!show("text")} />
          {show("text") && <em>{errs.text}</em>}
        </label>
        {k.joinable && (
          <div className="tt-tribe-compose-row">
            <span>
              <b>{d.kind === "Carpool" ? "Spare seats" : d.kind === "Buddy" ? "How many people" : "Spaces"}</b>
              <small>{d.kind === "Carpool" ? "Not counting you" : "You accept each request yourself"}</small>
            </span>
            <Stepper value={d.capacity} min={1} max={20} onChange={(capacity) => set({ capacity })}
              label={d.kind === "Carpool" ? "Spare seats" : "Spaces"} />
          </div>
        )}
        {k.dated && places.length > 0 && (
          <div className="tt-tribe-compose-meet">
            <b>Meeting at <small>optional</small></b>
            <div className="tt-tribe-compose-meet-row">
              {places.map((p) => (
                <Chip key={p.id} selected={d.place === p.id} onToggle={() => set({ place: d.place === p.id ? null : p.id })}>
                  {p.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" onClick={() => (Object.keys(errs).length ? setTried(true) : forward())}>
        Preview
      </Pressable>
    );
  } else if (name === "review") {
    const p = payload({ ...d, city }, today);
    const post = { ...p, id: "preview", host: data.name, mine: true, applicants: [], review: d.kind === "Safety report" ? "pending" : "visible" };
    body = (
      <div className="tt-tribe-compose-review">
        <PostCard post={post} preview />
        <p className="tt-tribe-compose-fine">
          {d.kind === "Safety report"
            ? "A reviewer reads it first. Until then only you can see it."
            : k.joinable
              ? `Shown to travellers in the ${city} Tribe. You'll accept or decline each request.`
              : `Shown to travellers in the ${city} Tribe under your name.`}
        </p>
        {error && <p className="tt-tribe-compose-error" role="alert">{error}</p>}
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={busy} onClick={submit}>
        {busy ? "Posting…" : d.kind === "Safety report" ? "Send for review" : `Post to ${city}`}
      </Pressable>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={`New post · ${city}`}>
      <div className="tt-tribe-compose">
        <div className="tt-tribe-compose-head">
          {step > 0 ? <IconButton icon="chevl" label="Back a step" variant="soft" onClick={backward} /> : <span className="tt-tribe-compose-gap" />}
          <ol className="tt-tribe-compose-dots" aria-label={`Step ${step + 1} of ${flow.length}`}>
            {flow.map((_, i) => (
              <li key={i} className={i < step ? "is-done" : i === step ? "is-on" : ""} />
            ))}
          </ol>
          <span className="tt-tribe-compose-gap" />
        </div>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <m.div key={name} {...slide}>
            <h3 className="tt-tribe-compose-q">{QUESTIONS[name]}</h3>
            {name !== "kind" && k && (
              <p className="tt-tribe-compose-kicker">
                <TTIcon name={k.icon} size={15} />
                {k.label}
                {d.date && name !== "when" ? ` · ${dayLabel(d.date)}` : ""}
              </p>
            )}
            {body}
          </m.div>
        </AnimatePresence>
        {footer && <div className="tt-tribe-compose-foot">{footer}</div>}
      </div>
    </Sheet>
  );
}

function Radio({ on }) {
  return (
    <span className={"tt-tribe-compose-radio" + (on ? " is-on" : "")} aria-hidden="true">
      {on && <TTIcon name="check" size={14} />}
    </span>
  );
}
