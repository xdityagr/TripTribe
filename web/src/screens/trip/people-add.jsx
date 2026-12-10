import React, { useRef, useState } from "react";
import { m } from "motion/react";
import { useApp } from "../../app/context.js";
import { api } from "../../app/api.js";
import { Avatar } from "../../app/common.jsx";
import { firstName } from "../../app/format.js";
import { Sheet } from "../../kit/Sheet";
import { Button, IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { Glyph } from "../people/Glyph";
import { PersonRow, Pill } from "../people/PersonRow";
import { errorText, useDebounced, useLoad } from "../people/hooks.js";
import { rankPeople, tribeLists } from "../people/relation.js";
import { canSearch, searchQuery } from "../people/username.js";
import { INVITE_STATUS, inviteLine, inviteRows, inviteState, inviteSummary } from "./people-invites.js";
import { SectionHead } from "./money-ui";

const peopleOf = (d) => (Array.isArray(d) ? d : d?.people || d?.results || []);

// Sends POST /api/trips/<id>/add and remembers who was asked, so the screen updates at once.
function useInvite(trip, refresh) {
  const { notify } = useApp();
  const [sent, setSent] = useState([]);
  const [busy, setBusy] = useState(null);
  const invite = async (p) => {
    setBusy(p.username);
    const remember = (status, id = null) =>
      setSent((s) => [...s.filter((x) => x.username !== p.username),
        { id, username: p.username, name: p.name || p.username, avatar: p.avatar || null, status, at: Date.now() }]);
    try {
      const r = await api(`trips/${trip.id}/add`, { username: p.username });
      remember("pending", r?.invite?.id ?? null);
      notify(`${firstName(p.name || p.username)} is invited to ${trip.city}`);
      refresh?.();
    } catch (e) {
      // 409: they're already on the trip (say, through the invite link).
      if (e.status === 409) remember("accepted");
      notify(errorText(e));
    } finally {
      setBusy(null);
    }
  };
  return { sent, busy, invite };
}

// "Add people": add by @username (a search sheet), your tribe one tap away, and the invites
// waiting for an answer. Guests see how an account unlocks it; the invite link still works.
export function AddPeople({ trip, refresh }) {
  const { data, go } = useApp();
  const account = data.account;
  const { sent, busy, invite } = useInvite(trip, refresh);
  const [open, setOpen] = useState(false);
  const tribe = useLoad(account?.username ? "tribe" : null);
  const rows = inviteRows(trip, sent);
  const members = tribeLists(tribe.data).members;
  const summary = inviteSummary(rows);

  if (!account?.username)
    return (
      <section className="tt-people-add" aria-labelledby="tt-people-add-t">
        <SectionHead id="tt-people-add-t" kicker="Bring your tribe" title="Add people" />
        <div className="tt-people-add-guest">
          <Glyph name="at" size={24} />
          <span>
            <b>Add friends by @username</b>
            <small>With an account, your tribe is one tap away and invites land in their activity. The invite link below works for everyone.</small>
          </span>
          <Button variant="secondary" onClick={() => go("welcome")}>Create your account</Button>
        </div>
      </section>
    );

  return (
    <section className="tt-people-add" aria-labelledby="tt-people-add-t">
      <SectionHead id="tt-people-add-t" kicker="Bring your tribe" title="Add people" aside={summary || null} />
      <Pressable className="tt-people-add-find" onClick={() => setOpen(true)}>
        <TTIcon name="search2" size={20} />
        <span>Add by @username or name</span>
        <span className="tt-people-add-plus" aria-hidden="true">
          <TTIcon name="plus" size={18} />
        </span>
      </Pressable>

      {members.length > 0 && (
        <div className="tt-people-add-tribe">
          <p className="tt-money-sec-k">Your tribe · one tap</p>
          <ul className="tt-people-add-rail" role="list">
            {members.map((p, i) => {
              const st = inviteState(p, rows, trip, account.username);
              const can = st === "invite" || st === "declined";
              const first = firstName(p.name || p.username);
              return (
                <m.li key={p.username} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: stagger(i), duration: 0.3, ease: [0.32, 0.72, 0, 1] }}>
                  <Pressable className={"tt-people-add-face is-" + st} disabled={!can || busy === p.username}
                    onClick={() => invite(p)}
                    aria-label={can ? `Invite ${first} to ${trip.city}` : `${first}: ${st === "joined" ? "on this trip" : "invited"}`}>
                    <span className="tt-people-add-ava">
                      <Avatar name={p.name || p.username} src={p.avatar} size={58} />
                      <i aria-hidden="true">
                        {busy === p.username ? <span className="tt-people-add-spin" /> : (
                          <TTIcon name={st === "joined" ? "check" : st === "pending" ? "clock" : "plus"} size={13} />
                        )}
                      </i>
                    </span>
                    <span className="tt-people-add-nm">{first}</span>
                  </Pressable>
                </m.li>
              );
            })}
          </ul>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="tt-people-add-list" aria-label="Invites">
          {rows.map((r, i) => (
            <m.li key={r.username} className="tt-people-add-row" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: stagger(i), duration: 0.25 }}>
              <Pressable className="tt-people-add-who" onClick={() => go(`user/${r.username}`)} aria-label={`${r.name}'s profile`}>
                <Avatar name={r.name} src={r.avatar} size={44} />
                <span>
                  <b>{r.name}</b>
                  <small>{inviteLine(r)}</small>
                </span>
              </Pressable>
              <span className={"tt-people-add-st is-" + r.status}>
                {r.status === "accepted" && <TTIcon name="check" size={14} />}
                {r.status === "pending" && <TTIcon name="clock" size={14} />}
                {r.status === "pending" ? "Waiting" : INVITE_STATUS[r.status].label}
              </span>
            </m.li>
          ))}
        </ul>
      )}

      <AddSheet open={open} onClose={() => setOpen(false)} trip={trip} rows={rows} members={members} me={account.username}
        busy={busy} onInvite={invite} />
    </section>
  );
}

// The search sheet: type a name or @username; with nothing typed, your tribe is the list.
function AddSheet({ open, onClose, trip, rows, members, me, busy, onInvite }) {
  return (
    <Sheet open={open} onClose={onClose} title={`Add to ${trip.city}`}>
      {open && <AddSearch trip={trip} rows={rows} members={members} me={me} busy={busy} onInvite={onInvite} />}
    </Sheet>
  );
}

function AddSearch({ trip, rows, members, me, busy, onInvite }) {
  const { go } = useApp();
  const [q, setQ] = useState("");
  const input = useRef(null);
  const query = searchQuery(q);
  const settled = useDebounced(query, 260);
  const found = useLoad(canSearch(settled) ? `people?q=${encodeURIComponent(settled)}` : null);
  const list = query ? rankPeople(peopleOf(found.data), settled) : members;
  const waiting = query && canSearch(query) && (settled !== query || (found.loading && !found.data));

  const action = (p) => {
    const st = inviteState(p, rows, trip, me);
    const first = firstName(p.name || p.username);
    if (st === "self") return <span className="tt-account-you">You</span>;
    if (st === "joined") return <span className="tt-account-pill is-done is-static"><TTIcon name="check" size={15} />On the trip</span>;
    if (st === "pending") return <span className="tt-account-pill is-quiet is-static"><TTIcon name="clock" size={15} />Invited</span>;
    return (
      <Pill icon="plus" tone={st === "declined" ? "quiet" : "primary"} busy={busy === p.username} onClick={() => onInvite(p)}
        aria-label={`Invite ${first} to ${trip.city}`}>
        {st === "declined" ? "Ask again" : "Invite"}
      </Pill>
    );
  };

  return (
    <div className="tt-people-addsheet">
      <form className="tt-account-search is-sheet" role="search" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); }}>
        <TTIcon name="search2" size={20} />
        <input ref={input} className="tt-account-input" type="search" enterKeyHint="search" autoCapitalize="none" autoComplete="off"
          spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search @username or name"
          aria-label="Search people to add" autoFocus />
        {q && <IconButton icon="x" label="Clear search" size={18} className="tt-account-clear" onClick={() => { setQ(""); input.current?.focus(); }} />}
      </form>
      <p className="tt-account-k tt-people-addsheet-k">
        {!query ? (members.length ? "Your tribe" : "") : !canSearch(query) ? "Keep typing" : waiting ? "Searching…" : list.length ? "People" : ""}
      </p>
      {waiting ? null : list.length > 0 ? (
        <ul className="tt-account-list">
          {list.map((p, i) => (
            <PersonRow key={p.username} person={p} i={i} avatarSize={46} onOpen={() => go(`user/${p.username}`)} action={action(p)} />
          ))}
        </ul>
      ) : query && canSearch(query) ? (
        <div className="tt-account-empty is-sheet">
          <b>No one called “{query}”</b>
          <p>Check the spelling, or share the trip's invite link with them instead.</p>
        </div>
      ) : !query ? (
        <div className="tt-account-empty is-sheet">
          <b>Search for anyone on TripTribe</b>
          <p>Type a name or @username. People you add to your tribe show up here for one-tap invites.</p>
        </div>
      ) : null}
    </div>
  );
}
