import React, { useState } from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { useApp } from "../../app/context.js";
import { addDays, clock, dayLabel, daysUntil, duration, todayIso } from "../../app/format.js";
import { placePhoto } from "../../app/photos.js";
import { liveDayIndex, tripPhase } from "./shell-day.js";
import { minutesOf, useNow, useSheet, useTripAction, useWeather } from "./shell-hooks.js";
import { delayPreset, headline, lateBy, nextChip, paceLine, progress, wrapLine } from "./today-words.js";
import { directionsUrl, distanceLabel, rideCta, rideOptions, ridesForLeg } from "./today-rides.js";
import { findGaps } from "./plan-gaps.js";
import { isGoldenHour, sunsetMinutes } from "./plan-badges.js";
import { dayWeather } from "./plan-weather.js";
import { cropFor } from "./plan-days.jsx";
import { legMode, photoStyle } from "./plan-timeline.jsx";
import { GapSlot, useGapSuggestions } from "./plan-gap-slot.jsx";
import { AddSheet } from "./plan-add-sheet.jsx";
import { ChangeDaySheet } from "./today-change.jsx";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
// Trip Today tab: what's next, how to get there, and the rest of the day.
// On the road it follows the calendar; before or after the trip it previews the selected day.
export default function TodayTab({ trip, act, day, setDay }) {
  const { data, go } = useApp();
  const places = data.places;
  const today = todayIso();
  const live = liveDayIndex(trip, today);
  const d = live >= 0 ? live : day;
  const clockNow = useNow();
  const now = live >= 0 ? minutesOf(clockNow) : null;
  const stops = trip.days[d] || [];
  const run = useTripAction({ trip, act, day: d });
  const weather = useWeather(trip.city);
  const [sheet, setSheet, closeSheet] = useSheet();
  const [busy, setBusy] = useState(false);

  const iso = addDays(trip.date, d);
  const prog = progress(stops);
  const next = prog.next >= 0 ? stops[prog.next] : null;
  const nextPlace = next && places[next.id];
  const head = headline(nextPlace, next, { done: stops.length > 0 && !next, empty: !stops.length });
  const late = live >= 0 ? lateBy(next, now) : 0;
  const w = dayWeather(weather, iso, today);
  const city = data.cities?.[trip.city];
  const sunset = city ? sunsetMinutes(city[2], city[3], iso) : undefined;
  const phase = tripPhase(trip, today);
  const kicker = live >= 0
    ? `${dayLabel(iso)} · ${clock(now)}`
    : phase === "before" ? `${dayLabel(iso)} · in ${daysUntil(iso)} ${daysUntil(iso) === 1 ? "day" : "days"}` : `${dayLabel(iso)} · looking back`;

  // Where you are: the last stop you visited, else your base, else the city centre.
  const base = trip.origin_id && places[trip.origin_id]
    ? [places[trip.origin_id].lat, places[trip.origin_id].lon] : city ? [city[2], city[3]] : null;
  const lastVisit = stops.slice(0, Math.max(0, prog.next)).filter((s) => s.status === "Visited").pop();
  const from = lastVisit && places[lastVisit.id] ? [places[lastVisit.id].lat, places[lastVisit.id].lon] : base;
  // The planned leg starts where you are unless a skipped stop sits in between.
  const legFits = next && stops.slice(0, prog.next).pop()?.id === lastVisit?.id;

  const gaps = findGaps(stops, { start: trip.start, end: trip.end, now }).filter((g) => next && g.index > prog.next);
  const slots = useGapSuggestions(trip, d, gaps, places);
  const addAt = async (slot) => {
    setBusy(true);
    await run("add", { place: slot.place.id, at: slot.index }, { name: slot.place.name });
    setBusy(false);
  };
  const preset = late >= 10 ? { reason: "Delay", delay: delayPreset(late) } : w?.rainy ? { reason: "Rain" } : null;
  const later = next ? stops.slice(prog.next + 1).map((s, k) => ({ s, i: prog.next + 1 + k })) : [];
  const done = stops.filter((s) => s.status !== "Planned");

  return (
    <div className="tt-today">
      {live < 0 && trip.days.length > 1 && (
        <div className="tt-today-days" role="group" aria-label="Preview a day">
          {trip.days.map((_, i) => (
            <Chip key={i} selected={i === d} onToggle={() => setDay(i)}>Day {i + 1}</Chip>
          ))}
        </div>
      )}
      <div className="tt-today-hi">
        <small className="tt-num">{kicker}</small>
        <h1>{head.lead}<b>{head.bold}</b></h1>
      </div>
      {stops.length > 0 && (
        <div className="tt-today-prog">
          <div className="tt-today-seg" aria-hidden="true">
            {prog.segments.map((k, i) => <i key={i} className={"is-" + k} />)}
          </div>
          <p className="tt-num">{paceLine(prog, late, live >= 0)}</p>
        </div>
      )}

      {next && nextPlace && (
        <NextCard key={next.id} stop={next} place={nextPlace} from={from} now={now} legFits={legFits}
          onVisit={() => run("visit", { place: next.id }, { name: nextPlace.name })}
          onSkip={() => run("skip", { place: next.id }, { name: nextPlace.name })}
          onDetails={() => go("place/" + nextPlace.id)} />
      )}

      {!next && (
        <div className="tt-today-end">
          {stops.length ? (
            <>
              <p>{wrapLine(stops)} Keep a note or a photo while it's fresh.</p>
              <Button variant="primary" icon="camera" onClick={() => go(`trip/${trip.id}/journal`)}>Open the journal</Button>
            </>
          ) : (
            <>
              <p>Nothing is planned for Day {d + 1} yet. Add a place and the day is timed around it.</p>
              <Button variant="primary" icon="plus" onClick={() => setSheet({ kind: "add" })}>Add a place</Button>
            </>
          )}
        </div>
      )}

      {next && (
        <Pressable className={"tt-today-change" + (preset ? " is-hot" : "")}
          onClick={() => setSheet({ kind: "change", preset })}>
          <TTIcon name={late >= 10 ? "clock" : w?.rainy ? "umb" : "sliders"} size={21} />
          <span>
            <b>{late >= 10 ? `Running ${duration(late)} late?` : w?.rainy ? "Rain likely today" : "Something changed?"}</b>
            <small>{preset ? "See the rest of the day re-timed" : "Running late, rain, a lighter day or lower cost"}</small>
          </span>
          <TTIcon name="chev" size={18} />
        </Pressable>
      )}

      {(later.length > 0 || slots.length > 0) && (
        <section className="tt-today-later" aria-label="Later today">
          <div className="tt-today-sec">
            <h2>Later today</h2>
            <Pressable className="tt-today-link" onClick={() => go(`trip/${trip.id}`)}>See plan</Pressable>
          </div>
          {later.map(({ s, i }, k) => {
            const p = places[s.id];
            if (!p) return null;
            const slot = slots.find((x) => x.index === i);
            return (
              <React.Fragment key={s.id}>
                {slot && <GapSlot slot={slot} onAdd={addAt} busy={busy} />}
                <LaterRow stop={s} place={p} trip={trip} sunset={sunset} k={k} onOpen={() => go("place/" + p.id)} />
              </React.Fragment>
            );
          })}
          {slots.filter((x) => x.index === stops.length).map((slot) => (
            <GapSlot key={"end" + slot.place.id} slot={slot} onAdd={addAt} busy={busy} />
          ))}
          {done.length > 0 && (
            <p className="tt-today-done">
              <i aria-hidden="true"><TTIcon name="check" size={13} /></i>
              {done.length} {done.length === 1 ? "stop" : "stops"} done earlier
            </p>
          )}
        </section>
      )}

      <ChangeDaySheet open={sheet?.kind === "change"} onClose={closeSheet} trip={trip} day={d} act={act}
        run={run} places={places} preset={sheet?.preset} />
      <AddSheet open={sheet?.kind === "add"} onClose={closeSheet} trip={trip} day={d} places={places} run={run} />
    </div>
  );
}

// The next stop: a big photo card with how to get there, then Visited / Skip.
function NextCard({ stop, place, from, now, legFits, onVisit, onSkip, onDetails }) {
  const to = [place.lat, place.lon];
  // The planned leg's own numbers when the server sent them; otherwise estimated from coordinates.
  const opts = legFits && Number.isFinite(stop.leg?.km) ? ridesForLeg(stop.leg) : rideOptions(from, to);
  const [mode, setMode] = useState(() => opts.find((o) => o.best)?.mode || "Walk");
  const photo = placePhoto(place);
  return (
    <m.article className="tt-today-nc" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 28 }}>
      <div className="tt-today-nc-ph"
        style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: photo.fallback ? `center ${cropFor(place.id).split(" ")[1]}` : "center 60%" }}>
        <span className="tt-today-nc-chip"><TTIcon name="clock" size={15} /><span className="tt-num">{nextChip(stop, now)}</span></span>
      </div>
      <div className="tt-today-nc-bd">
        <h2>{place.name}</h2>
        <p className="tt-num">{place.tag} · {duration(place.minutes)} · {place.fee ? `₹${place.fee}` : "free"}</p>
        {opts.length > 0 && (
          <div className="tt-today-ride" role="radiogroup" aria-label="How to get there">
            {opts.map((o) => (
              <Pressable key={o.mode} role="radio" aria-checked={mode === o.mode}
                aria-label={`${o.mode}, ${duration(o.minutes)}, ${o.cost ? "about ₹" + o.cost : "free"}${o.best ? ", best" : ""}`}
                className={"tt-today-ride-opt" + (mode === o.mode ? " is-on" : "")} onClick={() => setMode(o.mode)}>
                {o.best && <span className="tt-today-best">Best</span>}
                <TTIcon name={o.icon} size={21} />
                <b className="tt-num">{duration(o.minutes)}</b>
                <small className="tt-num">{o.cost ? `About ₹${o.cost}` : `Free · ${distanceLabel(o.km)}`}</small>
              </Pressable>
            ))}
          </div>
        )}
        <div className="tt-today-btns">
          <Pressable as="a" className="tt-today-go" href={directionsUrl(from, to, mode)} target="_blank" rel="noreferrer">
            <TTIcon name="nav2" size={19} />{rideCta(mode)}
          </Pressable>
          <Pressable className="tt-today-sec2" onClick={onDetails}>Details</Pressable>
        </div>
        <div className="tt-today-mark">
          <span>Done here?</span>
          <Pressable className="tt-today-mark-btn" onClick={onVisit}><TTIcon name="check" size={17} />Visited</Pressable>
          <Pressable className="tt-today-mark-btn" onClick={onSkip}><TTIcon name="arrow" size={17} />Skip</Pressable>
        </div>
      </div>
    </m.article>
  );
}

function LaterRow({ stop, place, trip, sunset, k, onOpen }) {
  const mode = legMode(stop.leg, trip);
  const golden = isGoldenHour(place, stop, sunset);
  const note = golden ? `Golden hour at ${clock(sunset, { suffix: false })}`
    : `${mode.label} ${duration(stop.leg?.minutes || 0)}${place.gem ? " · hidden gem" : place.indoor ? " · indoor" : ""}`;
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(k), duration: 0.24 }}>
      <Pressable className={"tt-today-row" + (stop.status !== "Planned" ? " is-" + stop.status.toLowerCase() : "")} onClick={onOpen}>
        <span className="tt-today-row-t tt-num">{clock(stop.arrival, { suffix: false })}</span>
        <span className="tt-today-row-ph" style={photoStyle(place)} aria-hidden="true" />
        <span className="tt-today-row-tx">
          <b>{place.name}</b>
          <span className="tt-num">{stop.status === "Skipped" ? "Skipped" : note}</span>
        </span>
      </Pressable>
    </m.div>
  );
}
