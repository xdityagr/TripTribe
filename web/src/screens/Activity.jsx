import React, { useEffect, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { Avatar, BackButton } from "../app/common.jsx";
import { cityPhoto } from "../app/photos.js";
import { firstName, rangeLabel } from "../app/format.js";
import { Pressable } from "../kit/Pressable";
import { Button } from "../kit/Button";
import { stagger } from "../kit/motion.js";
import { Glyph } from "./people/Glyph";
import { Pill } from "./people/PersonRow";
import { useLoad } from "./people/hooks.js";
import {
  activityActions, activityIcon, activityRoute, activityText, groupActivity, targetOf, timeAgo, unreadCount,
} from "./people/activity.js";

const ease = [0.32, 0.72, 0, 1];
const itemsOf = (d) => (Array.isArray(d) ? d : d?.items || d?.activity || []);

// Activity: tribe requests, trip invites, likes, comments and day-out joins, "New" then
// "Earlier". Requests and invites are answered right here; everything else opens what it's about.
// Opening the screen marks everything read.
export default function Activity() {
  const { data, reload, go, notify } = useApp();
  const feed = useLoad("activity");
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(null);
  const marked = useRef(false);
  const reduce = useReducedMotion();
  const items = itemsOf(feed.data).map((x) => (answers[x.id] ? { ...x, state: answers[x.id].state, trip: answers[x.id].trip } : x));
  const groups = groupActivity(items);

  useEffect(() => {
    if (!feed.data || marked.current) return;
    marked.current = true;
    if (unreadCount(itemsOf(feed.data)) || data.unread)
      api("activity/read", {})
        .then(() => reload())
        .catch(() => {});
  }, [feed.data]);

  const answer = async (item, yes) => {
    setBusy(item.id);
    const t = targetOf(item);
    const who = firstName(item.actor?.name || item.actor?.username || "");
    try {
      if (item.kind === "tribe_request") {
        await api("tribe", { username: item.actor.username, op: yes ? "accept" : "decline" });
        setAnswers((a) => ({ ...a, [item.id]: { state: yes ? "accepted" : "declined" } }));
        notify(yes ? `${who} is in your tribe` : "Request declined");
      } else {
        const r = await api(`invites/${encodeURIComponent(t.invite)}`, { op: yes ? "accept" : "decline" });
        const trip = r?.trip || r?.id || t.trip;
        setAnswers((a) => ({ ...a, [item.id]: { state: yes ? "accepted" : "declined", trip } }));
        if (yes) {
          await reload();
          notify(`You're on the ${t.city || "trip"}`, trip ? { label: "Open", onPress: () => go(`trip/${trip}/people`) } : undefined);
        } else notify("Invite declined");
      }
    } catch (e) {
      notify(e.status === 404 ? "This needs the updated TripTribe server." : e.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="tt-account tt-account-act">
      <header className="tt-account-bar">
        <BackButton fallback="home" />
        <h1 className="tt-account-title">
          <b>Activity</b>
        </h1>
        <span />
      </header>

      {feed.loading && !feed.data ? (
        <ul className="tt-account-act-list" aria-busy="true" aria-label="Loading activity">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="tt-account-act-row is-ghost">
              <span className="tt-account-ghost-ava" />
              <span className="tt-account-ghost-tx"><i /><i /></span>
            </li>
          ))}
        </ul>
      ) : feed.error ? (
        <Quiet
          title={feed.error.status === 401 || feed.error.status === 403 ? "Sign in to see your activity" : "Activity didn't load"}
          text={feed.error.status === 401 || feed.error.status === 403
            ? "Tribe requests and trip invites arrive here once you have an account."
            : "Check your connection and try again."}
          action={feed.error.status === 401 || feed.error.status === 403
            ? <Button variant="primary" onClick={() => go("welcome")}>Create your account</Button>
            : <Button variant="primary" onClick={feed.reload}>Try again</Button>}
        />
      ) : groups.length === 0 ? (
        <Quiet
          title="All quiet for now"
          text="When someone adds you to their tribe, invites you on a trip, or likes and comments on your posts, it lands here."
          action={data.account ? <Button variant="primary" icon="search2" onClick={() => go("people")}>Find your people</Button> : null}
        />
      ) : (
        groups.map((g, gi) => (
          <section key={g.key} className="tt-account-act-group" aria-labelledby={`tt-act-${g.key}`}>
            <h2 id={`tt-act-${g.key}`} className="tt-account-k">
              {g.title}
              {g.key === "new" && <i className="tt-account-act-new" aria-hidden="true" />}
            </h2>
            <ul className="tt-account-act-list">
              {g.items.map((item, i) => (
                <Row key={item.id} item={item} i={gi * 3 + i} busy={busy === item.id} reduce={reduce} go={go}
                  onAnswer={(yes) => answer(item, yes)} />
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  );
}

function Row({ item, i, busy, reduce, go, onAnswer }) {
  const actor = item.actor || {};
  const name = actor.name || actor.username || "Someone";
  const route = activityRoute(item);
  const actions = activityActions(item);
  const t = targetOf(item);
  const when = timeAgo(item.at);
  const icon = activityIcon(item);
  const invite = item.kind === "trip_invite";
  return (
    <m.li className={"tt-account-act-row" + (item.read ? "" : " is-new")} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.32, ease }}>
      <Pressable className="tt-account-act-ava" onClick={() => actor.username && go(`user/${actor.username}`)}
        aria-label={`${name}'s profile`} disabled={!actor.username}>
        <Avatar name={name} src={actor.avatar} size={48} />
        <span className={"tt-account-act-badge is-" + item.kind} aria-hidden="true">
          <Glyph name={icon} size={13} />
        </span>
      </Pressable>
      <div className="tt-account-act-body">
        <Pressable as="div" role="button" tabIndex={route ? 0 : -1} className="tt-account-act-tx"
          onClick={() => route && go(route)} onKeyDown={(e) => route && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), go(route))}
          aria-label={`${name} ${activityText(item)} ${when}`}>
          <p>
            <b>{name}</b> {activityText(item)} <time className="tt-num">{when}</time>
          </p>
        </Pressable>

        {invite && <InviteStub target={t} />}

        {actions && (
          <div className="tt-account-act-acts">
            <Pill icon="check" busy={busy} onClick={() => onAnswer(true)}>{invite ? "Join the trip" : "Accept"}</Pill>
            <Pill tone="quiet" busy={busy} onClick={() => onAnswer(false)}>{invite ? "Not this time" : "Decline"}</Pill>
          </div>
        )}
        {!actions && (item.state === "accepted" || item.state === "declined") && (item.kind === "tribe_request" || invite) && (
          <p className={"tt-account-act-done is-" + item.state}>
            {item.state === "accepted" ? (
              <>
                <Glyph name="check" size={15} />
                {invite ? "You joined this trip" : "In your tribe"}
                {invite && (item.trip || t.trip) && (
                  <Pressable className="tt-account-act-open" onClick={() => go(`trip/${item.trip || t.trip}`)}>Open trip</Pressable>
                )}
              </>
            ) : (
              invite ? "You said not this time" : "Declined"
            )}
          </p>
        )}
      </div>
      {t.thumb && !invite && (
        <Pressable className="tt-account-act-thumb" onClick={() => route && go(route)} aria-label="Open the post">
          <img src={t.thumb} alt="" loading="lazy" />
        </Pressable>
      )}
    </m.li>
  );
}

// A trip invite carries a small boarding-pass stub: the city photo, its name and the dates.
function InviteStub({ target }) {
  const photo = cityPhoto(target.city);
  return (
    <div className="tt-account-act-pass">
      <span className="tt-account-act-pass-win" style={{ backgroundImage: `url(${photo.small || photo.src})`, backgroundPosition: photo.position }}>
        <b>{target.city || "A new trip"}</b>
      </span>
      <span className="tt-account-act-pass-stub">
        <small>{target.title || "Trip"}</small>
        <b className="tt-num">{target.date ? rangeLabel(target.date, target.duration || 1) : "Dates to come"}</b>
      </span>
    </div>
  );
}

// The empty and error states: a postmark with the bell, a serif line, and one next step.
function Quiet({ title, text, action }) {
  return (
    <div className="tt-account-lost">
      <span className="tt-account-lost-stamp" aria-hidden="true">
        <Glyph name="bell" size={34} />
        <svg className="tt-account-lost-waves" viewBox="0 0 60 30" aria-hidden="true">
          <path d="M2 8 q5 -3.5 10 0 t10 0 t10 0 t10 0 t10 0" />
          <path d="M2 15 q5 -3.5 10 0 t10 0 t10 0 t10 0 t10 0" />
          <path d="M2 22 q5 -3.5 10 0 t10 0 t10 0 t10 0 t10 0" />
        </svg>
      </span>
      <h2 className="tt-account-lost-t">{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}
