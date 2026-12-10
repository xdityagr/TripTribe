import React, { useRef, useState } from "react";
import { m } from "motion/react";
import { useApp } from "../../app/context.js";
import { addDays, clock, dayLabel, firstName } from "../../app/format.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { Monogram } from "../../app/common";
import { Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import {
  interestIcon, inviteLink, needsClaim, seats, seatLine, seatsSupported, topVoted, voteRows, votedAfter,
} from "./people-seats.js";
import { shareOrCopy, copyText } from "./money-share.js";
import { SectionHead, useNotch, useRun } from "./money-ui";
import { InterestSheet, MemberSheet } from "./people-sheets";
import { AddPeople } from "./people-add";

// Tab props (all trip tabs): { trip, act, refresh, setTrip, day, setDay }
// Trip People tab: claim your seat, the travellers, add people by @username, invite links,
// interests and votes on stops.
export default function PeopleTab({ trip, act, refresh, day = 0, setDay }) {
  const [editing, setEditing] = useState(null);
  const [picking, setPicking] = useState(null);
  if (!trip) return null;
  const list = seats(trip);
  const claim = needsClaim(trip);
  const byName = (n) => list.find((s) => s.name === n) || null;
  return (
    <div className="tt-people">
      {claim && <ClaimSeat trip={trip} seats={list} act={act} />}
      <Manifest trip={trip} seats={list} onOpen={(s) => setEditing(s.name)} />
      <AddPeople trip={trip} refresh={refresh} />
      {trip.owner ? <Invite trip={trip} act={act} /> : <InviteNote />}
      <Interests trip={trip} seats={list} onPick={(s) => setPicking(s.name)} />
      <Votes trip={trip} act={act} day={day} setDay={setDay} />

      <MemberSheet seat={editing && byName(editing)} onClose={() => setEditing(null)} act={act}
        canClaim={seatsSupported(trip) && !trip.me} />
      <InterestSheet seat={picking && byName(picking)} onClose={() => setPicking(null)} act={act} />
    </div>
  );
}

// "Which traveller are you?" for a browser with no seat yet, e.g. right after an invite link.
function ClaimSeat({ trip, seats: list, act }) {
  const [run, busy] = useRun();
  const card = useRef(null), perf = useRef(null);
  useNotch(card, perf, [list.length]);
  return (
    <section className="tt-people-claim-w" aria-labelledby="tt-people-claim-t">
      <div className="tt-people-claim" ref={card}>
        <div className="tt-people-claim-win" style={{ backgroundImage: `url(${cityPhoto(trip.city).src})` }} aria-hidden="true">
          <span><i />You're invited · {trip.city}</span>
        </div>
        <p className="tt-money-sec-k">Which traveller are you?</p>
        <h2 id="tt-people-claim-t" className="tt-people-claim-t">Claim your seat</h2>
        <p className="tt-people-claim-p">Pick your name so Money, votes and the journal know it's you.</p>
        <div className="tt-people-perf" ref={perf} />
        <div className="tt-people-seats">
          {list.map((s) => (
            <Pressable key={s.name} className={"tt-people-seat" + (s.claimed ? " is-taken" : "")} disabled={s.claimed || busy}
              onClick={() => run(async () => { await act("claim", { member: s.name }); return `Welcome aboard, ${firstName(s.name)}`; }, (msg) => msg)}
              aria-label={s.claimed ? `${s.name}, seat ${s.seat}, taken` : `I'm ${s.name}`}>
              <Monogram name={s.name} size={42} />
              <span className="tt-people-seat-tx">
                <b>{s.name}</b>
                <small>{s.claimed ? "Taken" : "Open seat"}</small>
              </span>
            </Pressable>
          ))}
        </div>
      </div>
    </section>
  );
}

// A manifest row: a button when you may edit that seat (the organiser, or your own), else plain text.
function Row({ edit, onClick, label, children }) {
  if (edit) return <Pressable className="tt-people-row" onClick={onClick} aria-label={label}>{children}</Pressable>;
  return <div className="tt-people-row is-static">{children}</div>;
}

// The passenger manifest: everyone on the trip, you, the organiser, open seats.
function Manifest({ trip, seats: list, onOpen }) {
  const card = useRef(null), perf = useRef(null);
  useNotch(card, perf, []);
  const open = list.filter((s) => !s.claimed).length;
  const known = seatsSupported(trip);
  return (
    <section className="tt-people-man-w" aria-labelledby="tt-people-man-t">
      <div className="tt-people-man" ref={card}>
        <header className="tt-people-man-hd">
          <div>
            <p className="tt-money-sec-k">Travellers</p>
            <h2 id="tt-people-man-t" className="tt-people-man-t">
              {list.length} on this trip
            </h2>
          </div>
          {known && open > 0 && <span className="tt-people-man-open">{open} open {open === 1 ? "seat" : "seats"}</span>}
        </header>
        <div className="tt-people-perf" ref={perf} />
        <ul className="tt-people-rows">
          {list.map((s, i) => (
            <m.li key={s.name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.25 }}>
              <Row edit={!known || trip.owner || s.you} onClick={() => onOpen(s)} label={`${s.name}. ${seatLine(s)}. Edit`}>
                <span className={"tt-people-row-av" + (known && !s.claimed ? " is-open" : "")}>
                  <Monogram name={s.name} size={46} you={s.you} />
                </span>
                <span className="tt-people-row-tx">
                  <span className="tt-people-row-nm">
                    {s.name}
                    {s.you && <em className="tt-people-you">You</em>}
                    {s.organiser && <em className="tt-people-org">Organiser</em>}
                  </span>
                  <span className="tt-people-row-sub">
                    {known ? seatLine(s) : `Seat ${s.seat}`}
                    {s.upi && <span className="tt-people-row-upi"> · UPI {s.upi}</span>}
                  </span>
                </span>
                {(!known || trip.owner || s.you) && <TTIcon name="chev" size={18} className="tt-people-row-go" />}
              </Row>
            </m.li>
          ))}
        </ul>
        <p className="tt-people-man-foot">
          {!known || trip.owner
            ? "Tap a traveller to rename them or add a UPI id for settling up."
            : list.some((s) => s.you)
              ? "Tap your seat to fix your name or add your UPI id for settling up."
              : "Claim your seat above to add your UPI id for settling up."}
        </p>
      </div>
    </section>
  );
}

// Invite link for the organiser: copy, share, or replace it.
function Invite({ trip, act }) {
  const { notify } = useApp();
  const [run, busy] = useRun();
  const [confirm, setConfirm] = useState(false);
  const link = inviteLink(location.origin, trip.invite);
  const photo = cityPhoto(trip.city);
  const share = async () => {
    const r = await shareOrCopy({
      title: `Join our ${trip.city} trip`,
      text: `Join our ${trip.city} trip on TripTribe. Pick your seat when it opens.`,
      url: link,
    });
    if (r === "copied") notify("Invite link copied");
    else if (r === "failed") notify("Sharing isn't available in this browser.");
  };
  const copy = async () => notify((await copyText(link)) ? "Invite link copied" : "Couldn't copy. Select the link and copy it.");
  return (
    <section className="tt-people-inv-w" aria-labelledby="tt-people-inv-t">
      <div className="tt-people-inv-tk">
        <div className="tt-people-inv">
          <div className="tt-people-inv-ph" style={{ backgroundImage: `url(${photo.src})` }} aria-hidden="true">
            <span>Admit the tribe</span>
          </div>
          <div className="tt-people-inv-bd">
            <p className="tt-money-sec-k">Invite link</p>
            <h2 id="tt-people-inv-t" className="tt-people-inv-t">Bring everyone in</h2>
            <p className="tt-people-inv-link" title={link || ""}>{link ? link.replace(/^https?:\/\//, "") : "No link yet"}</p>
          </div>
        </div>
      </div>
      <div className="tt-people-inv-acts">
        <Button variant="primary" icon="share" onClick={share} disabled={!link}>Share invite</Button>
        <Button variant="secondary" icon="link" onClick={copy} disabled={!link}>Copy</Button>
      </div>
      {!confirm ? (
        <Pressable className="tt-people-textbtn" onClick={() => setConfirm(true)}>Make a new invite link</Pressable>
      ) : (
        <div className="tt-people-confirm" role="group" aria-label="Replace the invite link">
          <p>The old link stops working. Anyone already on the trip stays on it.</p>
          <div>
            <Button variant="primary" disabled={busy}
              onClick={() => run(async () => { await act("invite"); setConfirm(false); return "New invite link ready"; }, (m2) => m2)}>
              {busy ? "Making…" : "Replace link"}
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>Keep it</Button>
          </div>
        </div>
      )}
    </section>
  );
}
function InviteNote() {
  return (
    <p className="tt-people-note">
      <TTIcon name="info" size={17} />
      <span>Only the organiser can share or replace the invite link. Ask them to send it on.</span>
    </p>
  );
}

// Interests as postage stamps, one per traveller.
function Interests({ trip, seats: list, onPick }) {
  const photo = cityPhoto(trip.city);
  const set = list.filter((s) => s.interest).length;
  return (
    <section aria-labelledby="tt-people-int-t">
      <SectionHead id="tt-people-int-t" kicker="What everyone's into" title="Interest stamps"
        aside={`${set} of ${list.length} picked`} />
      <div className="tt-people-stamps">
        {list.map((s, i) => (
          <m.div key={s.name} className="tt-people-stamp-c" initial={{ opacity: 0, y: 10, rotate: 0 }}
            animate={{ opacity: 1, y: 0, rotate: s.interest ? (i % 2 ? 2.5 : -2) : 0 }} transition={{ delay: stagger(i), duration: 0.3 }}>
            <Pressable className="tt-people-stamp-b" onClick={() => onPick(s)}
              aria-label={`${s.name}: ${s.interest || "no interest yet"}. Change`}>
              {s.interest ? (
                <span className="tt-people-stamp">
                  <span className="tt-people-stamp-img"
                    style={{ backgroundImage: `url(${photo.src})`, backgroundPosition: `${(i * 37) % 100}% ${30 + ((i * 23) % 50)}%` }}>
                    <TTIcon name={interestIcon(s.interest)} size={26} />
                    <em>{s.interest}</em>
                    <i>{firstName(s.name).slice(0, 1)}</i>
                  </span>
                </span>
              ) : (
                <span className="tt-people-stamp-empty">
                  <TTIcon name="plus" size={20} />
                  <b>Pick</b>
                </span>
              )}
            </Pressable>
            <span className="tt-people-stamp-nm">{s.you ? "You" : firstName(s.name)}</span>
          </m.div>
        ))}
      </div>
    </section>
  );
}

// Group voting on the day's stops. Votes are anonymous, so this browser remembers its own.
const VOTE_KEY = (id) => `tt.votes.${id}`;
const readMine = (id) => {
  try {
    return new Set(JSON.parse(localStorage.getItem(VOTE_KEY(id)) || "[]"));
  } catch {
    return new Set();
  }
};
function Votes({ trip, act, day, setDay }) {
  const { data } = useApp();
  const [run, busy] = useRun();
  const [mine, setMine] = useState(() => readMine(trip.id));
  const [pending, setPending] = useState(null);
  const places = data?.places || {};
  const days = trip.days || [];
  const d = Math.min(Math.max(0, day || 0), Math.max(0, days.length - 1));
  const rows = voteRows(trip, places, d, mine);
  const top = topVoted(trip, places);

  const vote = (r) =>
    run(async () => {
      setPending(r.id);
      try {
        const t = await act("vote", { day: d, place: r.id });
        const after = (t?.votes?.[r.id] || []).length;
        const next = new Set(mine);
        if (votedAfter(r.votes, after, r.mine)) next.add(r.id);
        else next.delete(r.id);
        setMine(next);
        try {
          localStorage.setItem(VOTE_KEY(trip.id), JSON.stringify([...next]));
        } catch {}
      } finally {
        setPending(null);
      }
    });

  return (
    <section aria-labelledby="tt-people-vote-t">
      <SectionHead id="tt-people-vote-t" kicker="Group vote" title="Which stops matter most?" />
      <p className="tt-people-lede">
        {top
          ? `${top.name} leads with ${top.votes} ${top.votes === 1 ? "vote" : "votes"}. `
          : "No votes yet. "}
        Heart the stops you'd hate to miss, then let the group's picks order the day.
      </p>
      {days.length > 1 && (
        <div className="tt-people-days" role="group" aria-label="Day">
          {days.map((_, i) => (
            <Chip key={i} selected={i === d} onToggle={() => setDay?.(i)}>
              {trip.date ? `Day ${i + 1} · ${dayLabel(addDays(trip.date, i)).replace(/ \w+$/, "")}` : `Day ${i + 1}`}
            </Chip>
          ))}
        </div>
      )}
      {rows.length ? (
        <ul className="tt-people-votes">
          {rows.map((r, i) => {
            const p = placePhoto(places[r.id]);
            return (
              <m.li key={r.id} className="tt-people-vrow" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: stagger(i), duration: 0.25 }}>
                <span className="tt-people-vrow-ph" style={{ backgroundImage: `url(${p.src})`, backgroundPosition: `${(i * 29) % 100}% 50%` }} />
                <span className="tt-people-vrow-tx">
                  <b>{r.name}</b>
                  <span className="tt-num">
                    {clock(r.arrival)}{r.tag ? ` · ${r.tag}` : ""}{r.status === "Visited" ? " · visited" : r.status === "Skipped" ? " · skipped" : ""}
                  </span>
                </span>
                <Pressable className={"tt-people-vote" + (r.mine ? " is-on" : "")} aria-pressed={r.mine}
                  aria-label={`${r.mine ? "Remove your vote for" : "Vote for"} ${r.name}. ${r.votes} ${r.votes === 1 ? "vote" : "votes"}`}
                  disabled={busy && pending === r.id} onClick={() => vote(r)}>
                  <TTIcon name={r.mine ? "heartf" : "heart"} size={18} />
                  <span className="tt-num">{r.votes}</span>
                </Pressable>
              </m.li>
            );
          })}
        </ul>
      ) : (
        <p className="tt-people-note">
          <TTIcon name="info" size={17} />
          <span>Nothing planned on this day yet. Add stops on the Plan tab, then vote here.</span>
        </p>
      )}
      {rows.length > 1 && (
        <Button variant="secondary" icon="sliders" className="tt-people-balance" disabled={busy}
          onClick={() => run(async () => { await act("balance", { day: d }); return `Day ${d + 1} reordered by votes and interests`; }, (msg) => msg)}>
          Reorder Day {d + 1} by votes and interests
        </Button>
      )}
    </section>
  );
}
