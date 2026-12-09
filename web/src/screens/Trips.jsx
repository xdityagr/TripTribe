import React, { useMemo, useState } from "react";
import { m } from "motion/react";
import { useApp } from "../app/context.js";
import { todayIso, monthName } from "../app/format.js";
import { IconButton, Button } from "../kit/Button";
import { stagger } from "../kit/motion.js";
import { splitTrips } from "./trips/list.js";
import { yearRibbon } from "./trips/year.js";
import { BoardingPass } from "./trips/BoardingPass";
import { TripRow } from "./trips/TripRow";
import { Memories } from "./trips/Memories";
import { YearRibbon } from "./trips/YearRibbon";
import { EmptyTrips, BlankPass } from "./trips/EmptyTrips";
import { FindTrip } from "./trips/FindTrip";
import { goodNow } from "./trips/prefill.js";

const rise = (i) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: stagger(i), duration: 0.4, ease: [0.32, 0.72, 0, 1] },
});

// Trips (home.png, right): the next trip as a boarding pass, further trips as slim rows,
// memories as story bubbles, and the year month by month.
export default function Trips() {
  const { data, go } = useApp();
  const [finding, setFinding] = useState(false);
  const today = todayIso();
  const trips = data.trips || [];
  const { upcoming, past } = useMemo(() => splitTrips(trips, today), [trips, today]);
  const ribbon = useMemo(() => yearRibbon(trips, today), [trips, today]);
  const [next, ...further] = upcoming;
  const live = next && next.date <= today;

  return (
    <section className="tt-trips">
      <header className="tt-trips-head">
        <h1 className="tt-trips-title">
          Your <b>trips</b>
        </h1>
        {trips.length > 0 && (
          <IconButton icon="search2" label="Find a trip" variant="soft" size={22} className="tt-trips-find"
            onClick={() => setFinding(true)} />
        )}
      </header>

      {!trips.length ? (
        <EmptyTrips data={data} go={go} />
      ) : (
        <>
          <m.section className="tt-trips-next" aria-labelledby="tt-trips-next-h" {...rise(0)}>
            <div className="tt-trips-sec">
              <h2 id="tt-trips-next-h">{live ? "On the road" : "Next up"}</h2>
              {live
                ? further.length > 0 && <span className="tt-num">{further.length} more planned</span>
                : upcoming.length > 0 && <span className="tt-num">{upcoming.length} planned</span>}
            </div>
            {next ? (
              <BoardingPass trip={next} data={data} today={today} onOpen={() => go(`trip/${next.id}`)} />
            ) : (
              <NothingPlanned data={data} go={go} today={today} />
            )}
            {further.map((t, i) => (
              <m.div key={t.id} {...rise(i + 1)}>
                <TripRow trip={t} today={today} onOpen={() => go(`trip/${t.id}`)} />
              </m.div>
            ))}
          </m.section>

          {past.length > 0 && <Memories trips={past} go={go} />}
          {ribbon && <YearRibbon ribbon={ribbon} />}
        </>
      )}

      <FindTrip open={finding} onClose={() => setFinding(false)} trips={[...upcoming, ...past]} data={data} today={today} go={go} />
    </section>
  );
}

// Only memories so far: an unprinted ticket and one clear next step.
function NothingPlanned({ data, go, today }) {
  const city = goodNow(data, +today.slice(5, 7))[0] || "Udaipur";
  return (
    <div className="tt-trips-none">
      <BlankPass data={data} city={city} chip="Nothing planned yet" line={`Where to in ${monthName(today, true)}?`} />
      <Button variant="cta" icon="plus" className="tt-trips-empty-cta" onClick={() => go("plan")}>
        Plan your next trip
      </Button>
    </div>
  );
}
