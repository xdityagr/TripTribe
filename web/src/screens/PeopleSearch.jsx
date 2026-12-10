import React, { useEffect, useMemo, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { BackButton } from "../app/common.jsx";
import { Pressable } from "../kit/Pressable";
import { Button, IconButton } from "../kit/Button";
import { TTIcon } from "../kit/icons";
import { stagger } from "../kit/motion.js";
import { CreateAccountCard } from "./profile/Join";
import { Glyph } from "./people/Glyph";
import { QrCode } from "./people/QrCode";
import { CodeSheet, shareProfile } from "./people/CodeSheet";
import { PersonRow, RelationAction } from "./people/PersonRow";
import { TribeStamp, StampSlot } from "./people/TribeStamp";
import { useDebounced, useLoad, useNotch, useTribeOp } from "./people/hooks.js";
import { applyTribeOp, rankPeople, relationAfter, sharedLine, tribeLists } from "./people/relation.js";
import { canSearch, handle, profileLink, searchQuery } from "./people/username.js";

const ease = [0.32, 0.72, 0, 1];
const peopleOf = (d) => (Array.isArray(d) ? d : d?.people || d?.results || []);

// People (people, people/<requests|tribe|code>): find anyone by @username or name, answer
// requests, see your tribe as stamps, people you've travelled with, and your QR code.
export default function PeopleSearch({ section }) {
  const { data } = useApp();
  if (!data.account?.username) return <GuestPeople />;
  return <People section={section} />;
}

function People({ section }) {
  const { data, go, notify } = useApp();
  const account = data.account;
  const me = { ...account, name: data.name, home: data.home };
  const tribe = useLoad("tribe");
  const base = useMemo(() => tribeLists(tribe.data), [tribe.data]);
  const [lists, setLists] = useState(base);
  useEffect(() => setLists(base), [base]);
  const [q, setQ] = useState("");
  const query = searchQuery(q);
  const settled = useDebounced(query, 260);
  const searching = query.length > 0;
  const found = useLoad(canSearch(settled) ? `people?q=${encodeURIComponent(settled)}` : null);
  const [after, setAfter] = useState({});
  const [act, busy] = useTribeOp();
  const [code, setCode] = useState(section === "code");
  const refs = { requests: useRef(null), tribe: useRef(null) };
  const input = useRef(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (section === "code") setCode(true);
    const el = refs[section]?.current;
    if (!el || tribe.loading) return;
    const id = requestAnimationFrame(() => el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" }));
    return () => cancelAnimationFrame(id);
  }, [section, tribe.loading]);

  const onOp = async (person, op) => {
    const ok = await act(person, op);
    if (!ok) return;
    setLists((l) => applyTribeOp(l, person, op));
    setAfter((a) => ({ ...a, [person.username]: relationAfter(person.relation, op) }));
  };
  const open = (p) => go(`user/${p.username}`);
  const results = rankPeople(peopleOf(found.data), settled).map((p) => ({ ...p, relation: after[p.username] || p.relation }));
  const rise = (i) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: stagger(i), duration: 0.38, ease },
  });

  return (
    <section className="tt-account">
      <header className="tt-account-bar">
        <BackButton fallback="community" />
        <h1 className="tt-account-title">
          Your <b>tribe</b>
        </h1>
        <Pressable className="tt-ibtn tt-ibtn-soft" aria-label="Show my code" title="Show my code" onClick={() => setCode(true)}>
          <Glyph name="qr" size={21} />
        </Pressable>
      </header>

      <form className="tt-account-search" role="search" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); }}>
        <TTIcon name="search2" size={20} />
        <input ref={input} className="tt-account-input" type="search" enterKeyHint="search" autoCapitalize="none"
          autoComplete="off" spellCheck={false} value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search @username or name" aria-label="Search people by @username or name" />
        {q && <IconButton icon="x" label="Clear search" size={18} className="tt-account-clear" onClick={() => { setQ(""); input.current?.focus(); }} />}
      </form>

      {searching ? (
        <Results query={query} settled={settled} found={found} results={results} busy={busy} onOp={onOp} open={open}
          onCode={() => setCode(true)} />
      ) : (
        <>
          {lists.incoming.length > 0 && (
            <m.section ref={refs.requests} className="tt-account-sec" aria-labelledby="tt-acc-req" {...rise(0)}>
              <div className="tt-account-sec-hd">
                <h2 id="tt-acc-req" className="tt-account-h">Requests</h2>
                <span className="tt-account-count tt-num">{lists.incoming.length}</span>
              </div>
              <ul className="tt-account-list">
                {lists.incoming.map((p, i) => (
                  <PersonRow key={p.username} person={p} i={i} onOpen={() => open(p)}
                    action={<RelationAction person={p} busy={busy === p.username} onOp={onOp} />} />
                ))}
              </ul>
            </m.section>
          )}

          <m.div {...rise(1)}>
            <CodeCard me={me} onOpen={() => setCode(true)} />
          </m.div>

          <m.section ref={refs.tribe} className="tt-account-sec" aria-labelledby="tt-acc-tribe" {...rise(2)}>
            <div className="tt-account-sec-hd">
              <span>
                <h2 id="tt-acc-tribe" className="tt-account-h">Your tribe</h2>
                <p>The people you travel with</p>
              </span>
              {lists.members.length > 0 && <span className="tt-account-count tt-num">{lists.members.length}</span>}
            </div>
            {tribe.error ? (
              <div className="tt-account-empty">
                <b>Your tribe didn't load</b>
                <p>Check your connection and try again.</p>
                <Button variant="secondary" onClick={tribe.reload}>Try again</Button>
              </div>
            ) : tribe.loading && !tribe.data ? (
              <ul className="tt-account-stamps" aria-busy="true">{[0, 1, 2].map((i) => <StampSlot key={i} i={i} loading />)}</ul>
            ) : lists.members.length ? (
              <ul className="tt-account-stamps" role="list">
                {lists.members.map((p, i) => <TribeStamp key={p.username} person={p} i={i} onOpen={() => open(p)} />)}
              </ul>
            ) : (
              <div className="tt-account-page">
                <ul className="tt-account-stamps is-empty">{[0, 1, 2].map((i) => <StampSlot key={i} i={i} />)}</ul>
                <p className="tt-account-page-note">
                  Your tribe starts with one person. Search for a friend's @username above, or show them your code.
                </p>
              </div>
            )}
          </m.section>

          {lists.suggested.length > 0 && (
            <m.section className="tt-account-sec" aria-labelledby="tt-acc-sug" {...rise(3)}>
              <div className="tt-account-sec-hd">
                <span>
                  <h2 id="tt-acc-sug" className="tt-account-h">You've travelled with</h2>
                  <p>From trips you've shared</p>
                </span>
              </div>
              <ul className="tt-account-list">
                {lists.suggested.map((p, i) => (
                  <PersonRow key={p.username} person={p} i={i} onOpen={() => open(p)} note={sharedLine(p)}
                    action={<RelationAction person={p} busy={busy === p.username} onOp={onOp} />} />
                ))}
              </ul>
            </m.section>
          )}

          {lists.outgoing.length > 0 && (
            <m.section className="tt-account-sec" aria-labelledby="tt-acc-out" {...rise(4)}>
              <div className="tt-account-sec-hd">
                <span>
                  <h2 id="tt-acc-out" className="tt-account-h">Waiting on</h2>
                  <p>Requests you've sent</p>
                </span>
              </div>
              <ul className="tt-account-list">
                {lists.outgoing.map((p, i) => (
                  <PersonRow key={p.username} person={p} i={i} onOpen={() => open(p)}
                    action={<RelationAction person={p} busy={busy === p.username} onOp={onOp} />} />
                ))}
              </ul>
            </m.section>
          )}
        </>
      )}

      <CodeSheet open={code} onClose={() => setCode(false)} person={me} />
    </section>
  );
}

function Results({ query, settled, found, results, busy, onOp, open, onCode }) {
  if (!canSearch(query)) return <p className="tt-account-hint">Keep typing: at least two letters.</p>;
  const waiting = settled !== query || (found.loading && !found.data);
  if (waiting)
    return (
      <ul className="tt-account-list is-loading" aria-busy="true" aria-label="Searching">
        {[0, 1, 2].map((i) => (
          <li key={i} className="tt-account-row is-ghost">
            <span className="tt-account-ghost-ava" />
            <span className="tt-account-ghost-tx"><i /><i /></span>
          </li>
        ))}
      </ul>
    );
  if (found.error)
    return (
      <div className="tt-account-empty">
        <b>Search isn't working right now</b>
        <p>Check your connection and try again in a moment.</p>
      </div>
    );
  if (!results.length)
    return (
      <div className="tt-account-empty">
        <TTIcon name="search2" size={26} />
        <b>No one called “{query}” yet</b>
        <p>Check the spelling, or send them your code so they can find you instead.</p>
        <Button variant="secondary" onClick={onCode}>Show my code</Button>
      </div>
    );
  return (
    <section className="tt-account-sec is-results" aria-label={`People matching ${query}`}>
      <p className="tt-account-k">{results.length === 1 ? "1 person" : `${results.length} people`}</p>
      <ul className="tt-account-list">
        {results.map((p, i) => (
          <PersonRow key={p.username} person={p} i={i} onOpen={() => open(p)}
            action={<RelationAction person={p} busy={busy === p.username} onOp={onOp} />} />
        ))}
      </ul>
    </section>
  );
}

// "Your code" as a ticket: the QR on the left, your @username in serif, then Show and Share.
function CodeCard({ me, onOpen }) {
  const { notify } = useApp();
  const card = useRef(null), perf = useRef(null);
  useNotch(card, perf, []);
  const link = profileLink(location.origin, me.username);
  return (
    <section className="tt-account-codecard-w" aria-labelledby="tt-acc-code">
      <div className="tt-account-codecard" ref={card}>
        <div className="tt-account-codecard-top">
          <Pressable className="tt-account-codecard-qr" onClick={onOpen} aria-label="Show my code">
            <QrCode value={link} size={92} label="" />
          </Pressable>
          <div className="tt-account-codecard-tx">
            <p className="tt-account-k">Your code</p>
            <h2 id="tt-acc-code" className="tt-account-codecard-h">{handle(me.username)}</h2>
            <p>Friends point their phone camera at it to find you.</p>
          </div>
        </div>
        <div className="tt-account-perf" ref={perf} />
        <div className="tt-account-codecard-acts">
          <Button variant="primary" onClick={onOpen}>Show my code</Button>
          <Button variant="secondary" icon="share" onClick={() => shareProfile({ ...me, mine: true, notify })}>Share</Button>
        </div>
      </div>
    </section>
  );
}

// Guests: search needs an account, so the page explains that and offers one.
function GuestPeople() {
  const { data, go } = useApp();
  return (
    <section className="tt-account">
      <header className="tt-account-bar">
        <BackButton fallback="community" />
        <h1 className="tt-account-title">
          Your <b>tribe</b>
        </h1>
        <span />
      </header>
      <p className="tt-account-lead">
        Your tribe is the people you travel with. Find friends by their @username, add them to trips in one tap, and see what they post.
      </p>
      <div className="tt-account-sec">
        <CreateAccountCard city={data.home || "Jaipur"} title="Find your tribe" onCreate={() => go("welcome")} />
      </div>
    </section>
  );
}
