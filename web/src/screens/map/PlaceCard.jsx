import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { clock, initials, inr } from "../../app/format.js";
import { failure } from "../../app/signin.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { placeInTrip } from "../place/fit.js";
import { distanceLabel, haversineKm } from "../place/near.js";
import { planTripTo, useCityTrip } from "../place/useCityTrip.js";
import { Star, Status } from "./Cards";
import {
  goRow, hoursRow, kickerOf, openStatus, placeFacts, priceSymbols, ratingText, ratingsText, sayOf, ticketStub, tipOf,
} from "./card.js";
import { kindVars, typeLook } from "./kinds.js";
import { directionsUrl, shareFor } from "./links.js";
import { MapSheet } from "./MapSheet";
import { PhotoViewer } from "./PhotoViewer";
import { photoSrc } from "./photo-url.js";
import { hostOf, safeUrl, telHref, weekRows } from "./place-info.js";

// The place sheet: whatever is picked on the map, opened nearly full height over a dimmed map
// (the navbar steps aside). A photo of the place itself melts into the sheet; then what it is,
// a tip from the tribe, a ticket with the price, today's hours and how to get there, the one
// thing to do next, photos, what people say, and the details. Drag it down to a smaller rest or
// away, press Escape, or tap the map to close it. `info` is usePlaceDetails(spot).
export function PlaceCard({ spot, info, from, tripCtx, save, geometry, onRest, onSnapChange, onClose, searchOpen }) {
  const panel = useRef(null);
  const title = useId();
  const [snap, setSnap] = useState("full");
  const [viewer, setViewer] = useState(null); // the index it opens on
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else setSnap("full");
    setViewer(null);
  }, [spot.id]);
  useEffect(() => onSnapChange?.(snap), [snap]);

  // Escape closes the card, unless a sheet above it is open (or already took the key): that closes first.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || searchOpen) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, searchOpen]);
  // Focus comes into the card when it opens, and goes back to what opened it (a pin, a card) when
  // it closes. A tapped pin is drawn anew, so if the opener has gone, the place's pin stands in.
  const shown = useRef(spot.id);
  shown.current = spot.id;
  useEffect(() => {
    const opener = document.activeElement;
    return () => {
      const now = document.activeElement;
      if (now && now !== document.body) return;
      const pin = document.querySelector(`[data-spot="${CSS.escape(String(shown.current))}"]`);
      const target = opener && opener !== document.body && opener.isConnected ? opener : pin;
      target?.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.querySelector(".tt-map-sheet-body")?.scrollTo({ top: 0 });
  }, [spot.id]);

  const facts = placeFacts(spot, info.details);
  const look = typeLook(spot);
  return (
    <>
      <MapSheet ref={panel} tabIndex={-1} className="tt-map-card tt-k" style={kindVars(look.palette)} role="dialog" aria-modal="false"
        aria-labelledby={title} geometry={geometry} fit overlay snap={snap} onSnap={setSnap} onClose={onClose} onRest={onRest}>
        <Body key={spot.id} spot={spot} info={info} facts={facts} look={look} from={from} tripCtx={tripCtx} save={save}
          titleId={title} onClose={onClose} onPhotos={setViewer} />
      </MapSheet>
      <PhotoViewer open={viewer !== null} photos={facts.photos} start={viewer || 0} name={spot.name} onClose={() => setViewer(null)} />
    </>
  );
}

function Body({ spot, info, facts, look, from, tripCtx, save, titleId, onClose, onPhotos }) {
  const reduce = useReducedMotion();
  const loading = info.status === "loading";
  const km = from && Number.isFinite(spot.lat) ? haversineKm(from, spot) : null;
  const rise = (i) => (reduce ? {} : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.42, delay: i * 0.04, ease: [0.2, 0.8, 0.2, 1] } });
  return (
    <>
      <Hero spot={spot} facts={facts} look={look} loading={loading} save={save} onClose={onClose} onPhotos={onPhotos} />
      <m.div className="tt-pc-head" {...rise(0)}>
        <Head spot={spot} facts={facts} info={info} km={km} titleId={titleId} />
      </m.div>
      <m.div className="tt-pc-main" {...rise(2)}>
        <Tip spot={spot} />
        <Ticket spot={spot} details={info.details} km={km} loading={loading} />
        <Actions spot={spot} facts={facts} tripCtx={tripCtx} />
        {!spot.place && spot.source !== "city" && tripCtx?.trip && (
          <p className="tt-pc-aside">Trip plans use places from our guide for now. Save this one and it stays on your map.</p>
        )}
        {loading ? <LoadingSections /> : (
          <>
            <Photos photos={facts.photos} onOpen={onPhotos} />
            <Say facts={facts} />
            <Highlights items={facts.highlights} />
          </>
        )}
      </m.div>
      <InfoRows spot={spot} facts={facts} details={info.details} />
      {facts.google && (
        <p className="tt-pc-foot">
          <b>Google Maps</b>
          {facts.mapsUrl && (
            <a href={facts.mapsUrl} target="_blank" rel="noopener noreferrer">
              Open in Google Maps
              <TTIcon name="arrowne" size={14} />
            </a>
          )}
        </p>
      )}
    </>
  );
}

// ---- the photo header ----
function Hero({ spot, facts, look, loading, save, onClose, onPhotos }) {
  const { notify } = useApp();
  const ph = facts.photos[0];
  const [broken, setBroken] = useState(false);
  const url = ph && !broken ? photoSrc(ph, 800) : null;
  const saved = save.isSaved(spot);
  const credit = ph?.author?.name ? ph.author : null;
  const creditUri = safeUrl(credit?.uri);
  const onShare = async () => {
    const s = shareFor(spot);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(s.url);
        notify("Link copied");
      } catch {
        notify("Couldn't copy the link just now.");
      }
    };
    if (!navigator.share) return copy();
    try {
      await navigator.share(s);
    } catch (e) {
      if (e?.name !== "AbortError") copy();
    }
  };
  const bare = !url;
  return (
    <div className={"tt-pc-hero" + (bare ? " is-bare" : "") + (bare && loading ? " is-loading" : "")}>
      {url ? (
        <>
          <img className="tt-pc-hero-img" src={url} alt={spot.name} decoding="async" draggable={false}
            style={ph.position ? { objectPosition: ph.position } : undefined} onError={() => setBroken(true)} />
          <img className="tt-pc-hero-blur" src={url} alt="" aria-hidden="true" decoding="async" draggable={false} />
        </>
      ) : !loading && (
        <span className="tt-pc-hero-mark" aria-hidden="true">
          <TTIcon name={look.icon} size={34} />
        </span>
      )}
      <span className="tt-pc-hero-melt" aria-hidden="true" />
      <Pressable className="tt-glass-btn tt-pc-close" aria-label="Close" onClick={onClose}>
        <TTIcon name="down" size={21} />
      </Pressable>
      <span className="tt-pc-tools">
        <Pressable className="tt-glass-btn" aria-label={`Share ${spot.name}`} onClick={onShare}>
          <TTIcon name="share" size={19} />
        </Pressable>
        <Pressable className={"tt-glass-btn tt-heart" + (saved ? " is-on" : "")} aria-pressed={saved}
          aria-label={saved ? `Saved. Remove ${spot.name} from saved` : `Save ${spot.name}`} onClick={() => save.toggle(spot)}>
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span key={saved ? "on" : "off"} className="tt-heart-ic" initial={{ scale: 0.4 }} animate={{ scale: 1 }}
              exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 16 }}>
              <TTIcon name={saved ? "heartf" : "heart"} size={19} />
            </m.span>
          </AnimatePresence>
        </Pressable>
      </span>
      {url && credit && (
        creditUri ? (
          <a className="tt-pc-credit" href={creditUri} target="_blank" rel="noopener noreferrer">Photo · {credit.name}</a>
        ) : <span className="tt-pc-credit">Photo · {credit.name}</span>
      )}
      {url && ph.caption && !credit && <span className="tt-pc-credit">{ph.caption}</span>}
      {url && facts.photos.length > 1 && (
        <Pressable className="tt-photo-chip tt-pc-count tt-num" onClick={() => onPhotos(0)} aria-label={`See all ${facts.photos.length} photos`}>
          <TTIcon name="camera" size={15} />
          {facts.photos.length} photos
        </Pressable>
      )}
    </div>
  );
}

// ---- what it is ----
function Head({ spot, facts, info, km, titleId }) {
  const p = spot.place;
  const r = ratingText(facts.rating);
  const count = ratingsText(facts.ratings);
  const fee = p && Number.isFinite(p.fee) && p.tag !== "Food" && p.tag !== "Shopping" ? (p.fee ? `Entry ${inr(p.fee)}` : "Free entry") : null;
  const rest = [count ? `(${count})` : null, facts.priceText || priceSymbols(facts.price) || fee, km != null ? distanceLabel(km) : null].filter(Boolean);
  const status = openStatus(spot, info.details, new Date());
  const kicker = kickerOf(spot, facts);
  const long = spot.name.length > 28 ? " is-longer" : spot.name.length > 18 ? " is-long" : "";
  return (
    <>
      {kicker && <p className="tt-kicker">{kicker}</p>}
      <h2 id={titleId} className={"tt-pc-name" + long}>{spot.name}</h2>
      {(r || rest.length > 0 || spot.gem) && (
        <p className="tt-pc-meta tt-num">
          {r && (
            <span className="tt-pc-rating" role="img" aria-label={`Rated ${r} out of 5${count ? `, from ${count} reviews` : ""}`}>
              <Star />
              <b>{r}</b>
            </span>
          )}
          {rest.length > 0 && <span aria-hidden={!!r && rest[0] === `(${count})` ? undefined : undefined}>{(r ? " " : "") + rest.join(" · ")}</span>}
          {spot.gem && (
            <span className="tt-pc-gem">
              <TTIcon name="spark" size={12} />
              Hidden gem
            </span>
          )}
        </p>
      )}
      {!r && info.status === "loading" && <span className="tt-map-skel is-line" aria-hidden="true" />}
      <Status status={status} className="tt-pc-status" />
    </>
  );
}

// A tip from the tribe (or our guide's note on a catalogue place).
function Tip({ spot }) {
  const tip = tipOf(spot);
  if (!tip) return null;
  return (
    <figure className="tt-tip">
      <span className="tt-tip-av" aria-hidden="true">{tip.by ? initials(tip.by) : <TTIcon name="spark" size={18} />}</span>
      <span>
        <blockquote>“{tip.text}”</blockquote>
        <figcaption>{tip.by ? `${tip.by}, from your tribe` : "From the TripTribe guide"}</figcaption>
      </span>
    </figure>
  );
}

// The ticket: what it costs (or when it closes, or its rating) on a stub, then today's hours
// and how far it is.
function Ticket({ spot, details, km, loading }) {
  const stub = ticketStub(spot, details);
  const hours = hoursRow(spot, details);
  const go = goRow(km);
  if (!stub && !hours && !go) return loading ? <span className="tt-map-skel is-ticket" aria-hidden="true" /> : null;
  return (
    <div className={"tt-ticket" + (stub ? "" : " is-plain")}>
      {stub && (
        <div className="tt-ticket-stub">
          <span className="tt-ticket-label">{stub.label}</span>
          <b className={"tt-ticket-value tt-num" + (stub.long ? " is-long" : "")}>{stub.value}</b>
          <i className="tt-ticket-notch is-top" aria-hidden="true" />
          <i className="tt-ticket-notch is-bottom" aria-hidden="true" />
        </div>
      )}
      <div className="tt-ticket-rows tt-num">
        {hours && (
          <span>
            <TTIcon name="clock" size={17} />
            {hours}
          </span>
        )}
        {go && (
          <span>
            <TTIcon name={go.mode === "walk" ? "walk" : "auto"} size={17} />
            {go.text}
          </span>
        )}
        {!hours && !go && loading && <span className="tt-map-skel is-line" aria-hidden="true" />}
      </div>
    </div>
  );
}

// ---- the one thing to do next ----
const Round = ({ icon, label, href, onPress, disabled, busy }) => {
  const link = href ? { as: "a", href, target: href.startsWith("tel:") ? undefined : "_blank", rel: "noopener noreferrer" } : {};
  return (
    <Pressable className="tt-pc-round" aria-label={label} onClick={onPress} disabled={disabled} aria-busy={busy || undefined} {...link}>
      {busy ? <span className="tt-map-spin is-small" aria-hidden="true" /> : <TTIcon name={icon} size={21} />}
    </Pressable>
  );
};

function Directions({ spot }) {
  return (
    <Pressable as="a" className="tt-pc-primary" href={directionsUrl(spot)} target="_blank" rel="noopener noreferrer">
      <TTIcon name="dir" size={20} />
      Directions
    </Pressable>
  );
}

function Actions({ spot, facts, tripCtx }) {
  const { go } = useApp();
  const p = spot.place;
  const phone = telHref(facts.phone);
  let primary, second = null;
  if (p && tripCtx?.trip && tripCtx.trip.city === p.city) {
    primary = <DayAdd place={p} tripCtx={tripCtx} />;
    second = <Round icon="dir" label={`Directions to ${spot.name}`} href={directionsUrl(spot)} />;
  } else if (p) {
    primary = <Directions spot={spot} />;
    second = <CityTripRound place={p} />;
  } else if (spot.source === "city") {
    primary = (
      <Pressable className="tt-pc-primary" onClick={() => planTripTo(spot.name, go)}>
        <TTIcon name="plane" size={19} className="tt-pc-coral" />
        Plan a trip
      </Pressable>
    );
    if (spot.catalogue) second = <Round icon="map" label={`${spot.name} city guide`} onPress={() => go("guide/" + encodeURIComponent(spot.name))} />;
  } else {
    primary = <Directions spot={spot} />;
    if (phone) second = <Round icon="phone" label={`Call ${spot.name}`} href={phone} />;
    else if (facts.website) second = <Round icon="globe" label={`${spot.name} website`} href={facts.website} />;
  }
  return (
    <div className="tt-pc-acts">
      {primary}
      {second}
    </div>
  );
}

// On the map's trip: add straight to the day being shown.
function DayAdd({ place, tripCtx }) {
  const { go, notify } = useApp();
  const { trip, day, act } = tripCtx;
  const [busy, setBusy] = useState(false);
  const planned = placeInTrip(trip, place.id);
  if (planned) {
    return (
      <Pressable className="tt-pc-primary is-soft" onClick={() => go("trip/" + trip.id)}>
        <TTIcon name="check" size={19} />
        On Day {planned.day + 1} · {clock(planned.stop.arrival)}
      </Pressable>
    );
  }
  const add = async () => {
    setBusy(true);
    try {
      const t = await act("add", { day, place: place.id });
      const stop = t?.days?.[day]?.find((s) => s.id === place.id);
      notify(`${place.name} added to Day ${day + 1}${stop ? " · " + clock(stop.arrival) : ""}`,
        { label: "View day", onPress: () => go("trip/" + trip.id) });
    } catch (e) {
      notify(...failure(e, go));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable className="tt-pc-primary" disabled={busy} onClick={add}>
      <TTIcon name="calplus" size={20} className="tt-pc-coral" />
      {busy ? "Adding…" : `Add to Day ${day + 1}`}
    </Pressable>
  );
}

// Anywhere else: your next trip to that city, on the day it fits best (as the place page does).
function CityTripRound({ place }) {
  const { go } = useApp();
  const cityTrip = useCityTrip(place.city);
  const plan = cityTrip.planFor(place.id);
  const trip = cityTrip.summary;
  if (plan.kind === "none") return <Round icon="calplus" label={`Plan a trip to ${place.city}`} onPress={() => planTripTo(place.city, go)} />;
  if (plan.kind === "loading") return <Round icon="calplus" label="Finding the best day in your trip" disabled busy />;
  if (plan.kind === "planned") {
    return <Round icon="check" label={`In your ${place.city} trip, Day ${plan.day + 1} at ${clock(plan.stop.arrival)}`} onPress={() => go("trip/" + trip.id)} />;
  }
  if (plan.kind === "full") return <Round icon="cal" label={`Open your ${place.city} trip: no free slot on the days left`} onPress={() => go("trip/" + trip.id)} />;
  const busy = cityTrip.busy === place.id;
  return (
    <Round icon="calplus" label={`Add to your ${place.city} trip, Day ${plan.day + 1}, ${plan.part}`} busy={busy} disabled={busy}
      onPress={() => cityTrip.add(place.id)} />
  );
}

// ---- photos, what people say, highlights ----
function Photos({ photos, onOpen }) {
  const [broken, setBroken] = useState(() => new Set());
  const list = photos.map((p, i) => ({ p, i })).filter(({ p }) => !broken.has(p.url)).slice(0, 3);
  if (photos.length < 2 || list.length < 2) return null;
  return (
    <section className="tt-pc-sec" aria-label="Photos">
      <div className="tt-pc-sec-hd">
        <h3>Photos</h3>
        <Pressable className="tt-pc-more tt-num" onClick={() => onOpen(0)}>See all {photos.length}</Pressable>
      </div>
      <div className={"tt-mosaic" + (list.length === 2 ? " is-two" : "")}>
        {list.map(({ p, i }, k) => (
          <Pressable key={p.url} className="tt-mosaic-tile" onClick={() => onOpen(i)} aria-label={`Photo ${i + 1} of ${photos.length}`}>
            <img src={photoSrc(p, k === 0 ? 800 : 400)} alt="" loading="lazy" decoding="async" draggable={false}
              onError={() => setBroken((b) => new Set(b).add(p.url))} />
          </Pressable>
        ))}
      </div>
    </section>
  );
}

function Say({ facts }) {
  const say = sayOf(facts);
  if (!say) return null;
  const r = say.review;
  const author = r?.author?.name;
  const uri = safeUrl(r?.author?.uri);
  return (
    <section className="tt-pc-sec" aria-label="What people say">
      <h3>What people say</h3>
      <blockquote className={"tt-pc-quote" + (r ? " is-review" : "")}>“{say.quote}”</blockquote>
      {say.source && <p className="tt-pc-src">{say.source}</p>}
      {r && (
        <p className="tt-pc-src tt-num">
          {author && (uri ? <a href={uri} target="_blank" rel="noopener noreferrer">{author}</a> : author)}
          {Number.isFinite(r.rating) && <span className="tt-pc-src-star"><Star size={11} />{r.rating}</span>}
          {r.when && <span>{r.when}</span>}
          <span>Google review</span>
        </p>
      )}
    </section>
  );
}

function Highlights({ items }) {
  if (!items.length) return null;
  return (
    <ul className="tt-hl" aria-label="Highlights">
      {items.map((h) => (
        <li key={h}>
          <span aria-hidden="true"><TTIcon name="check" size={13} /></span>
          {h}
        </li>
      ))}
    </ul>
  );
}

function LoadingSections() {
  return (
    <div className="tt-pc-loading" aria-hidden="true">
      <span className="tt-map-skel is-mosaic" />
      <span className="tt-map-skel is-line" />
      <span className="tt-map-skel is-line is-short" />
    </div>
  );
}

// ---- the details: hours (opening to the week), address, phone, website, our guide ----
function HoursRow({ text, week }) {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  const inner = (
    <>
      <TTIcon name="clock" size={20} />
      <span className="tt-info-tx tt-num">{text}</span>
    </>
  );
  return (
    <li>
      {week.length > 0 ? (
        <button type="button" className="tt-info-row" aria-expanded={show} onClick={() => setShow((s) => !s)}>
          {inner}
          <span className="tt-info-more">
            {show ? "Less" : "All week"}
            <TTIcon name="down" size={15} />
          </span>
        </button>
      ) : (
        <div className="tt-info-row">{inner}</div>
      )}
      <AnimatePresence initial={false}>
        {show && (
          <m.ul key="week" className="tt-week" initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.32, 0.72, 0, 1] }}>
            {week.map((r) => (
              <li key={r.day || r.hours} className={r.today ? "is-today" : undefined}>
                <span>{r.day}</span>
                <span className="tt-num">{r.hours}</span>
              </li>
            ))}
          </m.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

function InfoRows({ spot, facts, details }) {
  const { go } = useApp();
  const p = spot.place;
  const hours = hoursRow(spot, details);
  const phone = telHref(facts.phone);
  const host = hostOf(facts.website);
  const where = facts.address || [spot.area, spot.city !== spot.name && spot.city, spot.source === "city" && spot.state].filter(Boolean).join(", ");
  const rows = [];
  if (hours) rows.push(<HoursRow key="hours" text={hours} week={weekRows(facts.week)} />);
  if (where) {
    rows.push(
      <li key="where">
        <div className="tt-info-row">
          <TTIcon name="pin" size={20} />
          <span className="tt-info-tx">{where}</span>
        </div>
      </li>,
    );
  }
  if (phone) {
    rows.push(
      <li key="phone">
        <a className="tt-info-row" href={phone}>
          <TTIcon name="phone" size={20} />
          <span className="tt-info-tx tt-num">{facts.phone}</span>
        </a>
      </li>,
    );
  }
  if (facts.website && host) {
    rows.push(
      <li key="web">
        <a className="tt-info-row" href={facts.website} target="_blank" rel="noopener noreferrer">
          <TTIcon name="globe" size={20} />
          <span className="tt-info-tx">{host}</span>
          <TTIcon name="chev" size={17} />
        </a>
      </li>,
    );
  }
  if (p) {
    rows.push(
      <li key="guide">
        <Pressable className="tt-info-row is-guide" onClick={() => go("place/" + p.id)}>
          <TTIcon name="spark" size={20} />
          <span className="tt-info-tx">
            Our guide to {p.name}
            <small>Best time to go, tips and what's near</small>
          </span>
          <TTIcon name="chev" size={17} />
        </Pressable>
      </li>,
    );
  }
  return rows.length ? <ul className="tt-info">{rows}</ul> : null;
}
