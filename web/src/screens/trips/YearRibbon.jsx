import React from "react";
import { m } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { cityPhoto } from "../../app/photos.js";
import { compactInr } from "./year.js";

// The year, month by month (home.html .yr2, x1.3): a photo on each month you travelled,
// a dashed plane on months with a trip planned, today's month in a pill, totals underneath.
export function YearRibbon({ ribbon }) {
  const { year, months, totals } = ribbon;
  const stats = [
    { value: totals.trips, label: totals.trips === 1 ? "trip" : "trips" },
    { value: totals.days, label: totals.days === 1 ? "day" : "days" },
    totals.places != null && { value: totals.places, label: "places" },
    totals.spent != null && { value: compactInr(totals.spent), label: "spent" },
  ].filter(Boolean);
  const summary = months
    .filter((mo) => mo.state)
    .map((mo) => `${mo.name}: ${mo.trips.map((t) => t.city).join(" and ")}${mo.state === "planned" ? " (planned)" : ""}`)
    .join("; ");
  return (
    <section className="tt-trips-year" aria-labelledby="tt-trips-year-h">
      <h2 id="tt-trips-year-h" className="tt-trips-year-h">
        <span className="tt-num">{year}</span>, month by month
      </h2>
      <div className="tt-trips-months" role="img" aria-label={summary || `No trips in ${year} yet`}>
        {months.map((mo, i) => (
          <span key={mo.index} className={"tt-trips-month" + (mo.state ? " is-" + mo.state : "") + (mo.now ? " is-now" : "")}>
            <span className="tt-trips-month-slot">
              {mo.state === "taken" && (
                <m.i className="tt-trips-month-bub" style={{ backgroundImage: `url(${cityPhoto(mo.trips[0].city).src})` }}
                  initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 26, delay: 0.1 + i * 0.025 }}>
                  {mo.trips.length > 1 && <em className="tt-num">{mo.trips.length}</em>}
                </m.i>
              )}
              {mo.state === "planned" && (
                <i className="tt-trips-month-bub is-next">
                  <TTIcon name="plane" size={15} />
                </i>
              )}
            </span>
            <span className="tt-trips-month-stem" />
            <span className="tt-trips-month-dot" />
            <small>{mo.letter}</small>
          </span>
        ))}
      </div>
      <div className={"tt-trips-totals" + (stats.length < 4 ? " is-few" : "")}>
        {stats.map((s) => (
          <span key={s.label}>
            <b className="tt-num">{s.value}</b>
            <span>{s.label}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
