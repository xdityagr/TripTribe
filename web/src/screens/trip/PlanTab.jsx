import React, { useState } from "react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { useApp } from "../../app/context.js";
import { addDays, todayIso } from "../../app/format.js";
import { budgetLine, dailyBudget, dayCost, toBook } from "./plan-budget.js";
import { sunsetMinutes } from "./plan-badges.js";
import { findGaps } from "./plan-gaps.js";
import { dayStats, dayWeather, needsRainHint } from "./plan-weather.js";
import { BudgetRing, DayRail } from "./plan-days.jsx";
import { BookSheet, ToBookTicket } from "./plan-book.jsx";
import { Timeline } from "./plan-timeline.jsx";
import { useGapSuggestions } from "./plan-gap-slot.jsx";
import { StopSheet } from "./plan-stop-sheet.jsx";
import { AddSheet } from "./plan-add-sheet.jsx";
import { BaseRow, BaseSheet } from "./plan-base.jsx";
import { ChangeDaySheet } from "./today-change.jsx";
import { useSheet, useTripAction, useWeather } from "./shell-hooks.js";
import { liveDayIndex } from "./shell-day.js";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
// Trip Plan tab: photo day cards, what the day costs, what to book, the weather, and the timeline.
export default function PlanTab({ trip, act, day, setDay }) {
  const { data } = useApp();
  const places = data.places;
  const stops = trip.days[day] || [];
  const run = useTripAction({ trip, act, day });
  const weather = useWeather(trip.city);
  const [sheet, setSheet, close] = useSheet(); // { kind: "stop" | "add" | "book" | "base" | "change", index, preset }
  const [busy, setBusy] = useState(false);

  const iso = addDays(trip.date, day);
  const people = trip.members.length;
  const cost = dayCost(stops, places, people);
  const line = budgetLine(cost.each, dailyBudget(trip));
  const book = toBook(trip, places, day);
  const w = dayWeather(weather, iso, todayIso());
  const stats = dayStats(stops);
  const city = data.cities?.[trip.city];
  const sunset = city ? sunsetMinutes(city[2], city[3], iso) : undefined;
  const slots = useGapSuggestions(trip, day, findGaps(stops, { start: trip.start, end: trip.end }), places);

  const addAt = async (slot) => {
    setBusy(true);
    await run("add", { place: slot.place.id, at: slot.index }, { name: slot.place.name });
    setBusy(false);
  };

  return (
    <div className="tt-trip-plan">
      <DayRail trip={trip} places={places} day={day} setDay={setDay} />
      <div className="tt-trip-g">
        {stops.length > 0 && (
          <div className="tt-trip-bud">
            <BudgetRing value={line.ring} over={line.over} />
            <span>
              <b className="tt-num">₹{cost.each.toLocaleString("en-IN")} each {day === liveDayIndex(trip, todayIso()) ? "today" : `on Day ${day + 1}`}</b>
              <small className="tt-num">{line.text}</small>
            </span>
          </div>
        )}
        {!stops.length && (
          <div className="tt-trip-free">
            <TTIcon name={w?.icon || "sun"} size={22} />
            <span>
              <b>Day {day + 1} is free</b>
              <small className="tt-num">
                {[w?.label, dailyBudget(trip) > 0 && `₹${dailyBudget(trip).toLocaleString("en-IN")} each to spend`].filter(Boolean).join(" · ") ||
                  "Add places below, or keep it open"}
              </small>
            </span>
          </div>
        )}
        <ToBookTicket book={book} onBook={() => setSheet({ kind: "book" })} />
        {stops.length > 0 && (
          <div className="tt-trip-wx">
            {w && <><TTIcon name={w.icon} size={17} /><span className="tt-num">{w.label}</span><i /></>}
            <span>{stats.count}</span><i />
            <span className="tt-num">{stats.km}</span>
          </div>
        )}
        {needsRainHint(w, stops, places) && (
          <Pressable className="tt-trip-rain" onClick={() => setSheet({ kind: "change", preset: { reason: "Rain" } })}>
            <TTIcon name="umb" size={19} />
            <span><b>Rain likely on Day {day + 1}</b><small>See the day with indoor stops instead</small></span>
            <TTIcon name="chev" size={17} />
          </Pressable>
        )}
      </div>

      <Timeline
        trip={trip}
        places={places}
        stops={stops}
        day={day}
        slots={slots}
        sunset={sunset}
        busy={busy}
        base={<BaseRow trip={trip} places={places} onOpen={() => setSheet({ kind: "base" })} />}
        onActions={(index) => setSheet({ kind: "stop", index })}
        onAddGap={addAt}
        onAddPlace={() => setSheet({ kind: "add" })}
      />

      <StopSheet open={sheet?.kind === "stop"} onClose={close} trip={trip} day={day} index={sheet?.index ?? 0}
        places={places} run={run} />
      <AddSheet open={sheet?.kind === "add"} onClose={close} trip={trip} day={day} places={places} run={run} />
      <BookSheet open={sheet?.kind === "book"} onClose={close} trip={trip} day={day} book={book} run={run} />
      <BaseSheet open={sheet?.kind === "base"} onClose={close} trip={trip} places={places} run={run} />
      <ChangeDaySheet open={sheet?.kind === "change"} onClose={close} trip={trip} day={day} act={act} run={run}
        places={places} preset={sheet?.preset} />
    </div>
  );
}

