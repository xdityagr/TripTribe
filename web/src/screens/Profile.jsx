import React, { useEffect, useMemo, useRef, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { todayIso } from "../app/format.js";
import { BackButton } from "../app/common.jsx";
import { cityPhoto } from "../app/photos.js";
import { PhotoMelt } from "../kit/PhotoMelt";
import { Pressable } from "../kit/Pressable";
import { Button } from "../kit/Button";
import { stagger } from "../kit/motion.js";
import { splitTrips } from "./trips/list.js";
import { daysTaken } from "./trips/year.js";
import { cityCode } from "./trips/ticket.js";
import { Passport } from "./profile/Passport";
import { TravelStyle, StylePicker } from "./profile/TravelStyle";
import { Stamps } from "./profile/Stamps";
import { Saved } from "./profile/Saved";
import { SettingsList, NameSheet, HomeSheet, LearnSheet, PrivacySheet, SignOutSheet } from "./profile/Settings";
import { CreditsSheet } from "./profile/Credits";
import { CreateAccountCard } from "./profile/Join";
import { EditProfile } from "./profile/EditProfile";
import { passportStamps } from "./profile/stamps.js";
import { mrzLines } from "./profile/mrz.js";
import { cardStats, coverCity } from "./profile/account.js";
import { Glyph } from "./people/Glyph";
import { CodeSheet, shareProfile } from "./people/CodeSheet";
import { PostGrid } from "./people/PostGrid";
import { useLoad } from "./people/hooks.js";

const SHEETS = ["name", "home", "learn", "style", "credits", "privacy", "signout", "everywhere", "code"];
const ease = [0.32, 0.72, 0, 1];

// Profile: your cover and traveller card (photo, @username, bio, languages, trips, tribe and
// posts), travel style as a stamp, passport stamps, your posts, what you've saved, and settings.
// Guests get the same card plus a ticket that invites them to make an account.
// section: "edit" opens Edit profile; "saved" | "stamps" | "settings" scrolls there; a sheet name opens it.
export default function Profile({ section }) {
  if (section === "edit") return <EditProfile />;
  return <ProfileMain section={section} />;
}

function ProfileMain({ section }) {
  const { data, reload, go, notify } = useApp();
  const account = data.account || null;
  const me = useLoad(account?.username ? `users/${encodeURIComponent(account.username)}` : null);
  const [sheet, setSheet] = useState(SHEETS.includes(section) ? section : null);
  const [busy, setBusy] = useState(false);
  const refs = { saved: useRef(null), stamps: useRef(null), settings: useRef(null) };
  const reduce = useReducedMotion();
  const today = todayIso();
  const trips = data.trips || [];

  const totals = useMemo(() => {
    const taken = trips.filter((t) => t.date && t.date <= today);
    return {
      trips: taken.length,
      days: taken.reduce((s, t) => s + daysTaken(t, today), 0),
      cities: passportStamps(trips, today).length,
    };
  }, [trips, today]);
  const { upcoming } = useMemo(() => splitTrips(trips, today), [trips, today]);
  const suggestCity = upcoming[0]?.city || Object.keys(data.cities || {})[0];

  useEffect(() => {
    if (SHEETS.includes(section)) setSheet(section);
    const el = refs[section]?.current;
    if (!el) return;
    const id = requestAnimationFrame(() => el.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(id);
  }, [section]);

  const save = async (body, message, { close = true } = {}) => {
    setBusy(true);
    try {
      await api("profile", body);
      await reload();
      if (close) setSheet(null);
      notify(message);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  // everywhere: every session of the account ends, on other phones and browsers too.
  const signOut = async (everywhere = false) => {
    setBusy(true);
    try {
      await api("auth/signout", everywhere ? { everywhere: true } : {});
      await reload();
      setSheet(null);
      notify(everywhere ? "Signed out on every device. See you soon." : "Signed out. See you soon.");
      go("home");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  const cover = cityPhoto(coverCity(account, data));
  const code = data.home ? cityCode(data.home, data.home_cities) : "";
  const name = data.name && data.name !== "Traveller" ? data.name : account ? "Traveller" : data.name || "Traveller";
  const counts = me.data?.counts || null;
  const stats = account
    ? cardStats({ trips, counts }).map((s) => ({
        ...s,
        onPress: { trips: () => go("trips"), tribe: () => go("people/tribe"), posts: () => go(`user/${account.username}`) }[s.key],
      }))
    : [
        { key: "trips", label: "Trips", value: totals.trips, onPress: () => go("trips") },
        { key: "days", label: "Days away", value: totals.days },
        { key: "cities", label: "Cities", value: totals.cities },
      ];
  // The machine-readable lines repeat the stub's figures, so they always agree with it.
  const mrz = mrzLines({
    name, code, ...totals, year: new Date().getFullYear(),
    fields: account ? stats.map((s) => [s.value ?? 0, s.key.toUpperCase()]) : undefined,
  });
  const posts = Array.isArray(me.data?.posts) ? me.data.posts.slice(0, 9) : [];
  const person = account && { ...account, name, home: data.home };
  const rise = (i) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: stagger(i), duration: 0.42, ease },
  });

  return (
    <section className="tt-profile has-cover">
      <PhotoMelt src={cover.src} position={cover.position} height={330} className="tt-profile-cover">
        <header className="tt-profile-bar is-photo">
          <BackButton fallback="home" onPhoto />
          <h1 className="tt-profile-title">
            Your <b>profile</b>
          </h1>
          {account?.username ? (
            <Pressable className="tt-ibtn tt-ibtn-glass-photo" aria-label="Show my code" title="Show my code" onClick={() => setSheet("code")}>
              <Glyph name="qr" size={21} />
            </Pressable>
          ) : (
            <span className="tt-profile-bar-gap" />
          )}
        </header>
        <m.div className="tt-profile-card-slot" {...rise(0)}>
          <Passport
            name={name}
            username={account?.username}
            avatar={account?.avatar}
            home={data.home}
            code={code}
            bio={account?.bio}
            languages={account?.languages || []}
            label={account ? "Traveller" : "Guest traveller"}
            stats={stats}
            mrz={mrz}
            onName={account ? () => go("profile/edit") : () => setSheet("name")}
            onHome={() => setSheet("home")}
            onPhoto={account ? () => go("profile/edit") : undefined}
          />
        </m.div>
      </PhotoMelt>

      {account ? (
        <m.div className="tt-profile-acts" {...rise(1)}>
          <Button variant="primary" icon="sliders" onClick={() => go("profile/edit")}>Edit profile</Button>
          <Button variant="secondary" icon="share" disabled={!account.username}
            onClick={() => shareProfile({ username: account.username, name, mine: true, notify })}>
            Share
          </Button>
        </m.div>
      ) : (
        <m.div className="tt-profile-block is-first" {...rise(1)}>
          <CreateAccountCard city={upcoming[0]?.city || "Kochi"} onCreate={() => go("welcome")} />
        </m.div>
      )}

      <m.section className="tt-profile-block" aria-labelledby="tt-profile-style-h" {...rise(2)}>
        <h2 id="tt-profile-style-h" className="tt-profile-h">Your travel style</h2>
        <TravelStyle style={data.style} onChange={() => setSheet("style")} />
      </m.section>

      <m.section ref={refs.stamps} className="tt-profile-block" aria-labelledby="tt-profile-stamps-h" {...rise(3)}>
        <div className="tt-profile-sec">
          <h2 id="tt-profile-stamps-h" className="tt-profile-h">Stamps</h2>
          <p>Cities you've travelled to</p>
        </div>
        <Stamps trips={trips} today={today} go={go} />
      </m.section>

      {posts.length > 0 && (
        <section className="tt-profile-block" aria-labelledby="tt-profile-posts-h">
          <div className="tt-profile-sec tt-profile-sec-row">
            <span>
              <h2 id="tt-profile-posts-h" className="tt-profile-h">Your posts</h2>
              <p>What your tribe sees on your profile</p>
            </span>
            <Pressable className="tt-profile-more" onClick={() => go(`user/${account.username}`)}>See all</Pressable>
          </div>
          <PostGrid posts={posts} go={go} />
        </section>
      )}

      <section ref={refs.saved} className="tt-profile-block" aria-labelledby="tt-profile-saved-h">
        <div className="tt-profile-sec">
          <h2 id="tt-profile-saved-h" className="tt-profile-h">Saved</h2>
          <p>Cities and places you've hearted</p>
        </div>
        <Saved data={data} go={go} notify={notify} suggestCity={suggestCity} />
      </section>

      <section ref={refs.settings} className="tt-profile-block" aria-labelledby="tt-profile-settings-h">
        <h2 id="tt-profile-settings-h" className="tt-profile-h">Settings</h2>
        <SettingsList data={data} onOpen={setSheet} />
      </section>

      <NameSheet open={sheet === "name"} onClose={() => setSheet(null)} name={data.name} busy={busy}
        onSave={(n) => save({ name: n }, "Name saved")} />
      <HomeSheet open={sheet === "home"} onClose={() => setSheet(null)} data={data} busy={busy}
        onPick={(home) => save({ home }, `Home city set to ${home}`)} />
      <LearnSheet open={sheet === "learn"} onClose={() => setSheet(null)} data={data} busy={busy}
        onKeep={(style) => save({ style }, `Travel style set to ${style.name}`)} />
      <StylePicker open={sheet === "style"} onClose={() => setSheet(null)} current={data.style?.name} busy={busy}
        onPick={(style) => save({ style }, `Travel style set to ${style.name}`)} />
      <CreditsSheet open={sheet === "credits"} onClose={() => setSheet(null)} />
      {account && (
        <>
          <PrivacySheet open={sheet === "privacy"} onClose={() => setSheet(null)} data={data} busy={busy}
            onSave={(privacy) => save({ privacy }, "Privacy saved", { close: false })} />
          <SignOutSheet open={sheet === "signout"} onClose={() => setSheet(null)} busy={busy} email={account.email}
            onConfirm={() => signOut()} />
          <SignOutSheet open={sheet === "everywhere"} onClose={() => setSheet(null)} busy={busy} email={account.email}
            everywhere onConfirm={() => signOut(true)} />
          <CodeSheet open={sheet === "code"} onClose={() => setSheet(null)} person={person} />
        </>
      )}
    </section>
  );
}
