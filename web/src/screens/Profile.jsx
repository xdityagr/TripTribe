import React, { useEffect, useMemo, useRef, useState } from "react";
import { m } from "motion/react";
import { useApp } from "../app/context.js";
import { api } from "../app/api.js";
import { todayIso } from "../app/format.js";
import { BackButton } from "../app/common.jsx";
import { stagger } from "../kit/motion.js";
import { splitTrips } from "./trips/list.js";
import { daysTaken } from "./trips/year.js";
import { Passport } from "./profile/Passport";
import { TravelStyle, StylePicker } from "./profile/TravelStyle";
import { Stamps } from "./profile/Stamps";
import { Saved } from "./profile/Saved";
import { SettingsList, NameSheet, HomeSheet, LearnSheet } from "./profile/Settings";
import { passportStamps } from "./profile/stamps.js";

const SHEETS = ["name", "home", "learn", "style"];
const rise = (i) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: stagger(i), duration: 0.4, ease: [0.32, 0.72, 0, 1] },
});

// Profile: the traveller card, travel style as a stamp, passport stamps for the cities
// you've been to, what you've saved, and settings in sheets.
// section: "saved" | "stamps" | "settings" scrolls there; "name" | "home" | "learn" | "style" opens that sheet.
export default function Profile({ section }) {
  const { data, reload, go, notify } = useApp();
  const [sheet, setSheet] = useState(SHEETS.includes(section) ? section : null);
  const [busy, setBusy] = useState(false);
  const refs = { saved: useRef(null), stamps: useRef(null), settings: useRef(null) };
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

  const save = async (body, message) => {
    setBusy(true);
    try {
      await api("profile", body);
      await reload();
      setSheet(null);
      notify(message);
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tt-profile">
      <header className="tt-profile-bar">
        <BackButton fallback="home" />
        <h1 className="tt-profile-title">
          Your <b>profile</b>
        </h1>
        <span className="tt-profile-bar-gap" />
      </header>

      <m.div {...rise(0)}>
        <Passport data={data} totals={totals} onEditName={() => setSheet("name")} onEditHome={() => setSheet("home")} />
      </m.div>

      <m.section className="tt-profile-block" aria-labelledby="tt-profile-style-h" {...rise(1)}>
        <h2 id="tt-profile-style-h" className="tt-profile-h">Your travel style</h2>
        <TravelStyle style={data.style} onChange={() => setSheet("style")} />
      </m.section>

      <m.section ref={refs.stamps} className="tt-profile-block" aria-labelledby="tt-profile-stamps-h" {...rise(2)}>
        <div className="tt-profile-sec">
          <h2 id="tt-profile-stamps-h" className="tt-profile-h">Stamps</h2>
          <p>Cities you've travelled to</p>
        </div>
        <Stamps trips={trips} today={today} go={go} />
      </m.section>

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
        onSave={(name) => save({ name }, "Name saved")} />
      <HomeSheet open={sheet === "home"} onClose={() => setSheet(null)} data={data} busy={busy}
        onPick={(home) => save({ home }, `Home city set to ${home}`)} />
      <LearnSheet open={sheet === "learn"} onClose={() => setSheet(null)} data={data} busy={busy}
        onKeep={(style) => save({ style }, `Travel style set to ${style.name}`)} />
      <StylePicker open={sheet === "style"} onClose={() => setSheet(null)} current={data.style?.name} busy={busy}
        onPick={(style) => save({ style }, `Travel style set to ${style.name}`)} />
    </section>
  );
}
