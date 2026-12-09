import React, { useEffect, useRef, useState } from "react";
import { api, Icon, photo, time, money } from "./ui";
import { Calendar, dateLabel, isoDate, plusDays } from "./calendar";
export const cities = [
  "Udaipur",
  "Kochi",
  "Jaipur",
  "Panaji",
  "Mysuru",
  "Delhi",
];
const interests = {
  Heritage: "palace",
  Nature: "leaf",
  Food: "food",
  History: "clock",
  Craft: "craft",
  Shopping: "bag",
};
const stages = ["Destination", "Dates & people", "Travel style"];
const range = (a, b, step) =>
  Array.from(
    { length: Math.floor((b - a) / step) + 1 },
    (_, i) => a + i * step,
  );
function defaults(city, data) {
  return {
    city,
    date: isoDate(new Date()),
    duration: 2,
    members: [data.name],
    group: "Friends",
    mode: "Auto",
    pace: data.dna.pace || "Balanced",
    interests: data.dna.interests || ["Heritage", "Food"],
    budget: 12000,
    start: 540,
    end: 1080,
    origin_id: "",
    title: "",
  };
}
function Stepper({ value, onChange, min = 1, max = 7, label }) {
  return (
    <div className="counter">
      <button
        type="button"
        aria-label={"Decrease " + label}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Icon name="minus" size={16} />
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label={"Increase " + label}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}
function Choices({ label, options, value, onChange }) {
  return (
    <fieldset className="choice-set">
      <legend>{label}</legend>
      <div className="pick-row">
        {options.map(([v, icon]) => (
          <button
            type="button"
            key={v}
            aria-pressed={
              Array.isArray(value) ? value.includes(v) : v === value
            }
            onClick={() => onChange(v)}
          >
            {icon && <Icon name={icon} size={17} />} {v}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
function Drop({ label, options, value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="customdrop">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          <small>{label}</small>
          {options.find((x) => x[0] === value)?.[1]}
        </span>
        <Icon name="down" />
      </button>
      {open && (
        <div className="drop-options" role="group" aria-label={label}>
          {options.map(([v, name]) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === value}
              onClick={() => {
                onChange(v);
                setOpen(false);
              }}
            >
              {name}
              {v === value && <Icon name="check" size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function Journey({ data, initial, step, go, created }) {
  const key = "triptribe.plan.v2." + initial;
  const [f, setF] = useState(() => {
    try {
      return {
        ...defaults(initial, data),
        ...JSON.parse(sessionStorage.getItem(key) || "{}"),
      };
    } catch {
      return defaults(initial, data);
    }
  });
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const heading = useRef(null);
  const edit = (changes) => {
    setError("");
    setF((prev) => ({ ...prev, ...changes }));
  };
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(f));
    } catch {}
  }, [key, f]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);
  const next = (n) => go("plan/" + initial + "/" + n);
  function valid() {
    const names = f.members.map((s) => s.trim());
    if (names.some((s) => !s) || new Set(names).size !== names.length)
      return "Give each traveller a distinct name.";
    if (f.end < f.start + 60)
      return "Leave at least an hour between departure and return.";
    return "";
  }
  async function advance(e) {
    e.preventDefault();
    const problem = step >= 2 ? valid() : "";
    if (problem) {
      setError(problem);
      if (step === 3 && problem.includes("name")) next(2);
      return;
    }
    if (step < 3) {
      next(step + 1);
      return;
    }
    setBusy(true);
    try {
      const { id } = await api("trips", {
        ...f,
        budget: Number(f.budget),
        members: f.members.map((s) => s.trim()),
      });
      sessionStorage.removeItem(key);
      await created(id);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const count = Object.values(data.places).filter(
    (p) => p.city === f.city,
  ).length;
  return (
    <section className="journey">
      <button
        className="backlink"
        onClick={() => (step === 1 ? go("home") : next(step - 1))}
      >
        <Icon name="back" size={16} />
        {step === 1 ? "Explore" : "Previous step"}
      </button>
      <div className="journey-grid">
        <form className="journey-form" onSubmit={advance}>
          <div className="progress-ribbon" aria-label="Planning steps">
            {stages.map((name, i) => (
              <button
                key={name}
                type="button"
                disabled={i + 1 > step}
                aria-current={i + 1 === step ? "step" : undefined}
                onClick={() => next(i + 1)}
              >
                <span>
                  {i + 1 < step ? <Icon name="check" size={13} /> : i + 1}
                </span>
                {name}
              </button>
            ))}
          </div>
          <div key={step} className="stage">
            <h1 ref={heading} tabIndex="-1">
              {
                ["Where to?", "When are you going?", "Make it your trip."][
                  step - 1
                ]
              }
            </h1>
            {step === 1 && (
              <>
                <p className="stage-intro">
                  Choose a destination for your itinerary.
                </p>
                <div className="city-picks">
                  {cities.map((c) => (
                    <button
                      type="button"
                      key={c}
                      aria-pressed={f.city === c}
                      onClick={() => edit({ city: c, origin_id: "" })}
                    >
                      <img src={photo(c)} alt="" />
                      <span>
                        <strong>{c}</strong>
                        <small>{data.cities[c][0]}</small>
                      </span>
                      <i>{f.city === c && <Icon name="check" size={14} />}</i>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <div className="row-label">
                  <span>
                    <Icon name="calendar" /> Trip length
                  </span>
                  <Stepper
                    value={f.duration}
                    onChange={(duration) => edit({ duration })}
                    label="days"
                  />
                </div>
                <Calendar
                  value={f.date}
                  duration={f.duration}
                  onChange={(date) => edit({ date })}
                />
                <p className="date-readout">
                  <Icon name="calendar" size={16} />
                  {dateLabel(f.date)} –{" "}
                  {dateLabel(plusDays(f.date, f.duration - 1))} · {f.duration}{" "}
                  {f.duration === 1 ? "day" : "days"}
                </p>
                <Choices
                  label="Who's coming?"
                  value={f.group}
                  options={[
                    ["Solo", "user"],
                    ["Couple", "heart"],
                    ["Friends", "people"],
                    ["Family", "people"],
                    ["Group", "bag"],
                  ]}
                  onChange={(group) => edit({ group })}
                />
                <div className="row-label">
                  <span>
                    <Icon name="people" /> Travellers
                  </span>
                  <Stepper
                    value={f.members.length}
                    max={15}
                    label="travellers"
                    onChange={(n) =>
                      edit({
                        members:
                          n < f.members.length
                            ? f.members.slice(0, n)
                            : [...f.members, "Traveller " + n],
                      })
                    }
                  />
                </div>
                <div className="member-fields">
                  {f.members.map((name, i) => (
                    <label key={i}>
                      <Icon name="user" size={16} />
                      <input
                        aria-label={"Traveller " + (i + 1) + " name"}
                        value={name}
                        maxLength={40}
                        required
                        onChange={(e) =>
                          edit({
                            members: f.members.map((v, j) =>
                              j === i ? e.target.value : v,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <Choices
                  label="What do you want to explore?"
                  options={Object.entries(interests)}
                  value={f.interests}
                  onChange={(v) =>
                    edit({
                      interests: f.interests.includes(v)
                        ? f.interests.filter((x) => x !== v)
                        : [...f.interests, v],
                    })
                  }
                />
                <Choices
                  label="Daily pace"
                  options={[
                    ["Relaxed", "leaf"],
                    ["Balanced", "sun"],
                    ["Packed", "spark"],
                  ]}
                  value={f.pace}
                  onChange={(pace) => edit({ pace })}
                />
                <Choices
                  label="Getting around"
                  options={data.modes.map((m) => [
                    m,
                    m === "Walk"
                      ? "walk"
                      : m === "Bus / metro"
                        ? "train"
                        : "car",
                  ])}
                  value={f.mode}
                  onChange={(mode) => edit({ mode })}
                />
                <label className="budget-field">
                  <span>
                    <Icon name="wallet" /> Group budget
                  </span>
                  <div>
                    <b>₹</b>
                    <input
                      aria-label="Group budget in rupees"
                      type="number"
                      min="1"
                      max="10000000"
                      step="1"
                      value={f.budget}
                      required
                      onChange={(e) => edit({ budget: e.target.value })}
                    />
                  </div>
                </label>
                <details className="details-box">
                  <summary>
                    <Icon name="sliders" /> Fine-tune your itinerary{" "}
                    <Icon name="down" size={15} />
                  </summary>
                  <label className="field">
                    <span>Trip name</span>
                    <input
                      placeholder={f.city + " journal"}
                      value={f.title}
                      maxLength={90}
                      onChange={(e) => edit({ title: e.target.value })}
                    />
                  </label>
                  <Drop
                    label="Start and return point"
                    value={f.origin_id}
                    onChange={(origin_id) => edit({ origin_id })}
                    options={[
                      ["", "City centre"],
                      ...Object.values(data.places)
                        .filter((p) => p.city === f.city)
                        .map((p) => [p.id, p.name]),
                    ]}
                  />
                  <div className="formgrid">
                    <Drop
                      label="Leave at"
                      value={f.start}
                      options={range(360, 1080, 15).map((n) => [n, time(n)])}
                      onChange={(start) =>
                        edit({ start, end: Math.max(start + 60, f.end) })
                      }
                    />
                    <Drop
                      label="Return by"
                      value={f.end}
                      options={range(f.start + 60, 1380, 15).map((n) => [
                        n,
                        time(n),
                      ])}
                      onChange={(end) => edit({ end })}
                    />
                  </div>
                </details>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="journey-controls">
            <span>Step {step} of 3</span>
            <button type="submit" disabled={busy} className="inkbtn">
              {busy
                ? "Building itinerary…"
                : step === 3
                  ? "Build my itinerary"
                  : "Continue"}{" "}
              <Icon name="arrow" />
            </button>
          </div>
        </form>
        <aside className="trip-preview">
          <div
            className="preview-scene"
            style={{ backgroundImage: "url(" + photo(f.city) + ")" }}
          >
            <span className="geo">
              <Icon name="pin" size={15} />
              {data.cities[f.city][0]}
            </span>
            <h2>{f.city}</h2>
          </div>
          <div className="preview-body">
            <h3>Your trip at a glance</h3>
            {data.places[f.origin_id] && (
              <p>
                <Icon name="pin" />
                Starting at {data.places[f.origin_id].name}
              </p>
            )}
            <p>
              <Icon name="calendar" />
              {dateLabel(f.date)} –{" "}
              {dateLabel(plusDays(f.date, f.duration - 1))} · {f.duration} days
            </p>
            <p>
              <Icon name="people" />
              {f.members.length}{" "}
              {f.members.length === 1 ? "traveller" : "travellers"} · {f.pace}{" "}
              pace
            </p>
            <p>
              <Icon name="wallet" />
              {money(Number(f.budget) || 0)} group budget
            </p>
            <small>{count} places in the destination guide</small>
          </div>
        </aside>
      </div>
    </section>
  );
}
