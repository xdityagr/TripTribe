import React, { useState } from "react";
import { m } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { cityPhoto } from "../../app/photos.js";
import { firstName, rangeLabel, todayIso } from "../../app/format.js";
import { openTrips } from "./trips.js";
import { Sheet } from "../../kit/Sheet";
import { Button } from "../../kit/Button";
import { stagger } from "../../kit/motion.js";
import { Pill } from "./PersonRow";
import { errorText } from "./hooks.js";
import { inviteRows } from "../trip/people-invites.js";

// "Add to a trip": your open trips as small tickets; one tap sends the invite.
export function AddToTripSheet({ open, onClose, person }) {
  const { data, go } = useApp();
  const trips = openTrips(data.trips || [], todayIso());
  const first = firstName(person?.name || person?.username || "");
  return (
    <Sheet open={open} onClose={onClose} title={`Add ${first} to a trip`}>
      {open && person && (trips.length ? (
        <>
          <p className="tt-account-sheet-lead">They get an invite in their activity. Once they say yes, the trip shows up for them and they can claim a seat.</p>
          <ul className="tt-account-trips">
            {trips.map((t, i) => <TripInvite key={t.id} trip={t} person={person} i={i} />)}
          </ul>
        </>
      ) : (
        <div className="tt-account-empty is-sheet">
          <b>No trips coming up</b>
          <p>Plan one, then add {first} from here or from the trip's People tab.</p>
          <Button variant="primary" icon="plus" onClick={() => { onClose(); go("plan"); }}>Plan a trip</Button>
        </div>
      ))}
    </Sheet>
  );
}

function TripInvite({ trip, person, i }) {
  const { notify } = useApp();
  // Start from what the trip already knows: invited and waiting, or on it already.
  const known = inviteRows(trip).find((r) => r.username === person.username)?.status;
  const [state, setState] = useState(known === "accepted" ? "on" : known === "pending" ? "sent" : "idle");
  const photo = cityPhoto(trip.city);
  const first = firstName(person.name || person.username);
  const send = async () => {
    setState("busy");
    try {
      await api(`trips/${trip.id}/add`, { username: person.username });
      setState("sent");
      notify(`${first} is invited to ${trip.city}`);
    } catch (e) {
      setState(e.status === 409 ? "on" : "idle");
      notify(errorText(e));
    }
  };
  return (
    <m.li className="tt-account-trip" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: stagger(i), duration: 0.28 }}>
      <span className="tt-account-trip-ph" style={{ backgroundImage: `url(${photo.small || photo.src})`, backgroundPosition: photo.position }} />
      <span className="tt-account-trip-tx">
        <b>{trip.title || trip.city}</b>
        <small className="tt-num">
          {trip.city}
          {trip.date ? ` · ${rangeLabel(trip.date, trip.duration || 1)}` : ""}
        </small>
      </span>
      {state === "on" ? (
        <span className="tt-account-pill is-done is-static">On the trip</span>
      ) : state === "sent" ? (
        <span className="tt-account-pill is-quiet is-static">Invited</span>
      ) : (
        <Pill icon="plus" busy={state === "busy"} onClick={send} aria-label={`Invite ${first} to ${trip.title || trip.city}`}>
          Invite
        </Pill>
      )}
    </m.li>
  );
}
