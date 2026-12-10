import React, { forwardRef, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { clock, duration, inr } from "../../app/format.js";
import { failure } from "../../app/signin.js";
import { useSaved } from "../../app/saved.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { firstSentence, hoursLabel, nowMinutes, openState } from "../place/hours.js";
import { placeInTrip } from "../place/fit.js";
import { distanceLabel, haversineKm, walkMinutes } from "../place/near.js";
import { planTripTo, useCityTrip } from "../place/useCityTrip.js";
import { directionsUrl, shareFor } from "./links.js";
import { MapSheet } from "./MapSheet";
import { ownPhoto } from "./photo.js";
import { cardPhotos, countText, hostOf, openLine, priceText, ratingText, safeUrl, starShare, telHref, tileWidth, weekRows } from "./place-info.js";
import { KindTile } from "./Thumb";

const STRIP_H = 148;

// How far, and on foot when that's reasonable.
function distanceText(spot, from) {
  if (!from) return null;
  const km = haversineKm(from, spot);
  if (km < 0.05) return "You're here";
  return km <= 3 ? `${distanceLabel(km)} away · about ${duration(walkMinutes(km))} on foot` : `${distanceLabel(km)} from you`;
}

// The card for whatever is picked on the map: a bottom sheet that rests at peek, half or full,
// with the place's photos, rating, hours and contact when we have them (info, from details.js).
// Drag it down, press Escape or tap the map to close it; the map stays usable behind it.
export function PlaceCard({ spot, info, from, tripCtx, mapSaved, geometry, onRest, onClose, searchOpen }) {
  const reduce = useReducedMotion();
  const panel = useRef(null);
  const title = useId();
  const [snap, setSnap] = useState("half");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else setSnap("half");
  }, [spot.id]);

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
  // Focus comes into the card when it opens, and goes back to what opened it (a pin, a row) when it
  // closes. A tapped pin is drawn anew, so if the opener has gone, the place's pin stands in for it.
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
  }, [spot.id]);

  const fade = reduce ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.22 } };
  return (
    <MapSheet ref={panel} tabIndex={-1} className="tt-map-card" role="dialog" aria-modal="false" aria-labelledby={title}
      geometry={geometry} fit snap={snap} onSnap={setSnap} onClose={onClose} onRest={onRest}
      grab={(
        <m.div key={spot.id} {...fade}>
          <Head spot={spot} info={info} titleId={title} onClose={onClose} />
        </m.div>
      )}>
      <m.div key={spot.id} className="tt-map-card-body" {...fade}>
        <Body spot={spot} info={info} from={from} tripCtx={tripCtx} mapSaved={mapSaved} />
      </m.div>
    </MapSheet>
  );
}

function Stars({ rating }) {
  const row = [0, 1, 2, 3, 4].map((i) => <TTIcon key={i} name="star" size={13} />);
  return (
    <span className="tt-map-stars" aria-hidden="true">
      <span className="tt-map-stars-row">{row}</span>
      <span className="tt-map-stars-row is-fill" style={{ width: `${starShare(rating) * 100}%` }}>{row}</span>
    </span>
  );
}

// Rating, price and "hidden gem", on one line under the name.
function Meta({ details, gem }) {
  const r = ratingText(details?.rating);
  const count = countText(details?.ratings);
  const price = priceText(details?.price);
  if (!r && !price && !gem) return null;
  return (
    <p className="tt-map-card-meta">
      {r && (
        <span className="tt-map-rating" role="img" aria-label={`Rated ${r} out of 5${count ? `, ${count} reviews` : ""}`}>
          <b className="tt-num">{r}</b>
          <Stars rating={details.rating} />
          {count && <small className="tt-num">({count})</small>}
        </span>
      )}
      {price && <span className="tt-map-price" role="img" aria-label={price.words}>{price.text}</span>}
      {gem && (
        <span className="tt-map-gem">
          <TTIcon name="spark" size={12} />
          Hidden gem
        </span>
      )}
    </p>
  );
}

function Head({ spot, info, titleId, onClose }) {
  const p = spot.place;
  const where = [spot.area, spot.city !== spot.name && spot.city, spot.source === "city" && spot.state].filter(Boolean);
  const kicker = p ? `${p.tag} · ${p.city}` : [spot.label, where[0]].filter(Boolean).join(" · ");
  return (
    <div className="tt-map-card-head">
      <KindTile color={spot.color} icon={spot.icon} size={46} />
      <div className="tt-map-card-hd">
        <p className="tt-map-kicker">{kicker}</p>
        <h2 id={titleId} className={"tt-map-card-name" + (spot.name.length > 22 ? " is-long" : "")}>{spot.name}</h2>
        {info.status === "loading" ? <span className="tt-map-skel is-line" aria-hidden="true" /> : <Meta details={info.details} gem={spot.gem} />}
      </div>
      <Pressable className="tt-map-card-x" aria-label="Close" onClick={onClose}>
        <TTIcon name="x" size={17} />
      </Pressable>
    </div>
  );
}

// The place's photos, swiped sideways. Each shows who took it (the photo's terms ask for that).
function PhotoStrip({ photos, name }) {
  const [broken, setBroken] = useState(() => new Set());
  const list = photos.filter((p) => !broken.has(p.url));
  if (!list.length) return null;
  const single = list.length === 1;
  return (
    <div className={"tt-map-photos" + (single ? " is-single" : "")} role="group" aria-label={`Photos of ${name}`}>
      {list.map((p, i) => (
        <figure key={p.url} className="tt-map-photo" style={single ? undefined : { width: tileWidth(p.ratio, STRIP_H) }}>
          <img src={p.url} alt={single ? `${name}` : `${name}, photo ${i + 1} of ${list.length}`} loading={i < 2 ? "eager" : "lazy"}
            decoding="async" draggable={false} style={p.position ? { objectPosition: p.position } : undefined}
            onError={() => setBroken((b) => new Set(b).add(p.url))} />
          {(p.author || p.caption) && (
            <figcaption>
              {p.caption ? p.caption : p.author.uri ? (
                <a href={p.author.uri} target="_blank" rel="noopener noreferrer">{p.author.name}</a>
              ) : p.author.name}
            </figcaption>
          )}
        </figure>
      ))}
    </div>
  );
}

function StripSkeleton() {
  return (
    <div className="tt-map-photos is-loading" aria-hidden="true">
      <span className="tt-map-skel is-photo" />
      <span className="tt-map-skel is-photo" />
      <span className="tt-map-skel is-photo" />
    </div>
  );
}

// "Open now · 9 am – 11 pm", opening to the whole week.
function OpenRow({ open }) {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  const line = openLine(open);
  const week = weekRows(open?.week);
  if (!line) return null;
  const text = (
    <>
      <TTIcon name="clock" size={16} />
      <span className="tt-map-fact-tx tt-num">
        <b className={line.state === "open" ? "is-open" : line.state === "shut" ? "is-shut" : ""}>{line.label}</b>
        {line.hours && ` · ${line.hours}`}
      </span>
    </>
  );
  return (
    <li className="tt-map-fact-open">
      {week.length > 0 ? (
        <button type="button" className="tt-map-fact-btn" aria-expanded={show} onClick={() => setShow((s) => !s)}>
          {text}
          <span className="tt-map-fact-more">
            {show ? "Less" : "Week"}
            <TTIcon name="down" size={14} />
          </span>
        </button>
      ) : (
        <div className="tt-map-fact-row">{text}</div>
      )}
      <AnimatePresence initial={false}>
        {show && (
          <m.ul key="week" className="tt-map-week" initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduce ? { opacity: 1 } : { height: "auto", opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}>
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

function Facts({ spot, details, from }) {
  const p = spot.place;
  const near = distanceText(spot, from);
  const where = [spot.area, spot.city !== spot.name && spot.city, spot.source === "city" && spot.state].filter(Boolean);
  const open = p ? openState(p, nowMinutes()) : null;
  const rich = !!openLine(details?.open);
  return (
    <ul className="tt-map-facts">
      {rich && <OpenRow open={details.open} />}
      {!rich && p && (
        <li>
          <TTIcon name="clock" size={16} />
          <span className="tt-map-fact-tx tt-num">
            <b className={open.open ? "is-open" : "is-shut"}>{open.label}</b> · {hoursLabel(p.opens, p.closes)} · about {duration(p.minutes)}
          </span>
        </li>
      )}
      {!rich && !p && spot.hours && (
        <li>
          <TTIcon name="clock" size={16} />
          <span className="tt-map-fact-tx tt-num">
            {spot.hours}
            <small className="tt-map-fact-src">Hours from OpenStreetMap</small>
          </span>
        </li>
      )}
      {p && (
        <li>
          <TTIcon name="ticket2" size={16} />
          <span className="tt-map-fact-tx tt-num">{p.fee ? `${inr(p.fee)} a person` : "Free to visit"}</span>
        </li>
      )}
      {near && (
        <li>
          <TTIcon name="walk" size={16} />
          <span className="tt-map-fact-tx tt-num">{near}</span>
        </li>
      )}
      {!near && !p && !details?.address && where.length > 0 && (
        <li>
          <TTIcon name="pin" size={16} />
          <span className="tt-map-fact-tx">{where.join(", ")}</span>
        </li>
      )}
    </ul>
  );
}

// A quiet round button with its name under it.
const Tool = forwardRef(function Tool({ icon, label, href, onPress, pressed, className = "", children, ...rest }, ref) {
  const link = href ? { as: "a", href, target: href.startsWith("tel:") ? undefined : "_blank", rel: "noopener noreferrer" } : {};
  return (
    <Pressable ref={ref} className={"tt-map-tool " + className} onClick={onPress} aria-pressed={pressed} {...link} {...rest}>
      <span className="tt-map-tool-ic">{children || <TTIcon name={icon} size={20} />}</span>
      <span className="tt-map-tool-tx">{label}</span>
    </Pressable>
  );
});

function Actions({ spot, details, tripCtx, mapSaved }) {
  const { go, notify } = useApp();
  const saved = useSaved();
  const p = spot.place;
  const isSaved = p ? saved.places.includes(p.id) : mapSaved.has(spot.id);
  const city = spot.source === "city";
  const guideCity = city && spot.catalogue;
  const phone = telHref(details?.phone);
  const web = safeUrl(details?.website);

  const onSave = () => {
    if (p) {
      const now = saved.togglePlace(p.id);
      notify(now ? `Saved ${p.name}` : `Removed ${p.name} from saved`, now ? { label: "See saved", onPress: () => go("saved") } : undefined);
    } else {
      const now = mapSaved.toggle(spot);
      notify(now ? `Saved ${spot.name}. It stays on your map.` : `Removed ${spot.name} from saved`);
    }
  };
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

  let primary;
  if (p) primary = tripCtx?.trip && tripCtx.trip.city === p.city ? <DayAdd place={p} tripCtx={tripCtx} /> : <CityTripAdd place={p} />;
  else if (guideCity) {
    primary = (
      <div className="tt-map-card-pair">
        <Pressable className="tt-map-btn is-coral" onClick={() => planTripTo(spot.name, go)}>
          <TTIcon name="plane" size={18} />
          Plan a trip
        </Pressable>
        <Pressable className="tt-map-btn is-soft" onClick={() => go("guide/" + encodeURIComponent(spot.name))}>
          <TTIcon name="map" size={18} />
          City guide
        </Pressable>
      </div>
    );
  } else {
    primary = (
      <Pressable as="a" className="tt-map-btn is-wide is-dark" href={directionsUrl(spot)} target="_blank" rel="noopener noreferrer">
        <TTIcon name="dir" size={19} />
        Directions
      </Pressable>
    );
  }
  const directionsTool = !!p;
  return (
    <div className="tt-map-card-acts">
      {primary}
      <div className="tt-map-tools">
        {directionsTool && <Tool icon="dir" label="Directions" href={directionsUrl(spot)} aria-label={`Directions to ${spot.name}`} />}
        {phone && <Tool icon="phone" label="Call" href={phone} aria-label={`Call ${spot.name}`} />}
        {web && <Tool icon="globe" label="Website" href={web} aria-label={`${spot.name} website`} />}
        {!guideCity && (
          <Tool label={isSaved ? "Saved" : "Save"} pressed={isSaved} className={"tt-map-heart" + (isSaved ? " is-on" : "")}
            aria-label={isSaved ? `Saved. Remove ${spot.name} from saved` : `Save ${spot.name}`} onPress={onSave}>
            <AnimatePresence mode="popLayout" initial={false}>
              <m.span key={isSaved ? "on" : "off"} className="tt-map-heart-ic" initial={{ scale: 0.5 }} animate={{ scale: 1 }}
                exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }}>
                <TTIcon name={isSaved ? "heartf" : "heart"} size={20} />
              </m.span>
            </AnimatePresence>
          </Tool>
        )}
        <Tool icon="share" label="Share" aria-label={`Share ${spot.name}`} onPress={onShare} />
      </div>
    </div>
  );
}

// Address, phone, website, Google Maps, and our own guide page: each a row you can tap.
function InfoRows({ spot, details }) {
  const { go } = useApp();
  const p = spot.place;
  const phone = telHref(details?.phone);
  const web = safeUrl(details?.website);
  const maps = safeUrl(details?.mapsUrl);
  const host = hostOf(web);
  const rows = [];
  if (p) {
    rows.push(
      <li key="guide">
        <Pressable className="tt-map-info-row is-guide" onClick={() => go("place/" + p.id)}>
          <TTIcon name="spark" size={18} />
          <span className="tt-map-info-tx">
            Our guide to {p.name}
            <small>Best time to go, tips and what's near</small>
          </span>
          <TTIcon name="chev" size={18} />
        </Pressable>
      </li>,
    );
  }
  if (details?.address) {
    rows.push(
      <li key="address">
        <div className="tt-map-info-row">
          <TTIcon name="pin" size={18} />
          <span className="tt-map-info-tx">{details.address}</span>
        </div>
      </li>,
    );
  }
  if (phone) {
    rows.push(
      <li key="phone">
        <a className="tt-map-info-row" href={phone}>
          <TTIcon name="phone" size={18} />
          <span className="tt-map-info-tx tt-num">{details.phone}</span>
        </a>
      </li>,
    );
  }
  if (web && host) {
    rows.push(
      <li key="web">
        <a className="tt-map-info-row" href={web} target="_blank" rel="noopener noreferrer">
          <TTIcon name="globe" size={18} />
          <span className="tt-map-info-tx">{host}</span>
          <TTIcon name="arrowne" size={16} />
        </a>
      </li>,
    );
  }
  if (maps) {
    rows.push(
      <li key="maps">
        <a className="tt-map-info-row" href={maps} target="_blank" rel="noopener noreferrer">
          <TTIcon name="map" size={18} />
          <span className="tt-map-info-tx">Open in Google Maps</span>
          <TTIcon name="arrowne" size={16} />
        </a>
      </li>,
    );
  }
  return rows.length ? <ul className="tt-map-info">{rows}</ul> : null;
}

function Body({ spot, info, from, tripCtx, mapSaved }) {
  const { data } = useApp();
  const p = spot.place;
  const d = info.details;
  const loading = info.status === "loading";
  const photos = cardPhotos(d);
  const own = ownPhoto(spot);
  const strip = photos.length ? photos : own ? [{ url: own.small || own.src, ratio: 16 / 9, position: own.position, caption: own.caption }] : [];
  const blurb = d?.summary || (p ? firstSentence(p.note) : spot.source === "city" && spot.catalogue ? data.cities?.[spot.name]?.[1] : null);
  return (
    <>
      {loading ? <StripSkeleton /> : strip.length > 0 && <PhotoStrip photos={strip} name={spot.name} />}
      {blurb && <p className="tt-map-card-note">{blurb}</p>}
      <Facts spot={spot} details={d} from={from} />
      <Actions spot={spot} details={d} tripCtx={tripCtx} mapSaved={mapSaved} />
      <InfoRows spot={spot} details={d} />
      {!p && spot.source !== "city" && tripCtx?.trip && (
        <p className="tt-map-card-aside">Trip plans use places from our guide for now. Save this one and it stays on your map.</p>
      )}
      {d?.source === "google" && <p className="tt-map-card-src">Places data © Google</p>}
    </>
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
      <Pressable className="tt-map-btn is-wide is-soft" onClick={() => go("trip/" + trip.id)}>
        <TTIcon name="check" size={18} />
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
    <Pressable className="tt-map-btn is-wide is-coral" disabled={busy} onClick={add}>
      <TTIcon name="plus" size={18} />
      {busy ? "Adding…" : `Add to Day ${day + 1}`}
    </Pressable>
  );
}

// Anywhere else: your next trip to that city, on the day it fits best (as the place page does).
function CityTripAdd({ place }) {
  const { go } = useApp();
  const cityTrip = useCityTrip(place.city);
  const plan = cityTrip.planFor(place.id);
  const trip = cityTrip.summary;
  let text, sub = null, onPress, disabled = false, tone = "is-coral";
  if (plan.kind === "none") {
    text = `Plan a trip to ${place.city}`;
    onPress = () => planTripTo(place.city, go);
    tone = "is-dark";
  } else if (plan.kind === "loading") {
    text = `Add to your ${place.city} trip`;
    sub = "Finding the best day…";
    disabled = true;
  } else if (plan.kind === "planned") {
    text = `In your ${place.city} trip`;
    sub = `Day ${plan.day + 1} · ${clock(plan.stop.arrival)}`;
    onPress = () => go("trip/" + trip.id);
    tone = "is-soft";
  } else if (plan.kind === "full") {
    text = `Open your ${place.city} trip`;
    sub = "No free slot on the days left";
    onPress = () => go("trip/" + trip.id);
    tone = "is-soft";
  } else {
    text = cityTrip.busy === place.id ? "Adding…" : `Add to your ${place.city} trip`;
    sub = `Fits best on Day ${plan.day + 1}, ${plan.part}`;
    onPress = () => cityTrip.add(place.id);
    disabled = cityTrip.busy === place.id;
  }
  return (
    <Pressable className={"tt-map-btn is-wide " + tone} disabled={disabled} onClick={onPress}>
      <TTIcon name={plan.kind === "planned" ? "check" : plan.kind === "none" ? "plane" : "plus"} size={18} />
      <span className="tt-map-btn-tx">
        {text}
        {sub && <small>{sub}</small>}
      </span>
    </Pressable>
  );
}
