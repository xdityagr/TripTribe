import React from "react";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
//   trip:   the /api/trips/<id> payload; act(op, fields) -> Promise<trip> (see app/trip.js)
//   day:    selected day index; setDay(i)
// Trip Money tab.
export default function MoneyTab(props) {
  return (
    <section className="tt-stub">
      <h1 className="tt-serif">MoneyTab</h1>
      <p className="tt-mute">Being rebuilt.</p>
    </section>
  );
}
