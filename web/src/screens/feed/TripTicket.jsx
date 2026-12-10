import React from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { cityPhoto } from "../../app/photos.js";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { springs } from "../../kit/motion.js";
import { Glyph } from "../tribe/Glyph";
import { useDoubleTap } from "./Carousel";
import { barcode, cityCode } from "../trips/ticket.js";
import { ownTrip, tripSnapshot } from "./posts.js";

// A shared trip as a ticket: the city's photo in the window, a punched perforation, the days,
// stops and pace in serif figures, the first stops as a little route, and "Copy this trip".
export function TripTicket({ post, onCopy, copying, preview = false, onDoubleTap, eager }) {
  const { data, go } = useApp();
  const reduce = useReducedMotion();
  const t = tripSnapshot(post, data.places);
  const city = cityPhoto(t.city);
  const src = t.cover?.thumb || city.small || city.src;
  const position = t.cover ? "50% 50%" : city.position || "50% 40%";
  const yours = ownTrip(t, post, data.trips);
  const tap = useDoubleTap(preview ? null : onDoubleTap);
  const shown = t.stops.slice(0, 3);
  const more = Math.max(0, t.stopCount - shown.length);
  const code = `TT·${cityCode(t.city, data.home_cities)}·${String(post.id).replace(/\W/g, "").slice(-4).toUpperCase().padStart(4, "0")}`;

  return (
    <div className="tt-feed-trip">
      <div className="tt-feed-trip-in">
        <div className="tt-feed-trip-ph" onPointerUp={tap.onPointerUp}>
          <img src={src} alt={`${t.city}`} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false}
            style={{ objectPosition: position }} />
          <span className="tt-feed-trip-badge">
            <TTIcon name="ticket2" size={15} />
            {t.days ? `${t.days}-day trip` : "Trip"}
          </span>
          <span className="tt-feed-trip-city">
            <small>{t.title && t.title !== t.city ? t.title : "A trip to"}</small>
            <b>{t.city}</b>
          </span>
          {tap.layer}
        </div>
        <div className="tt-feed-trip-bd">
          <dl className="tt-feed-trip-stats">
            {t.days > 0 && (
              <div>
                <dt>Days</dt>
                <dd>{t.days}</dd>
              </div>
            )}
            <div>
              <dt>Stops</dt>
              <dd>{t.stopCount}</dd>
            </div>
            {t.pace && (
              <div>
                <dt>Pace</dt>
                <dd className="is-word">{t.pace === "Relaxed" ? "Easy" : t.pace}</dd>
              </div>
            )}
          </dl>
          {shown.length > 0 && (
            <ol className="tt-feed-trip-route">
              {shown.map((name, i) => (
                <li key={name + i}>
                  <i className="tt-num">{i + 1}</i>
                  <span>{name}</span>
                </li>
              ))}
              {more > 0 && (
                <li className="is-more">
                  <i />
                  <span>
                    and {more} more {more === 1 ? "stop" : "stops"}
                  </span>
                </li>
              )}
            </ol>
          )}
          {!preview && (
            <div className="tt-feed-trip-act">
              {yours ? (
                <Pressable className="tt-feed-trip-btn is-light" onClick={() => go("trip/" + yours.id)}>
                  <TTIcon name="trips" size={19} />
                  Open your trip
                </Pressable>
              ) : post.mine ? (
                <span className="tt-feed-trip-note">Travellers can copy this plan into a trip of their own.</span>
              ) : (
                <Pressable className="tt-feed-trip-btn" disabled={!onCopy || copying} onClick={() => onCopy?.(post)}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <m.span key={copying ? "busy" : "idle"} className="tt-feed-trip-btn-in"
                      initial={reduce ? { opacity: 0 } : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                      exit={reduce ? { opacity: 0 } : { y: -10, opacity: 0 }} transition={springs.press}>
                      {copying ? (
                        <>
                          <i className="tt-feed-spin" aria-hidden="true" />
                          Copying the plan…
                        </>
                      ) : (
                        <>
                          <Glyph name="copy" size={19} />
                          Copy this trip
                        </>
                      )}
                    </m.span>
                  </AnimatePresence>
                </Pressable>
              )}
              <span className="tt-feed-trip-code" aria-hidden="true">
                <svg viewBox="0 0 88 26" preserveAspectRatio="none">
                  {barcode(post.id).map((b) => (
                    <rect key={b.x} x={b.x} y="0" width={b.w} height="26" rx=".3" />
                  ))}
                </svg>
                <span>{code}</span>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
