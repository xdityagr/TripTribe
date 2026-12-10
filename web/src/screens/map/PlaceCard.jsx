import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, m, useDragControls, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { clock, duration, inr } from "../../app/format.js";
import { failure } from "../../app/signin.js";
import { useSaved } from "../../app/saved.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { shouldDismissSheet, springs } from "../../kit/motion.js";
import { firstSentence, hoursLabel, nowMinutes, openState } from "../place/hours.js";
import { placeInTrip } from "../place/fit.js";
import { distanceLabel, haversineKm, walkMinutes } from "../place/near.js";
import { photoSpot } from "../place/spot.js";
import { planTripTo, useCityTrip } from "../place/useCityTrip.js";
import { directionsUrl, shareFor } from "./links.js";
import { spotPhoto } from "./Pins";

// How far, and on foot when that's reasonable.
function distanceText(spot, from) {
  if (!from) return null;
  const km = haversineKm(from, spot);
  if (km < 0.05) return "You're here";
  return km <= 3 ? `${distanceLabel(km)} away · about ${duration(walkMinutes(km))} on foot` : `${distanceLabel(km)} from you`;
}

// The card for whatever is picked on the map: a floating sheet above the navbar. Drag it
// down, press Escape or tap the map to close it; the map stays usable behind it.
// onHeight(px) reports how tall it stands (controls included), so the map can aim above it.
export function PlaceCard({ spot, from, tripCtx, mapSaved, above, onClose, searchOpen, onHeight }) {
  const reduce = useReducedMotion();
  const drag = useDragControls();
  const panel = useRef(null);
  const whole = useRef(null);
  const title = useId();
  const report = useRef(onHeight);
  report.current = onHeight;

  useLayoutEffect(() => {
    const el = whole.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => report.current?.(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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

  return (
    <m.section ref={whole} className="tt-map-float tt-map-pc" role="dialog" aria-modal="false" aria-labelledby={title}
      initial={reduce ? { opacity: 0 } : { y: "115%" }} animate={reduce ? { opacity: 1 } : { y: 0 }}
      exit={reduce ? { opacity: 0 } : { y: "115%" }} transition={springs.sheet}
      drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.04, bottom: 1 }}
      onDragEnd={(e, info) => shouldDismissSheet(info.offset.y, info.velocity.y, 280) && onClose()}>
      <div className="tt-map-above">{above}</div>
      <div ref={panel} className="tt-map-pc-panel" tabIndex={-1}>
        <AnimatePresence mode="popLayout" initial={false}>
          <m.div key={spot.id} className="tt-map-pc-in" initial={reduce ? false : { opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.2 }}>
            <Head spot={spot} drag={drag} onClose={onClose} />
            <div className="tt-map-pc-body">
              <Body spot={spot} from={from} titleId={title} />
              <Actions spot={spot} tripCtx={tripCtx} mapSaved={mapSaved} />
            </div>
          </m.div>
        </AnimatePresence>
      </div>
    </m.section>
  );
}

function Head({ spot, drag, onClose }) {
  const ph = spotPhoto(spot);
  return (
    <div className={"tt-map-pc-head" + (ph ? " is-photo" : "")} style={{ "--pin": spot.color }}
      onPointerDown={(e) => !e.target.closest("button") && drag.start(e)}>
      {ph ? (
        <span className="tt-map-pc-photo" style={{ backgroundImage: `url(${ph.small || ph.src})`,
          backgroundPosition: spot.place ? photoSpot(spot.place.id) : ph.position }} />
      ) : (
        <span className="tt-map-pc-band">
          <span className="tt-map-pc-badge">
            <TTIcon name={spot.icon} size={26} />
          </span>
        </span>
      )}
      <span className="tt-map-pc-handle" aria-hidden="true" />
      {spot.gem && (
        <span className="tt-map-pc-gem">
          <TTIcon name="spark" size={14} />
          Hidden gem
        </span>
      )}
      <Pressable className="tt-map-pc-x" aria-label="Close" onClick={onClose}>
        <TTIcon name="x" size={18} />
      </Pressable>
    </div>
  );
}

function Body({ spot, from, titleId }) {
  const { data } = useApp();
  const p = spot.place;
  const where = [spot.area, spot.city !== spot.name && spot.city, spot.source === "city" && spot.state].filter(Boolean);
  const kicker = p ? `${p.tag} · ${p.city}` : [spot.label, where[0]].filter(Boolean).join(" · ");
  const near = distanceText(spot, from);
  const open = p ? openState(p, nowMinutes()) : null;
  const blurb = p ? firstSentence(p.note) : spot.source === "city" && spot.catalogue ? data.cities?.[spot.name]?.[1] : null;
  return (
    <>
      <p className="tt-map-kicker">{kicker}</p>
      <h2 id={titleId} className={"tt-map-pc-name tt-serif" + (spot.name.length > 24 ? " is-long" : "")}>{spot.name}</h2>
      {blurb && <p className="tt-map-pc-note">{blurb}</p>}
      <ul className="tt-map-pc-facts">
        {near && (
          <li>
            <TTIcon name="walk" size={16} />
            <span className="tt-num">{near}</span>
          </li>
        )}
        {!near && where.length > 0 && !p && (
          <li>
            <TTIcon name="pin" size={16} />
            <span>{where.join(", ")}</span>
          </li>
        )}
        {p && (
          <li>
            <TTIcon name="clock" size={16} />
            <span className="tt-num">
              <b className={open.open ? "is-open" : "is-shut"}>{open.label}</b> · {hoursLabel(p.opens, p.closes)} · about {duration(p.minutes)}
            </span>
          </li>
        )}
        {p && (
          <li>
            <TTIcon name="ticket2" size={16} />
            <span className="tt-num">{p.fee ? `${inr(p.fee)} a person` : "Free to visit"}</span>
          </li>
        )}
        {!p && spot.hours && (
          <li>
            <TTIcon name="clock" size={16} />
            <span className="tt-num">
              {spot.hours}
              <small className="tt-map-pc-src">Hours from OpenStreetMap</small>
            </span>
          </li>
        )}
      </ul>
    </>
  );
}

function Actions({ spot, tripCtx, mapSaved }) {
  const { go, notify } = useApp();
  const saved = useSaved();
  const p = spot.place;
  const isSaved = p ? saved.places.includes(p.id) : mapSaved.has(spot.id);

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

  const city = spot.source === "city";
  return (
    <div className="tt-map-pc-acts">
      {p && (tripCtx?.trip && tripCtx.trip.city === p.city ? <DayAdd place={p} tripCtx={tripCtx} /> : <CityTripAdd place={p} />)}
      {city && spot.catalogue && (
        <div className="tt-map-pc-row">
          <Pressable className="tt-map-btn is-coral" onClick={() => planTripTo(spot.name, go)}>
            <TTIcon name="plane" size={18} />
            Plan a trip
          </Pressable>
          <Pressable className="tt-map-btn is-soft" onClick={() => go("guide/" + encodeURIComponent(spot.name))}>
            <TTIcon name="map" size={18} />
            City guide
          </Pressable>
        </div>
      )}
      <div className="tt-map-pc-row">
        {!(city && spot.catalogue) && (
          <Pressable as="a" className={"tt-map-btn " + (p ? "is-soft" : "is-dark")} href={directionsUrl(spot)} target="_blank"
            rel="noopener noreferrer">
            <TTIcon name="dir" size={18} />
            Directions
          </Pressable>
        )}
        <Pressable className="tt-map-btn is-round" aria-label={`Share ${spot.name}`} onClick={onShare}>
          <TTIcon name="share" size={19} />
        </Pressable>
        {!(city && spot.catalogue) && (
          <Pressable className={"tt-map-btn is-round tt-map-heart" + (isSaved ? " is-on" : "")} aria-pressed={isSaved}
            aria-label={isSaved ? `Saved. Remove ${spot.name} from saved` : `Save ${spot.name}`} onClick={onSave}>
            <AnimatePresence mode="popLayout" initial={false}>
              <m.span key={isSaved ? "on" : "off"} className="tt-map-heart-ic" initial={{ scale: 0.5 }} animate={{ scale: 1 }}
                exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 18 }}>
                <TTIcon name={isSaved ? "heartf" : "heart"} size={20} />
              </m.span>
            </AnimatePresence>
          </Pressable>
        )}
        {p && (
          <Pressable className="tt-map-btn is-round" aria-label={`Open the ${p.name} page`} onClick={() => go("place/" + p.id)}>
            <TTIcon name="chev" size={19} />
          </Pressable>
        )}
      </div>
      {!p && !city && tripCtx?.trip && (
        <p className="tt-map-pc-aside">Trip plans use places from our guide for now. Save this one and it stays on your map.</p>
      )}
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
    tone = "is-soft";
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
