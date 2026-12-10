// People tab logic: seats (members, "you", claims, roles, UPI), interests and stop votes. Pure.
import { organiserOf } from "./money-ledger.js";

export const INTERESTS = [
  { name: "Heritage", icon: "fort" },
  { name: "History", icon: "scroll" },
  { name: "Food", icon: "bowl" },
  { name: "Craft", icon: "pot" },
  { name: "Shopping", icon: "bag" },
  { name: "Nature", icon: "leaf" },
];
export const interestIcon = (name) => INTERESTS.find((i) => i.name === name)?.icon || "spark";

// Does the server know about seats yet? (`me` arrives with the claim feature.)
export const seatsSupported = (trip) => !!trip && Object.prototype.hasOwnProperty.call(trip, "me");

export function seats(trip) {
  const members = trip?.members || [];
  const claims = trip?.claims || {};
  const upi = trip?.upi || {};
  const prefs = trip?.preferences || {};
  const organiser = organiserOf(trip);
  return members.map((name, i) => ({
    name,
    seat: i + 1,
    you: !!trip?.me && name === trip.me,
    organiser: name === organiser,
    claimed: !!claims[name] || (!!trip?.me && name === trip.me),
    upi: upi[name] || null,
    interest: (prefs[name] || [])[0] || null,
  }));
}
// Prompt "Which traveller are you?" when this browser has no seat and one is free.
export function needsClaim(trip) {
  if (!seatsSupported(trip) || trip.me) return false;
  return seats(trip).some((s) => !s.claimed);
}

// "Seat 2 · on board", "Seat 3 · open seat": the small line under a traveller's name.
export const seatLine = (s) => `Seat ${s.seat} · ${s.claimed ? "on board" : "open seat"}`;

// One row per stop of the day, with its votes. `mine` is the set of place ids this browser voted for.
export function voteRows(trip, places, day, mine = new Set()) {
  const stops = (trip?.days || [])[day] || [];
  return stops.map((s) => {
    const p = places?.[s.id] || {};
    return {
      id: s.id,
      name: p.name || s.id,
      tag: p.tag || "",
      arrival: s.arrival,
      status: s.status,
      votes: (trip?.votes?.[s.id] || []).length,
      mine: mine.has(s.id),
    };
  });
}
// The vote action toggles; the new count says which way it went.
export function votedAfter(before, after, wasMine) {
  if (after > before) return true;
  if (after < before) return false;
  return wasMine;
}
// Most-wanted stop across the trip, for the section's headline.
export function topVoted(trip, places) {
  let best = null;
  for (const [id, voters] of Object.entries(trip?.votes || {})) {
    const n = (voters || []).length;
    if (n && (!best || n > best.votes)) best = { id, name: places?.[id]?.name || id, votes: n };
  }
  return best;
}

// Invite and story links, from the shell's origin.
export const inviteLink = (origin, token) => (token ? `${origin}/#join/${token}` : null);
export const storyLink = (origin, key) => (key ? `${origin}/#story/${key}` : null);
