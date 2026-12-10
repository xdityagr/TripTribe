import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { signInAction } from "../../app/signin.js";
import { dayLabel, monthName, todayIso } from "../../app/format.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { Sheet } from "../../kit/Sheet";
import { Calendar } from "../../kit/Calendar";
import { Stepper } from "../../kit/Stepper";
import { Segmented } from "../../kit/Segmented";
import { IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { springs, stagger } from "../../kit/motion.js";
import { photoSpot } from "../place/spot.js";
import { PostItem } from "../feed/PostItem";
import { PhotoPicker, releasePreviews, useUploads } from "../feed/PhotoPicker";
import { mediaIds, uploadLabel, uploadSummary } from "../feed/uploads.js";
import {
  AUDIENCE, CAPTION_MAX, NEW_KINDS, audienceLine, captionError, composerSteps, draftPost, kindPayload, photoPayload,
  previewPhotos, snapshotOf, takesPhotos, tripPayload,
} from "../feed/compose.js";
import { readAuthor } from "../feed/posts.js";
import { KINDS, PROMPTS, draftErrors, kindOf } from "./feed.js";
import { Glyph } from "./Glyph";

const START_CAPACITY = { "Join a day": 4, Buddy: 1, Carpool: 2 };

const QUESTIONS = {
  kind: "What would you like to share?",
  photos: "Pick your photos",
  trip: "Which trip?",
  caption: "Say something about it",
  when: "Which day?",
  where: "Which place is it about?",
  details: "Tell people about it",
  review: "Looks good?",
};

// The guided composer: one question at a time, then a preview of the post as it will appear.
//   start: { kind, trip } to open part-way in (the trip's "Share to Tribe", a photo shortcut).
export function Composer({ open, start, city, onClose, onPosted }) {
  const { data, notify, go } = useApp();
  const reduce = useReducedMotion();
  const today = todayIso();
  const signedIn = !!data.account;
  // Every post needs an account; the server says so too. Guests see the kinds, then a way to sign in.
  const needsAccount = () => !signedIn;
  const blank = (s = {}) => ({
    kind: s.kind || null, date: null, place: null, title: "", text: "", capacity: 3, city, visibility: "city", trip: s.trip || null,
  });
  const [d, setD] = useState(blank);
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [trip, setTrip] = useState(null);
  const kept = useRef(uploads);
  kept.current = uploads;
  const { pick } = useUploads(uploads, setUploads, {
    onTooMany: (n) => notify(`A post holds six photos, so ${n === 1 ? "one was" : n + " were"} left out.`),
  });

  useEffect(() => {
    if (!open) return;
    releasePreviews(kept.current);
    setUploads([]);
    const s = needsAccount(start?.kind) ? {} : start || {};
    setD(blank(s));
    setStep(s.kind === "trip" && s.trip ? 2 : s.kind ? 1 : 0);
    setDir(1);
    setTried(false);
    setError(null);
    setBusy(false);
  }, [open]);

  // The full trip, for the ticket in the preview (its stops by name, its pace).
  useEffect(() => {
    setTrip(null);
    if (!d.trip) return;
    let alive = true;
    api("trips/" + d.trip).then((t) => alive && setTrip(t)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [d.trip]);

  const flow = d.kind ? composerSteps(d.kind) : ["kind", "", "", ""];
  const name = flow[step];
  const k = d.kind && !NEW_KINDS.some((x) => x.kind === d.kind) ? kindOf(d.kind) : null;
  const set = (patch) => setD((x) => ({ ...x, ...patch }));
  const forward = () => {
    setDir(1);
    setTried(false);
    setStep((s) => s + 1);
  };
  const backward = () => {
    setDir(-1);
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };
  const choose = (kind) => {
    if (needsAccount(kind)) {
      const what = kind === "trip" ? "share trips" : kind === "photo" ? "share photos" : "post on the Tribe";
      notify(`Make an account to ${what}. It takes a minute.`, signInAction(go, onClose));
      return;
    }
    if (kind !== d.kind) {
      releasePreviews(uploads);
      setUploads([]);
    }
    set({ kind, capacity: START_CAPACITY[kind] || 1, place: null, date: null, trip: kind === "trip" ? d.trip : null, city: d.city || city });
    forward();
  };

  const summary = uploadSummary(uploads);
  const errs = k ? draftErrors({ ...d }) : {};
  const capErr = captionError(d.text);
  const cities = Object.keys(data.cities || {});
  const places = useMemo(() => Object.values(data.places).filter((p) => p.city === d.city), [d.city, data.places]);
  const marks = useMemo(() => Object.fromEntries((data.holidays || []).map((h) => [h.date, "holiday"])), [data.holidays]);
  // Only the organiser can post a trip to the feed (the server checks too), so joined trips aren't offered.
  const myTrips = useMemo(
    () => (data.trips || []).filter((t) => t.owner !== false).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [data.trips],
  );
  const picked = myTrips.find((t) => t.id === d.trip);
  const author = { ...readAuthor({ author: data.account ? { ...data.account, name: data.name } : null, host: data.name }) };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      let reply;
      if (d.kind === "photo") reply = await api("community", photoPayload(d, mediaIds(uploads), today));
      else if (d.kind === "trip") reply = await api(`trips/${encodeURIComponent(d.trip)}/share`, tripPayload(d));
      else reply = await api("community", kindPayload(d, mediaIds(uploads), today));
      onPosted({ ...d, city: d.kind === "trip" ? picked?.city || d.city : d.city }, reply);
    } catch (e) {
      setError(e.message);
      if (e.status === 401) notify(e.message, signInAction(go, onClose));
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

  const audience = (
    <div className="tt-tribe-compose-aud">
      <b>Who sees it</b>
      {signedIn ? (
        <Segmented label="Who sees it" variant="light" options={AUDIENCE} value={d.visibility}
          onChange={(visibility) => set({ visibility })} />
      ) : null}
      <small>
        <Glyph name={d.visibility === "tribe" ? "lock" : "globe"} size={14} />
        {audienceLine(d.visibility, d.kind === "trip" ? picked?.city || d.city : d.city)}
      </small>
    </div>
  );

  let body, footer;
  if (name === "kind") {
    const tripCity = myTrips[0]?.city || city;
    body = (
      <>
        <div className="tt-tribe-compose-feature">
          {NEW_KINDS.map((x, i) => {
            const ph = cityPhoto(x.kind === "trip" ? tripCity : d.city || city);
            return (
              <m.div key={x.kind} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ ...springs.sheet, delay: stagger(i) }}>
                <Pressable className={"tt-tribe-compose-tile is-" + x.kind} onClick={() => choose(x.kind)}>
                  <img src={ph.small || ph.src} alt="" style={{ objectPosition: x.kind === "trip" ? "30% 40%" : ph.position }} />
                  <span className="tt-tribe-compose-tile-ic">
                    {x.icon === "photos" ? <Glyph name="photos" size={22} /> : <TTIcon name={x.icon} size={22} />}
                  </span>
                  <span className="tt-tribe-compose-tile-tx">
                    <b>{x.label}</b>
                    <small>{signedIn ? x.blurb : "Sign in to share"}</small>
                  </span>
                </Pressable>
              </m.div>
            );
          })}
        </div>
        <p className="tt-tribe-compose-or">Or bring people together</p>
        <div className="tt-tribe-compose-kinds">
          {KINDS.map((x, i) => (
            <m.div key={x.kind} initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.sheet, delay: stagger(i + 2) }}>
              <Pressable className={"tt-tribe-compose-kind" + (d.kind === x.kind ? " is-on" : "")} onClick={() => choose(x.kind)}>
                <TTIcon name={x.icon} size={22} />
                <b>{x.label}</b>
                <small>{signedIn ? x.blurb : "Sign in to post"}</small>
              </Pressable>
            </m.div>
          ))}
        </div>
      </>
    );
  } else if (name === "photos") {
    body = (
      <>
        <p className="tt-tribe-compose-sub">Up to six. They're made smaller on your phone first, so they upload quickly.</p>
        <PhotoPicker uploads={uploads} setUploads={setUploads} pick={pick} />
        {uploads.length > 1 && <p className="tt-tribe-compose-fine">Tap a photo to make it the cover.</p>}
      </>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={!uploads.length} onClick={forward}>
        {uploads.length ? `Next · ${uploads.length} ${uploads.length === 1 ? "photo" : "photos"}` : "Add a photo to go on"}
      </Pressable>
    );
  } else if (name === "trip") {
    body = myTrips.length ? (
      <div className="tt-tribe-compose-places" role="radiogroup" aria-label="Trip">
        {myTrips.map((t, i) => {
          const ph = cityPhoto(t.city);
          const days = t.duration || 1;
          return (
            <m.div key={t.id} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ ...springs.sheet, delay: stagger(i) }}>
              <Pressable role="radio" aria-checked={d.trip === t.id} className={"tt-tribe-compose-place" + (d.trip === t.id ? " is-on" : "")}
                onClick={() => set({ trip: t.id, city: t.city })}>
                <span className="tt-tribe-compose-place-ph" style={{ backgroundImage: `url(${ph.small || ph.src})`, backgroundPosition: ph.position, backgroundSize: "cover" }} />
                <span className="tt-tribe-compose-place-tx">
                  <b>{t.title || t.city}</b>
                  <small className="tt-num">
                    {t.city} · {t.date ? monthName(t.date) + " · " : ""}
                    {days} {days === 1 ? "day" : "days"}
                    {typeof t.stops === "number" ? ` · ${t.stops} stops` : ""}
                  </small>
                </span>
                <Radio on={d.trip === t.id} />
              </Pressable>
            </m.div>
          );
        })}
      </div>
    ) : (
      <div className="tt-tribe-compose-none">
        <TTIcon name="ticket2" size={28} />
        <b>No trips to share yet</b>
        <span>Plan one first. Then share it here for travellers to copy. Trips you joined are the organiser's to share.</span>
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={!d.trip} onClick={forward}>
        {picked ? `Next · ${picked.city}` : "Pick a trip"}
      </Pressable>
    );
  } else if (name === "caption") {
    const isTrip = d.kind === "trip";
    body = (
      <div className="tt-tribe-compose-form">
        {isTrip && picked && (
          <div className="tt-tribe-compose-attached">
            <img src={cityPhoto(picked.city).small} alt="" />
            <span>
              <small>Sharing</small>
              <b>{picked.title || picked.city}</b>
            </span>
            <Pressable className="tt-tribe-compose-change" onClick={backward}>
              Change
            </Pressable>
          </div>
        )}
        {!isTrip && uploads.length > 0 && (
          <div className="tt-tribe-compose-strip" aria-label={`${uploads.length} photos`}>
            {uploads.map((u) => (
              <img key={u.key} src={u.preview || u.media?.thumb} alt="" />
            ))}
            {summary.busy > 0 && <span className="tt-num">{Math.round(summary.progress * 100)}%</span>}
          </div>
        )}
        <label className={"tt-tribe-compose-field" + (tried && capErr ? " is-bad" : "")}>
          <span>
            {isTrip ? "A few words" : "Caption"} <i className="tt-num">{d.text.length > CAPTION_MAX - 200 ? `${CAPTION_MAX - d.text.length} left` : "optional"}</i>
          </span>
          <textarea value={d.text} maxLength={CAPTION_MAX} rows={4}
            placeholder={isTrip ? "What made it work? Who is it good for?" : "What made this moment?"}
            onChange={(e) => set({ text: e.target.value })} aria-invalid={!!(tried && capErr)} />
          {tried && capErr && <em>{capErr}</em>}
        </label>
        {!isTrip && (
          <div className="tt-tribe-compose-meet">
            <b>Where was this?</b>
            <div className="tt-tribe-compose-cities" role="radiogroup" aria-label="City">
              {cities.map((c) => (
                <Pressable key={c} role="radio" aria-checked={d.city === c} className={"tt-tribe-city" + (d.city === c ? " is-on" : "")}
                  onClick={() => set({ city: c, place: null })}>
                  <span className="tt-tribe-city-ph" style={{ backgroundImage: `url(${cityPhoto(c).small})` }} />
                  {c}
                </Pressable>
              ))}
            </div>
            {places.length > 0 && (
              <>
                <b className="tt-tribe-compose-sublabel">Tag a place <small>optional</small></b>
                <div className="tt-tribe-compose-meet-row">
                  {places.map((p) => (
                    <Chip key={p.id} icon={d.place === p.id ? "pin" : undefined} selected={d.place === p.id}
                      onToggle={() => set({ place: d.place === p.id ? null : p.id })}>
                      {p.name}
                    </Chip>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {audience}
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" onClick={() => (capErr ? setTried(true) : forward())}>
        Preview
      </Pressable>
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
              <small>About {d.city} in general</small>
            </span>
            <Radio on={!d.place} />
          </Pressable>
        )}
        {places.map((p) => (
          <Pressable key={p.id} role="radio" aria-checked={d.place === p.id} className={"tt-tribe-compose-place" + (d.place === p.id ? " is-on" : "")}
            onClick={() => set({ place: p.id })}>
            <span className="tt-tribe-compose-place-ph" style={{ backgroundImage: `url(${placePhoto(p).small})`, backgroundPosition: photoSpot(p.id) }} />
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
        {takesPhotos(d.kind) && signedIn && (
          <div className="tt-tribe-compose-meet">
            <b>Photos <small>optional</small></b>
            <PhotoPicker uploads={uploads} setUploads={setUploads} pick={pick} compact />
          </div>
        )}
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
        {d.kind !== "Safety report" && audience}
      </div>
    );
    footer = (
      <Pressable className="tt-tribe-compose-next" onClick={() => (Object.keys(errs).length ? setTried(true) : forward())}>
        Preview
      </Pressable>
    );
  } else if (name === "review") {
    const snap = d.kind === "trip" ? snapshotOf(trip) || (picked ? { id: picked.id, city: picked.city, title: picked.title, days: picked.duration, stop_count: picked.stops } : null) : null;
    const post = draftPost(d, { photos: previewPhotos(uploads), author, today, trip: snap });
    const waiting = (d.kind === "photo" || takesPhotos(d.kind)) && summary.total > 0 && !summary.ready;
    const where = d.kind === "trip" ? picked?.city || d.city : d.city;
    body = (
      <div className="tt-tribe-compose-review">
        <PostItem post={post} preview />
        <p className="tt-tribe-compose-fine">
          {d.kind === "Safety report"
            ? "A reviewer reads it first. Until then only you can see it."
            : k?.joinable
              ? `${audienceLine(d.visibility, where)} You'll accept or decline each request.`
              : d.kind === "trip"
                ? `${audienceLine(d.visibility, where)} Anyone who sees it can copy the plan into a trip of their own.`
                : audienceLine(d.visibility, where)}
        </p>
        {error && <p className="tt-tribe-compose-error" role="alert">{error}</p>}
      </div>
    );
    const label = busy
      ? "Posting…"
      : waiting
        ? uploadLabel(summary)
        : d.kind === "Safety report"
          ? "Send for review"
          : d.visibility === "tribe"
            ? "Share with your tribe"
            : `Post to ${where}`;
    footer = (
      <Pressable className="tt-tribe-compose-next" disabled={busy || waiting} onClick={submit}>
        {waiting && summary.busy > 0 && (
          <span className="tt-tribe-compose-bar" aria-hidden="true">
            <m.i initial={false} animate={{ scaleX: summary.progress }} transition={{ type: "spring", stiffness: 120, damping: 24 }} />
          </span>
        )}
        <span className="tt-tribe-compose-next-tx">{label}</span>
      </Pressable>
    );
  }

  const title = d.kind === "trip" ? "Share to Tribe" : `New post · ${d.kind === "photo" ? d.city : city}`;
  const kicker = k
    ? { icon: <TTIcon name={k.icon} size={15} />, text: k.label + (d.date && name !== "when" ? ` · ${dayLabel(d.date)}` : "") }
    : d.kind === "photo"
      ? { icon: <Glyph name="photos" size={15} />, text: "Photos" }
      : d.kind === "trip"
        ? { icon: <TTIcon name="ticket2" size={15} />, text: picked ? `Trip · ${picked.city}` : "Trip" }
        : null;

  return (
    <Sheet open={open} onClose={onClose} title={title}>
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
            {name !== "kind" && kicker && (
              <p className="tt-tribe-compose-kicker">
                {kicker.icon}
                {kicker.text}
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
