import React from "react";
import { m } from "motion/react";
import { rampGradient } from "../../kit/melt.js";
import { IconButton, Button } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { Segmented } from "../../kit/Segmented";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { Faces } from "../../app/common.jsx";
import { useApp } from "../../app/context.js";
import { cityPhoto } from "../../app/photos.js";
import { addDays, dayLabel } from "../../app/format.js";
import { stagger } from "../../kit/motion.js";

export const TABS = [
  { value: "plan", label: "Plan" },
  { value: "today", label: "Today" },
  { value: "money", label: "Money" },
  { value: "people", label: "People" },
  { value: "journal", label: "Journal" },
];

// Instrument Serif has no ₹, so the sign is set in the sans next to a serif figure.
export function Rs({ value }) {
  return (
    <>
      <span className="tt-trip-rs">₹</span>
      {Math.round(value || 0).toLocaleString("en-IN")}
    </>
  );
}

// "Fri 25 – Sun 27 Dec", "Wed 30 Dec – Fri 1 Jan", "Fri 25 Dec"
export function tripDates(trip) {
  const start = trip.date, n = Math.max(1, trip.duration || trip.days?.length || 1);
  if (n === 1) return dayLabel(start);
  const end = addDays(start, n - 1);
  const head = start.slice(0, 7) === end.slice(0, 7) ? dayLabel(start).replace(/ \S+$/, "") : dayLabel(start);
  return `${head} – ${dayLabel(end)}`;
}

// The photo melt behind the trip header, tuned per header (the recipe from the mockup CSS,
// shifted up because the real app has no status bar row).
const MELTS = {
  full: { h: 520, soft: [114, 374], wash: [153, 459] },
  compact: { h: 625, soft: [118, 378], wash: [287, 573] },
};
export function TripMelt({ src, variant = "full", position = "58% 30%", children }) {
  const v = MELTS[variant];
  const photo = { backgroundImage: `url(${src})`, backgroundPosition: position };
  const soft = rampGradient("0,0,0", ...v.soft);
  return (
    <div className="tt-trip-melt">
      <div className="tt-trip-melt-bg" style={{ height: v.h }} aria-hidden="true">
        <i className="tt-trip-melt-photo" style={photo} />
        <i className="tt-trip-melt-photo tt-trip-melt-soft" style={{ ...photo, WebkitMaskImage: soft, maskImage: soft }} />
        <b className="tt-trip-melt-scrim" />
        <b className="tt-trip-melt-wash" style={{ background: rampGradient("var(--tt-surface-rgb)", ...v.wash) }} />
      </div>
      <div className="tt-trip-melt-content">{children}</div>
    </div>
  );
}

function Tabs({ tab, onTab, light }) {
  return (
    <div className="tt-trip-tabs">
      <Segmented label="Trip sections" options={TABS} value={tab} onChange={onTab} variant={light ? "light" : "glass"} />
    </div>
  );
}

// Plan, People, Journal: the big serif city over the photo.
export function FullHeader({ trip, tab, onTab, onMore, onShare }) {
  return (
    <header className="tt-trip-head">
      <div className="tt-trip-bar">
        <BackGlass />
        <span className="tt-trip-bar-sp" />
        {onShare && <IconButton icon="share" label="Invite someone to plan" variant="glass-photo" size={21} onClick={onShare} />}
        <IconButton icon="more" label="More for this trip" variant="glass-photo" size={22} onClick={onMore} />
      </div>
      <div className="tt-trip-title">
        <p className="tt-trip-dates">
          <span className="tt-num">{tripDates(trip)}</span>
          <Faces names={trip.members || []} max={4} size={27} className="tt-trip-faces" />
        </p>
        <h1 className="tt-trip-city">{trip.city}</h1>
      </div>
      <Tabs tab={tab} onTab={onTab} />
    </header>
  );
}

// Money: a compact bar over the tall photo; the tab's own hero sits on the photo below.
export function CompactHeader({ trip, tab, onTab, onMore }) {
  return (
    <header className="tt-trip-head is-compact">
      <div className="tt-trip-bar">
        <BackGlass />
        <span className="tt-trip-bar-title is-photo">{trip.city}</span>
        <IconButton icon="more" label="More for this trip" variant="glass-photo" size={22} onClick={onMore} />
      </div>
      <Tabs tab={tab} onTab={onTab} />
    </header>
  );
}

// Today: a light bar with the live day pill.
export function LightHeader({ trip, tab, onTab, pill }) {
  const { back } = useApp();
  return (
    <header className="tt-trip-head is-light">
      <div className="tt-trip-bar">
        <IconButton icon="chevl" label="Back" variant="soft" size={21} onClick={() => back("trips")} />
        <span className="tt-trip-bar-title">{trip.city}</span>
        {pill}
      </div>
      <Tabs tab={tab} onTab={onTab} light />
    </header>
  );
}

function BackGlass() {
  const { back } = useApp();
  return <IconButton icon="chevl" label="Back" variant="glass-photo" size={21} onClick={() => back("trips")} />;
}

// "Day 1 of 3": live (pulsing coral dot) on the road, else the day being previewed.
export function DayPill({ index, total, live }) {
  return (
    <span className={"tt-trip-pill" + (live ? " is-live" : "")}>
      {live ? <i className="tt-trip-pill-dot" aria-hidden="true" /> : <TTIcon name="cal" size={15} />}
      <span className="tt-num">Day {index + 1} of {total}</span>
    </span>
  );
}

// A row in one of the trip's sheets: plain icon, title, an optional line under it.
export function SheetRow({ icon, title, sub, onClick, disabled, danger, i = 0, trailing, iconClass = "", lead }) {
  return (
    <m.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.22 }}>
      <Pressable className={"tt-trip-row" + (danger ? " is-danger" : "")} disabled={disabled} onClick={onClick}>
        {lead || <TTIcon name={icon} size={22} className={"tt-trip-row-ic " + iconClass} />}
        <span className="tt-trip-row-tx">
          <b>{title}</b>
          {sub && <small>{sub}</small>}
        </span>
        {trailing === undefined ? <TTIcon name="chev" size={18} className="tt-trip-row-chev" /> : trailing}
      </Pressable>
    </m.div>
  );
}

export function MoreSheet({ open, onClose, trip, go }) {
  const to = (tab) => () => {
    onClose();
    go(`trip/${trip.id}/${tab}`);
  };
  // The Tribe opens its composer with this trip attached. Only the organiser can post a trip there.
  const toTribe = () => {
    onClose();
    try {
      sessionStorage.setItem("tt.tribe.share", JSON.stringify({ trip: trip.id }));
    } catch {}
    go("community");
  };
  const first = trip.owner ? 1 : 0; // where the rows after "Share to Tribe" start, for their stagger
  return (
    <Sheet open={open} onClose={onClose} title={`Your ${trip.city} trip`}>
      <div className="tt-trip-rows">
        {trip.owner && (
          <SheetRow i={0} icon="tribe" title="Share to Tribe" sub="Post the plan for travellers to see and copy" onClick={toTribe} />
        )}
        <SheetRow i={first} icon="share" title="Share story" sub="Turn the trip into a story to send" onClick={to("journal")} />
        <SheetRow i={first + 1} icon="scroll" title="Export" sub="Keep the itinerary offline" onClick={to("journal")} />
        <SheetRow i={first + 2} icon="link" title="Invite" sub="Plan together with a link" onClick={to("people")} />
      </div>
    </Sheet>
  );
}

// While the trip loads: the city photo if Home already knows it, and soft placeholders.
export function TripSkeleton({ city, tab }) {
  const src = city ? cityPhoto(city).src : null;
  return (
    <div className="tt-trip" aria-busy="true" aria-label="Opening your trip">
      {tab === "today" ? (
        <div className="tt-trip-head is-light">
          <div className="tt-trip-bar"><i className="tt-trip-sk tt-trip-sk-round" /><span className="tt-trip-bar-sp" /></div>
          <i className="tt-trip-sk tt-trip-sk-tabs" />
          <div className="tt-trip-g">
            <i className="tt-trip-sk tt-trip-sk-line" style={{ width: "40%", marginTop: 30 }} />
            <i className="tt-trip-sk tt-trip-sk-h1" />
            <i className="tt-trip-sk tt-trip-sk-card" />
          </div>
        </div>
      ) : (
        <TripMelt src={src || cityPhoto().src} variant="full">
          <div className="tt-trip-head">
            <div className="tt-trip-bar"><i className="tt-trip-sk tt-trip-sk-round is-photo" /></div>
            <div className="tt-trip-title">
              <p className="tt-trip-dates"><i className="tt-trip-sk is-photo" style={{ width: 130, height: 14 }} /></p>
              <h1 className="tt-trip-city">{city || " "}</h1>
            </div>
            <i className="tt-trip-sk tt-trip-sk-tabs is-photo" />
          </div>
          <div className="tt-trip-days">
            {[0, 1, 2].map((i) => <i key={i} className="tt-trip-sk tt-trip-sk-day" />)}
          </div>
          <div className="tt-trip-g">
            {[0, 1, 2].map((i) => <i key={i} className="tt-trip-sk tt-trip-sk-stop" />)}
          </div>
        </TripMelt>
      )}
    </div>
  );
}

export function TripError({ message }) {
  const { go } = useApp();
  return (
    <m.div className="tt-trip-error" role="alert" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <span className="tt-trip-error-stub" aria-hidden="true"><TTIcon name="ticket2" size={30} /></span>
      <h1>This trip isn't available <b>in this browser.</b></h1>
      <p>
        Trips live in the browser that planned them, or one that joined with an invite link. Ask the organiser
        for a fresh link to join.
      </p>
      {message && !/unavailable/i.test(message) && <p className="tt-trip-error-why">{message}</p>}
      <div className="tt-trip-error-btns">
        <Button variant="cta" icon="home" onClick={() => go("home")}>Go home</Button>
        <Button variant="secondary" icon="trips" onClick={() => go("trips")}>See your trips</Button>
      </div>
    </m.div>
  );
}
