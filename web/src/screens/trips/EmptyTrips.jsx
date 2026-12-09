import React from "react";
import { m } from "motion/react";
import { Button } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";
import { monthName, todayIso } from "../../app/format.js";
import { cityCode } from "./ticket.js";
import { RouteArc, Barcode } from "./BoardingPass";
import { planIn, goodNow } from "./prefill.js";

// An unprinted boarding pass: your home airport, then a destination still to choose.
export function BlankPass({ data, city, chip, line, tall = false }) {
  const home = data.home;
  return (
    <div className="tt-trips-pass-wrap">
      <div className={"tt-trips-pass is-blank" + (tall ? " is-tall" : "")}>
        <span className="tt-trips-pass-win">
          <img src={cityPhoto(city).src} alt="" />
          <span className="tt-trips-pass-chip">
            <i />
            {chip}
          </span>
          {line && <span className="tt-trips-pass-line">{line}</span>}
        </span>
        <span className="tt-trips-pass-route">
          <span className="tt-trips-pass-end">
            <b>{cityCode(home, data.home_cities)}</b>
            <small>{home || "Home"}</small>
          </span>
          <RouteArc />
          <span className="tt-trips-pass-end is-to is-tbd">
            <b>???</b>
            <small>Anywhere</small>
          </span>
        </span>
        <span className="tt-trips-pass-perf" />
        <span className="tt-trips-pass-stub">
          {["DATES", "PLAN", "GOING"].map((k) => (
            <span key={k}>
              <small>{k}</small>
              <i className="tt-trips-sk" />
            </span>
          ))}
        </span>
        <span className="tt-trips-pass-code">
          <Barcode seed="first-trip" faded />
          <span>TT····</span>
        </span>
      </div>
    </div>
  );
}

// No trips at all: a warm, photo-led invitation to plan the first one.
export function EmptyTrips({ data, go }) {
  const month = +todayIso().slice(5, 7);
  const good = goodNow(data, month).slice(0, 6);
  const lead = good[0] || "Udaipur";
  // The pass already shows the first city, so the rail starts with the next one.
  const ideas = [...good.slice(1), ...good.slice(0, 1)];
  const inSeason = Array.isArray(data.city_info?.[lead]?.best_months);
  const monthLong = monthName(todayIso(), true);
  return (
    <div className="tt-trips-empty">
      <p className="tt-trips-empty-lead">
        Every trip you plan lands here as a boarding pass. <b>Let's print your first.</b>
      </p>
      <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.32, 0.72, 0, 1] }}>
        <BlankPass data={data} city={lead} chip="Your first trip" tall
          line={inSeason ? `${lead} is lovely in ${monthLong}` : `${lead}, maybe?`} />
      </m.div>
      <Button variant="cta" icon="plus" className="tt-trips-empty-cta" onClick={() => go("plan")}>
        Plan your first trip
      </Button>
      {ideas.length > 1 && (
        <section className="tt-trips-block" aria-labelledby="tt-trips-ideas-h">
          <div className="tt-trips-sec is-stacked">
            <h2 id="tt-trips-ideas-h">{inSeason ? `Good in ${monthLong}` : "Start with a city"}</h2>
            <p>Pick one and we'll start the plan there</p>
          </div>
          <ul className="tt-trips-ideas" role="list">
            {ideas.map((c, i) => (
              <m.li key={c} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + stagger(i), duration: 0.35, ease: [0.32, 0.72, 0, 1] }}>
                <Pressable className="tt-trips-idea" onClick={() => planIn(go, c)} aria-label={`Plan a trip to ${c}`}>
                  <img src={cityPhoto(c).src} alt="" loading="lazy" />
                  <b>{c}</b>
                  {data.cities?.[c]?.[0] && <small>{data.cities[c][0]}</small>}
                </Pressable>
              </m.li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
