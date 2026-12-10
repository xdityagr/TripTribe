import React, { useCallback, useEffect, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { useTrip } from "../../app/trip.js";
import { cityPhoto } from "../../app/photos.js";
import { todayIso } from "../../app/format.js";
import PlanTab from "./PlanTab";
import TodayTab from "./TodayTab";
import MoneyTab from "./MoneyTab";
import PeopleTab from "./PeopleTab";
import JournalTab from "./JournalTab";
import { clampDay, initialDay, liveDayIndex, readDay, writeDay } from "./shell-day.js";
import {
  CompactHeader, DayPill, FullHeader, LightHeader, MoreSheet, TripError, TripMelt, TripSkeleton,
} from "./shell-parts.jsx";

const VIEWS = { plan: PlanTab, today: TodayTab, money: MoneyTab, people: PeopleTab, journal: JournalTab };
// Which header each tab wears. Money's hero sits on the photo, so it gets the tall compact melt.
const HEADS = { plan: "full", people: "full", journal: "full", money: "compact", today: "light" };

// Trip shell: melt header, glass segmented Plan / Today / Money / People / Journal; renders the tab.
// Tab props: { trip, act, refresh, setTrip, day, setDay }. The day is kept per trip for the session.
// Keyed by id, so going from one trip to another starts clean (no frame of the old trip or its day).
export default function TripScreen(props) {
  return <TripView key={props.id} {...props} />;
}

function TripView({ id, tab = "plan" }) {
  const { data, go, notify } = useApp();
  const { trip, setTrip, error, act, refresh } = useTrip(id);
  const [day, setDayState] = useState(() => readDay(id));
  const [more, setMore] = useState(false);
  const reduce = useReducedMotion();
  const view = VIEWS[tab] ? tab : "plan";

  // Once the trip is here, settle the day: a stored choice, else today on the road, else Day 1.
  useEffect(() => {
    if (trip) setDayState((d) => initialDay(trip, d, todayIso()));
  }, [trip?.id, trip?.days?.length]);
  const setDay = useCallback((i) => {
    setDayState(i);
    writeDay(id, i);
  }, [id]);

  // A new tab starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  if (!trip) {
    if (error) return <TripError message={error} />;
    const known = data?.trips?.find((t) => t.id === id);
    return <TripSkeleton city={known?.city} tab={view} />;
  }

  const d = clampDay(trip, day ?? 0);
  const onTab = (v) => go(v === "plan" ? `trip/${id}` : `trip/${id}/${v}`);
  const Tab = VIEWS[view];
  const head = HEADS[view];
  const body = (
    <m.div key={view} className="tt-trip-body" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }}
      transition={{ duration: 0.2 }}>
      <Tab trip={trip} act={act} refresh={refresh} setTrip={setTrip} day={d} setDay={setDay} />
    </m.div>
  );
  const share = trip.owner && trip.invite ? () => shareInvite(trip, notify, () => go(`trip/${id}/people`)) : null;
  const live = liveDayIndex(trip, todayIso());
  const { src: photo, position: photoAt } = cityPhoto(trip.city);

  return (
    <div className={`tt-trip is-${head}`}>
      {head === "light" ? (
        <>
          <LightHeader trip={trip} tab={view} onTab={onTab}
            pill={<DayPill index={live >= 0 ? live : d} total={trip.days.length} live={live >= 0} />} />
          {body}
        </>
      ) : (
        <TripMelt src={photo} position={photoAt} variant={head}>
          {head === "compact" ? (
            <CompactHeader trip={trip} tab={view} onTab={onTab} onMore={() => setMore(true)} />
          ) : (
            <FullHeader trip={trip} tab={view} onTab={onTab} onMore={() => setMore(true)} onShare={share} />
          )}
          {body}
        </TripMelt>
      )}
      <MoreSheet open={more} onClose={() => setMore(false)} trip={trip} go={go} />
    </div>
  );
}

// The share button sends the invite link with the system share sheet, or copies it.
function shareInvite(trip, notify, fallback) {
  const url = `${location.origin}/#join/${trip.invite}`;
  const text = `Plan our ${trip.city} trip together on TripTribe`;
  if (navigator.share) {
    navigator.share({ title: `${trip.city} trip`, text, url }).catch(() => {});
    return;
  }
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(() => notify("Invite link copied. Anyone with it can edit the plan."), fallback);
    return;
  }
  fallback();
}
