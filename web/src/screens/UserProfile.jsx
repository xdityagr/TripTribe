import React, { useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { BackButton } from "../app/common.jsx";
import { cityPhoto } from "../app/photos.js";
import { firstName } from "../app/format.js";
import { PhotoMelt } from "../kit/PhotoMelt";
import { Button, IconButton } from "../kit/Button";
import { Sheet } from "../kit/Sheet";
import { TTIcon } from "../kit/icons";
import { stagger } from "../kit/motion.js";
import { cityCode } from "./trips/ticket.js";
import { Passport } from "./profile/Passport";
import { mrzLines } from "./profile/mrz.js";
import { Glyph } from "./people/Glyph";
import { shareProfile } from "./people/CodeSheet";
import { AddToTripSheet } from "./people/AddToTrip";
import { PostGrid } from "./people/PostGrid";
import { useLoad, useTribeOp } from "./people/hooks.js";
import { relationAfter, relationOf } from "./people/relation.js";
import { handle, normalizeUsername } from "./people/username.js";

const ease = [0.32, 0.72, 0, 1];

// Someone's profile (user/<username>): their cover and traveller card with travel style and
// stats, Add to tribe / Requested / In your tribe, Add to a trip, Share, and their recent posts.
export default function UserProfile({ username }) {
  const { data, go, notify } = useApp();
  const u = normalizeUsername(decodeURIComponent(username || ""));
  const prof = useLoad(u ? `users/${encodeURIComponent(u)}` : null);
  const [rel, setRel] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [act, busy] = useTribeOp();
  const reduce = useReducedMotion();
  const p = prof.data;

  if (!u || prof.error?.status === 404) return <Unknown username={u} />;
  if (prof.error && prof.error.status !== 403) return <Failed onRetry={prof.reload} />;
  if (!p && !prof.error) return <Loading />;

  const isPrivate = prof.error?.status === 403 || p?.private === true;
  const person = { username: u, name: p?.name || u, avatar: p?.avatar || null, ...(p || {}) };
  const mine = data.account?.username === u;
  const relation = mine ? "self" : relationOf(rel || person.relation);
  const first = firstName(person.name);
  const cover = cityPhoto(person.cover || person.home);
  const counts = person.counts || {};
  const stats = isPrivate && !counts.trips
    ? null
    : [
        { key: "trips", label: "Trips", value: counts.trips ?? null },
        { key: "tribe", label: "Tribe", value: counts.tribe ?? null },
        { key: "posts", label: "Posts", value: counts.posts ?? null },
      ];
  const code = person.home ? cityCode(person.home, data.home_cities) : "";
  const posts = Array.isArray(person.posts) ? person.posts : [];
  const canAdd = person.can_add !== false;
  const signedIn = !!data.account;

  const onOp = async (op) => {
    const ok = await act({ ...person, relation }, op);
    if (ok) setRel(relationAfter(relation, op));
    if (ok && op === "remove") setSheet(null);
  };
  const share = () => shareProfile({ username: u, name: person.name, mine, notify });
  const rise = (i) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: stagger(i), duration: 0.42, ease },
  });

  return (
    <section className="tt-profile has-cover tt-account-user">
      <PhotoMelt src={cover.src} position={cover.position} height={330} className="tt-profile-cover">
        <header className="tt-profile-bar is-photo">
          <BackButton fallback="people" onPhoto />
          <h1 className="tt-profile-title tt-account-user-h">{handle(u)}</h1>
          <IconButton icon="share" label={`Share ${first}'s profile`} variant="glass-photo" onClick={share} />
        </header>
        <m.div className="tt-profile-card-slot" {...rise(0)}>
          <Passport
            name={person.name}
            username={u}
            avatar={person.avatar}
            home={person.home}
            code={code}
            bio={isPrivate ? null : person.bio}
            languages={isPrivate ? [] : person.languages || []}
            style={isPrivate ? null : person.style}
            label={mine ? "You, as others see you" : "Traveller"}
            stats={stats}
            locked={isPrivate}
            mrz={mrzLines({
              name: person.name, code, year: new Date().getFullYear(),
              fields: [[counts.trips, "TRIPS"], [counts.tribe, "TRIBE"], [counts.posts, "POSTS"]],
            })}
          />
        </m.div>
      </PhotoMelt>

      <m.div className="tt-account-user-acts" {...rise(1)}>
        {mine ? (
          <div className="tt-account-user-row">
            <Button variant="primary" icon="sliders" onClick={() => go("profile/edit")}>Edit profile</Button>
            <Button variant="secondary" icon="share" onClick={share}>Share</Button>
          </div>
        ) : !signedIn ? (
          <Button variant="cta" onClick={() => go("welcome")}>Create an account to add {first}</Button>
        ) : (
          <>
            <div className="tt-account-user-row">
              {relation === "none" && (
                <Button variant="primary" icon="plus" disabled={!!busy} onClick={() => onOp("request")}>Add to tribe</Button>
              )}
              {relation === "requested" && (
                <Button variant="secondary" icon="clock" disabled={!!busy} onClick={() => onOp("cancel")}
                  aria-label={`Requested. Cancel your request to ${first}`}>
                  Requested
                </Button>
              )}
              {relation === "incoming" && (
                <>
                  <Button variant="primary" icon="check" disabled={!!busy} onClick={() => onOp("accept")}>Accept</Button>
                  <Button variant="secondary" disabled={!!busy} onClick={() => onOp("decline")}>Decline</Button>
                </>
              )}
              {relation === "tribe" && (
                <Button variant="secondary" icon="check" className="is-done" onClick={() => setSheet("tribe")}
                  aria-label={`In your tribe. Options for ${first}`}>
                  In your tribe
                </Button>
              )}
              {relation !== "incoming" && (
                <Button variant="secondary" icon="trips" disabled={!canAdd || isPrivate} onClick={() => setSheet("trips")}>
                  Add to a trip
                </Button>
              )}
            </div>
            {relation === "incoming" && <p className="tt-account-user-note">{first} wants you in their tribe.</p>}
            {relation === "requested" && <p className="tt-account-user-note">Request sent. {first} sees it in their activity.</p>}
            {(!canAdd || isPrivate) && relation !== "incoming" && (
              <p className="tt-account-user-note">
                <Glyph name="lock" size={15} />
                {relation === "tribe" ? `${first} isn't taking trip invites right now.` : `${first} only takes trip invites from their tribe.`}
              </p>
            )}
          </>
        )}
      </m.div>

      {!isPrivate && (
        <m.section className="tt-profile-block" aria-labelledby="tt-acc-posts" {...rise(2)}>
          <div className="tt-profile-sec">
            <h2 id="tt-acc-posts" className="tt-profile-h">{mine ? "Your posts" : "Posts"}</h2>
            <p>{posts.length ? `Recent from ${mine ? "you" : first}` : mine ? "Share a photo or a trip on Tribe and it shows here" : `${first} hasn't posted yet`}</p>
          </div>
          {posts.length > 0 ? (
            <PostGrid posts={posts} go={go} />
          ) : (
            <div className="tt-account-empty is-quiet">
              <Glyph name="image" size={26} />
              <p>{mine ? "Your photos and trips will line up here." : "When they share a photo or a trip, it lands here."}</p>
              {mine && <Button variant="secondary" onClick={() => go("community")}>Open Tribe</Button>}
            </div>
          )}
        </m.section>
      )}

      {signedIn && !mine && (
        <>
          <AddToTripSheet open={sheet === "trips"} onClose={() => setSheet(null)} person={person} />
          <Sheet open={sheet === "tribe"} onClose={() => setSheet(null)} title={`${first} is in your tribe`}>
            <p className="tt-account-sheet-lead">
              You can add each other to trips and see each other's tribe posts. Removing {first} keeps any trips you share.
            </p>
            <div className="tt-account-sheet-acts">
              <Button variant="primary" icon="trips" disabled={!canAdd} onClick={() => setSheet("trips")}>Add to a trip</Button>
              <Button variant="secondary" disabled={!!busy} onClick={() => onOp("remove")}>Remove from tribe</Button>
            </div>
          </Sheet>
        </>
      )}
    </section>
  );
}

function Bar({ title }) {
  return (
    <header className="tt-account-bar">
      <BackButton fallback="people" />
      <h1 className="tt-account-title">{title}</h1>
      <span />
    </header>
  );
}

function Loading() {
  return (
    <section className="tt-profile has-cover tt-account-user is-loading" aria-busy="true" aria-label="Loading profile">
      <div className="tt-account-user-ghost-cover" />
      <div className="tt-account-user-ghost-card">
        <span className="tt-account-ghost-photo" />
        <span className="tt-account-ghost-tx"><i /><i /><i /></span>
      </div>
    </section>
  );
}

function Unknown({ username }) {
  const { go } = useApp();
  return (
    <section className="tt-account">
      <Bar title={<>No one <b>here</b></>} />
      <div className="tt-account-lost">
        <span className="tt-account-lost-stamp" aria-hidden="true">
          <Glyph name="at" size={34} />
        </span>
        <h2 className="tt-account-lost-t">{username ? handle(username) : "This profile"} isn't on TripTribe</h2>
        <p>They may have changed their username, or the link has a typo. Search for them by name instead.</p>
        <Button variant="primary" icon="search2" onClick={() => go("people")}>Find people</Button>
      </div>
    </section>
  );
}

function Failed({ onRetry }) {
  return (
    <section className="tt-account">
      <Bar title={<>Profile</>} />
      <div className="tt-account-lost">
        <span className="tt-account-lost-stamp" aria-hidden="true">
          <TTIcon name="info" size={32} />
        </span>
        <h2 className="tt-account-lost-t">This profile didn't load</h2>
        <p>Check your connection and try again.</p>
        <Button variant="primary" onClick={onRetry}>Try again</Button>
      </div>
    </section>
  );
}
