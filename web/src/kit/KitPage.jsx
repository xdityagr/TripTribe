import React, { useState } from "react";
import { SYMBOLS } from "./icon-data.js";
import { TTIcon } from "./icons";
import { Button, IconButton } from "./Button";
import { Chip } from "./Chip";
import { Segmented } from "./Segmented";
import { Stepper } from "./Stepper";
import { Calendar } from "./Calendar";
import { nightsBetween } from "./calendar-grid.js";
import { Sheet } from "./Sheet";
import { Toast } from "./Toast";
import { PhotoMelt } from "./PhotoMelt";

// Living style guide at #kit. Not linked from the app.
const SWATCHES = [
  ["ink", "#121317"], ["ink-2", "#4d5260"], ["mute", "#8f95a1"], ["line", "#e3e5e9"],
  ["coral", "#ff6a3d"], ["coral-text", "#e2552a"], ["green", "#2e9c6a"], ["surface-2", "#f4f5f7"],
];
const INTERESTS = [["Heritage", "fort"], ["Food", "bowl"], ["Nature", "leaf"], ["Craft", "pot"], ["Lakes", "wave"]];
const TABS = ["Plan", "Today", "Money", "People", "Journal"].map((x) => ({ value: x, label: x }));
const PACES = ["Easy", "Balanced", "Packed"].map((x) => ({ value: x, label: x }));

function Section({ name, title, children }) {
  return (
    <section className="tt-kit-sec" data-kit={name}>
      <h2 className="tt-kicker tt-mute">{title}</h2>
      {children}
    </section>
  );
}

export function KitPage() {
  const [picked, setPicked] = useState(["Heritage", "Food"]);
  const [tab, setTab] = useState("Plan");
  const [pace, setPace] = useState("Balanced");
  const [people, setPeople] = useState(4);
  const [dates, setDates] = useState({ start: null, end: null });
  const [sheet, setSheet] = useState(false);
  const [toast, setToast] = useState("");
  const nights = dates.start && dates.end ? nightsBetween(dates.start, dates.end) : null;
  const readout = !dates.start
    ? "Pick your dates"
    : nights === null
      ? "Now pick the last day"
      : nights === 0
        ? "Day trip"
        : nights + (nights === 1 ? " night" : " nights");
  const toggle = (x) => setPicked((p) => (p.includes(x) ? p.filter((y) => y !== x) : [...p, x]));
  return (
    <div className="tt tt-kit">
      <header className="tt-kit-head">
        <p className="tt-kicker tt-mute">TripTribe design system</p>
        <h1 className="tt-kit-h1">
          The <b>kit</b>
        </h1>
      </header>

      <Section name="type" title="Type">
        <p className="tt-kicker">Heritage · Udaipur</p>
        <h1 className="tt-kit-h1">
          Where to <b>next?</b>
        </h1>
        <p className="tt-serif tt-kit-display">City Palace</p>
        <p className="tt-serif tt-kit-display tt-num">₹14,320</p>
        <p>Body text sits at 15.5px. A palace that keeps climbing, floor after floor.</p>
        <p className="tt-mute tt-kit-meta">Meta · 1 h 40 m · ₹350</p>
      </Section>

      <Section name="colours" title="Colours">
        <div className="tt-kit-swatches">
          {SWATCHES.map(([n, c]) => (
            <div key={n}>
              <i style={{ background: c }} />
              <span>{n}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section name="icons" title={`Icons · ${Object.keys(SYMBOLS).length}`}>
        <div className="tt-kit-icons">
          {Object.keys(SYMBOLS).map((n) => (
            <div key={n}>
              <TTIcon name={n} size={24} />
              <span>{n}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section name="buttons" title="Buttons">
        <div className="tt-kit-row tt-kit-wrap">
          <Button icon="ticket2">Book tickets</Button>
          <Button variant="secondary" icon="bellr">Remind</Button>
          <IconButton icon="share" label="Share" variant="soft" />
          <IconButton icon="more" label="More" variant="soft" />
        </div>
        <Button variant="cta" icon="arrow">Continue · 2 nights</Button>
        <div className="tt-kit-photo" style={{ backgroundImage: "url(/photos/udaipur-800.webp)" }}>
          <div className="tt-kit-row">
            <IconButton icon="chevl" label="Back" variant="glass-photo" />
            <IconButton icon="heart" label="Save" variant="glass-photo" />
            <Button variant="glass" icon="play">Listen</Button>
          </div>
        </div>
      </Section>

      <Section name="chips" title="Chips">
        <div className="tt-kit-row tt-kit-wrap">
          {INTERESTS.map(([x, icon]) => (
            <Chip key={x} icon={icon} selected={picked.includes(x)} onToggle={() => toggle(x)}>
              {x}
            </Chip>
          ))}
        </div>
        <div className="tt-kit-photo" style={{ backgroundImage: "url(/photos/udaipur-800.webp)" }}>
          <div className="tt-kit-row tt-kit-wrap">
            <Chip onPhoto icon="bed">Stay ₹9.6k</Chip>
            <Chip onPhoto icon="bowl">Food ₹3.2k</Chip>
            <Chip onPhoto selected>Selected</Chip>
          </div>
        </div>
      </Section>

      <Section name="segmented" title="Segmented switch">
        <div className="tt-kit-photo" style={{ backgroundImage: "url(/photos/udaipur-800.webp)" }}>
          <Segmented label="Trip sections" options={TABS} value={tab} onChange={setTab} variant="glass" />
        </div>
        <Segmented label="Pace" options={PACES} value={pace} onChange={setPace} variant="light" />
      </Section>

      <Section name="stepper" title="Stepper">
        <div className="tt-kit-row">
          <span className="tt-kit-label">
            <b>How many?</b>
            <span className="tt-mute">Including you</span>
          </span>
          <Stepper label="Travellers" value={people} min={1} max={15} onChange={setPeople} />
        </div>
      </Section>

      <Section name="calendar" title="Calendar">
        <Calendar value={dates} onChange={setDates} today="2026-12-10" month={{ year: 2026, month0: 11 }}
          marks={{ "2026-12-25": "holiday" }} />
        <p className="tt-cal-note"><i />Holidays are marked, so long weekends stand out</p>
        <Button variant="cta" icon="arrow" disabled={!dates.end}>Continue · {readout}</Button>
      </Section>

      <Section name="melt" title="Photo melt">
        <PhotoMelt src="/photos/udaipur.webp" height={520} className="tt-kit-bleed">
          <div className="tt-kit-melt-text">
            <p className="tt-kicker">Kit</p>
            <p className="tt-serif tt-kit-display">Photo melt</p>
          </div>
        </PhotoMelt>
        <p className="tt-mute">The photo blurs and eases into the white page, with no visible band.</p>
      </Section>

      <Section name="sheet" title="Sheet and toast">
        <div className="tt-kit-row tt-kit-wrap">
          <Button variant="secondary" icon="plus" data-kit="open-sheet" onClick={() => setSheet(true)}>Open a sheet</Button>
          <Button variant="secondary" icon="check" data-kit="show-toast"
            onClick={() => setToast("Gangaur Ghat removed from Day 1")}>Show a toast</Button>
        </div>
      </Section>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Lake-view dinner">
        <p className="tt-mute">Drag the handle down, tap outside, or press Escape to close.</p>
        <div className="tt-kit-row" style={{ marginTop: 18 }}>
          <span className="tt-kit-label"><b>Split between</b><span className="tt-mute">Everyone on the trip</span></span>
          <Stepper label="People" value={people} min={1} max={15} onChange={setPeople} />
        </div>
        <div style={{ marginTop: 22 }}>
          <Button variant="cta" icon="check" onClick={() => setSheet(false)}>Add ₹3,200</Button>
        </div>
      </Sheet>
      <Toast message={toast} onClose={() => setToast("")}
        action={{ label: "Undo", onPress: () => setToast("") }} />
    </div>
  );
}
