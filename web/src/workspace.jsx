import { FreeTime, Preferences } from "./planning";
import React, { useEffect, useState } from "react";
import {
  api,
  Field,
  Modal,
  Icon,
  money,
  time,
  photo,
  dayDate,
  readAloud,
  download,
} from "./ui";
import Community from "./community";
const tabs = ["Itinerary", "Today", "Discover", "Money", "People", "Journal"];
function MapView({ stops, places, select, city }) {
  const list = stops.map((s) => places[s.id]);
  if (!list.length) return null;
  const lats = list.map((p) => p.lat),
    lons = list.map((p) => p.lon),
    minX = Math.min(...lons),
    minY = Math.min(...lats);
  const pts = list.map((p) => [
    35 + ((p.lon - minX) / Math.max(0.006, Math.max(...lons) - minX)) * 255,
    155 - ((p.lat - minY) / Math.max(0.006, Math.max(...lats) - minY)) * 115,
  ]);
  return (
    <div className="routemap">
      <div className="maptitle">
        <Icon name="map" /> {city} route
      </div>
      <svg
        viewBox="0 0 330 195"
        role="img"
        aria-label={
          "Schematic route connecting " + list.map((x) => x.name).join(", ")
        }
      >
        <polyline
          fill="none"
          stroke="#976149"
          strokeWidth="2.5"
          strokeDasharray="5 3"
          points={pts.map((p) => p.join(",")).join(" ")}
        />
        {pts.map(([x, y], i) => (
          <g key={list[i].id} onClick={() => select(list[i])}>
            <circle
              cx={x}
              cy={y}
              r="12"
              fill="#26483b"
              stroke="white"
              strokeWidth="2"
            />
            <text
              x={x}
              y={y + 4}
              textAnchor="middle"
              fill="white"
              fontSize="11"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <small>Stop locations · schematic route</small>
    </div>
  );
}
function Money({ t, save }) {
  const [people, P] = useState(t.members);
  const spent = t.expenses.reduce((a, e) => a + e.paise / 100, 0);
  return (
    <div className="two">
      <article className="panel">
        <span className="eyebrow">Trip ledger</span>
        <h2>{money(spent)}</h2>
        <p>
          Recorded of {money(t.budget)} group budget · {money(t.budget - spent)}{" "}
          remaining
        </p>
        <h3>Expenses</h3>
        {!t.expenses.length && (
          <p className="muted">Your first shared expense will appear here.</p>
        )}
        {t.expenses.map((e) => (
          <div className="entry" key={e.id}>
            <b>
              {e.name} · {money(e.paise / 100)}
            </b>
            <small>
              Day {e.day + 1} · {e.category} · paid by {e.payer}
            </small>
            <small>
              {Object.entries(e.shares)
                .map(([n, x]) => n + " " + money(x / 100))
                .join(" · ")}
            </small>
          </div>
        ))}
        <h3>Suggested settlements</h3>
        {t.settlements.length ? (
          t.settlements.map((s, i) => (
            <p key={i}>
              {s.payer} <Icon name="arrow" size={14} /> {s.to} ·{" "}
              {money(s.paise / 100)}
            </p>
          ))
        ) : (
          <p>Everyone is even.</p>
        )}
      </article>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.target,
            f = Object.fromEntries(new FormData(form));
          if (
            await save("expense", {
              ...f,
              participants: people,
              paise: Math.round(Number(f.amount) * 100),
            })
          )
            form.reset();
        }}
      >
        <h3>Add an expense</h3>
        <Field label="Description">
          <input name="name" required maxLength="160" />
        </Field>
        <div className="formgrid">
          <Field label="Amount · INR">
            <input type="number" name="amount" min=".01" step=".01" required />
          </Field>
          <Field label="Paid by">
            <select name="payer">
              {t.members.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Category">
          <select name="category">
            {["Food", "Transport", "Tickets", "Stay", "Other"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <fieldset>
          <legend>Split between</legend>
          <div className="chips">
            {t.members.map((n) => (
              <button
                type="button"
                aria-pressed={people.includes(n)}
                key={n}
                onClick={() =>
                  P(
                    people.includes(n)
                      ? people.filter((x) => x !== n)
                      : [...people, n],
                  )
                }
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
        <button disabled={!people.length} className="primary">
          Save expense
        </button>
      </form>
    </div>
  );
}
function Journal({ t, save, d, places, reload }) {
  const visits = t.days.flat().filter((s) => s.status === "Visited");
  const [photos, P] = useState(false),
    [feedback, F] = useState("Comfortable");
  return (
    <div className="two">
      <article className="panel">
        <span className="eyebrow">Trip memories</span>
        <h2>{t.city} journal</h2>
        <p>
          {visits.length} places visited · {t.photos.length} photos
        </p>
        {visits.map((s, i) => (
          <div className="entry" key={i}>
            {places[s.id].name}
          </div>
        ))}
        {t.notes.map((n, i) => (
          <blockquote key={i}>
            {n.text}
            <small>Day {n.day + 1}</small>
          </blockquote>
        ))}
        <div className="gallery">
          {t.photos.map((x, i) => (
            <img key={i} src={x.src} alt={"Day " + (x.day + 1) + " memory"} />
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.target;
            if (await save("note", { text: f.elements.note.value })) f.reset();
          }}
        >
          <Field label={"Day " + (d + 1) + " note"}>
            <textarea name="note" required maxLength="1500" />
          </Field>
          <button>Add note</button>
        </form>
        <Field label="Add journal photo · up to 3 MB">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files[0];
              if (!f) return;
              if (f.size > 3000000) {
                e.target.setCustomValidity("Choose a photo smaller than 3 MB.");
                e.target.reportValidity();
                e.target.value = "";
                return;
              }
              e.target.setCustomValidity("");
              const reader = new FileReader();
              reader.onload = () => save("photo", { src: reader.result });
              reader.readAsDataURL(f);
            }}
          />
        </Field>
      </article>
      <aside>
        <div className="panel">
          <h3>Share a story</h3>
          <p>
            Share the trip title, city and visited places. Notes and spending
            stay private.
          </p>
          {t.owner && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={photos}
                  onChange={(e) => P(e.target.checked)}
                />{" "}
                Include journal photos
              </label>
              <div className="controls">
                <button onClick={() => save("share", { photos })}>
                  {t.story ? "Refresh link" : "Create story link"}
                </button>
                {t.story && (
                  <button onClick={() => save("revoke")}>Revoke</button>
                )}
              </div>
            </>
          )}
          {t.story && (
            <a href={"/#story/" + t.story} target="_blank" rel="noreferrer">
              Open shareable story <Icon name="diagonal" size={14} />
            </a>
          )}
        </div>
        <div className="panel">
          <h3>Travel DNA</h3>
          <Field label="How did this pace feel?">
            <select value={feedback} onChange={(e) => F(e.target.value)}>
              {["Comfortable", "Too rushed", "I wanted more stops"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
          <button
            onClick={async () => {
              if (await save("learn", { feedback })) await reload();
            }}
          >
            Remember for my next trip
          </button>
        </div>
      </aside>
    </div>
  );
}
export default function Workspace({ id, data, notify, reload }) {
  const [t, T] = useState(null),
    [tab, Tab] = useState("Itinerary"),
    [d, D] = useState(0),
    [detail, V] = useState(null),
    [preview, Q] = useState(null),
    [reason, R] = useState("Delay"),
    [delay, L] = useState(40),
    [forecast, W] = useState(null),
    [command, A] = useState(""),
    [answer, N] = useState(""),
    [search, H] = useState(""),
    [gems, G] = useState(false),
    [detours, setDetours] = useState({}),
    [busy, B] = useState(false);
  const places = data.places;
  useEffect(() => {
    api("trips/" + id)
      .then(T)
      .catch((e) => notify(e.message));
  }, [id]);
  useEffect(() => {
    if (tab !== "Discover" || !t) return;
    let active = true;
    api("trips/" + id + "/radar?day=" + d)
      .then((result) => {
        if (active) setDetours(result);
      })
      .catch((e) => notify(e.message));
    return () => {
      active = false;
    };
  }, [id, d, tab, t?.version]);
  async function save(op, extra = {}) {
    try {
      const v = await api("trips/" + id + "/action", {
        day: d,
        version: t.version,
        op,
        ...extra,
      });
      if (op !== "preview") {
        T(v);
        notify("Trip updated.");
      }
      return v;
    } catch (e) {
      notify(e.message);
      if (e.message.includes("Refresh")) T(await api("trips/" + id));
      return null;
    }
  }
  if (!t) return <p>Opening trip…</p>;
  const day = t.days[d],
    local = Object.values(places).filter((p) => p.city === t.city);
  const next = day.find((s) => s.status === "Planned");
  const minutes = day.reduce((a, s) => a + s.leg.minutes, 0);
  const visited = t.days.flat().filter((s) => s.status === "Visited").length;
  const left = t.days.flat().filter((s) => s.status === "Planned");
  const spent = t.expenses.reduce((a, e) => a + e.paise / 100, 0);
  const estimate = left.reduce(
    (a, s) => a + places[s.id].fee * t.members.length + s.leg.cost,
    0,
  );
  const candidates = local.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) && (!gems || p.gem),
  );
  const share = location.origin + "/#join/" + t.invite;
  async function simulate(why = reason, late = delay) {
    const v = await save("preview", {
      reason: why,
      delay: why === "Delay" ? late : 0,
    });
    if (v)
      Q({
        ...v,
        reason: why,
        delay: why === "Delay" ? late : 0,
        version: t.version,
      });
  }
  async function assist(input) {
    try {
      const result = await api("assistant", { text: input });
      if (result.intent === "Nearby gems") {
        G(true);
        Tab("Discover");
        return;
      }
      if (result.intent !== "Next stop") {
        await simulate(result.intent, result.minutes);
        return;
      }
      N(
        next
          ? "Next: " +
              places[next.id].name +
              " at " +
              time(next.arrival) +
              ". " +
              places[next.id].note
          : "All stops for this day are complete.",
      );
    } catch (e) {
      notify(e.message);
    }
  }
  const targetDate = new Date(
    new Date(t.date + "T12:00:00").getTime() + d * 86400000,
  ).toLocaleDateString("en-CA");
  const forecastIndex = forecast?.daily?.time.indexOf(targetDate) ?? -1;
  function listen() {
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) {
      notify(
        "Voice input is unavailable in this browser. Type your request below.",
      );
      return;
    }
    const r = new Speech();
    r.lang = "en-IN";
    r.onresult = (e) => {
      A(e.results[0][0].transcript);
      assist(e.results[0][0].transcript);
    };
    r.onerror = () => notify("Voice input could not hear a request.");
    r.start();
  }
  function exp() {
    download(
      t.city + "-itinerary.txt",
      [
        t.title,
        ...t.days.flatMap((day, i) => [
          "",
          "Day " + (i + 1) + " · " + dayDate(t.date, i),
          ...day.map(
            (s) =>
              time(s.arrival) +
              " — " +
              places[s.id].name +
              " · " +
              s.leg.minutes +
              " min travel · " +
              s.status,
          ),
        ]),
      ].join("\n"),
    );
  }
  return (
    <section>
      <div
        className="triphead"
        style={{
          backgroundImage:
            "linear-gradient(90deg,rgba(19,34,31,.88),rgba(19,34,31,.46)),url(" +
            photo(t.city) +
            ")",
        }}
      >
        <div>
          <span className="eyebrow">
            <i />
            {t.city} · {data.cities[t.city][0]}
          </span>
          <h1>{t.title}</h1>
          <p>
            {dayDate(t.date, 0)} – {dayDate(t.date, t.duration - 1)} ·{" "}
            {t.duration} days · {t.members.length} travellers · {t.pace}
          </p>
        </div>
        <button onClick={exp}>
          <Icon name="book" /> Save offline itinerary
        </button>
      </div>
      <div className="tabs">
        {tabs.map((x) => (
          <button key={x} aria-pressed={tab === x} onClick={() => Tab(x)}>
            <Icon
              name={
                {
                  Itinerary: "route",
                  Today: "sun",
                  Discover: "compass",
                  Money: "wallet",
                  People: "people",
                  Journal: "book",
                }[x]
              }
              size={16}
            />
            {x}
          </button>
        ))}
      </div>
      <div className="daybar">
        {t.days.map((x, i) => (
          <button
            key={i}
            aria-pressed={d === i}
            onClick={() => {
              D(i);
              N("");
            }}
          >
            Day {i + 1} <small>{dayDate(t.date, i)}</small>
          </button>
        ))}
      </div>
      {tab === "Itinerary" && (
        <div className="two wide">
          <div className="panel">
            <span className="eyebrow">
              Day {d + 1} · {t.mode}
            </span>
            <h2>On the itinerary</h2>
            {!day.length && (
              <p>This day is open. Browse Discover to add a stop.</p>
            )}
            {day.map((s, i) => (
              <article className="stop" key={s.id}>
                <span className="step">{i + 1}</span>
                <div>
                  <small>
                    {time(s.arrival)} – {time(s.end)} · {places[s.id].tag}
                  </small>
                  <button className="textlink" onClick={() => V(places[s.id])}>
                    {places[s.id].name}
                  </button>
                  <p>
                    {s.leg.km} km · {s.leg.minutes} min by{" "}
                    {t.mode.toLowerCase()} · entry est.{" "}
                    {money(places[s.id].fee)}
                  </p>
                  <div className="controls mini">
                    <button onClick={() => save("pin", { place: s.id })}>
                      {s.pinned ? "Unpin" : "Pin time"}
                    </button>
                    <button onClick={() => save("vote", { place: s.id })}>
                      Vote · {t.votes[s.id]?.length || 0}
                    </button>
                    <button
                      disabled={i === 0}
                      onClick={() => save("earlier", { place: s.id })}
                    >
                      Move earlier
                    </button>
                    <button onClick={() => save("remove", { place: s.id })}>
                      Remove
                    </button>
                    <span>{s.status}</span>
                  </div>
                </div>
              </article>
            ))}
            <button onClick={() => Tab("Discover")}>
              <Icon name="plus" /> Add a stop
            </button>
          </div>
          <aside>
            <MapView stops={day} places={places} city={t.city} select={V} />
            <div className="panel">
              <h3>Day simulation</h3>
              <p>
                {minutes} min between stops ·{" "}
                {day.reduce((a, s) => a + places[s.id].minutes, 0)} min visiting
              </p>
              <p>
                Day ends by {time(t.end)}. Hours, fees and travel times are
                planning estimates.
              </p>
              <details>
                <summary>Compare transport estimates</summary>
                {Object.entries(t.transport?.[d] || {}).map(([mode, x]) => (
                  <p key={mode}>
                    {mode} · {x.minutes} min · {money(x.cost)}
                  </p>
                ))}
              </details>
              <button onClick={() => Tab("Today")}>
                Adapt this day <Icon name="arrow" />
              </button>
            </div>
            <form
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.target;
                if (await save("booking", { text: f.elements.booking.value }))
                  f.reset();
              }}
            >
              <h3>Booking notes</h3>
              {t.bookings
                .filter((x) => x.day === d)
                .map((x, i) => (
                  <p key={i}>{x.text}</p>
                ))}
              <Field label="Reservation details">
                <input name="booking" maxLength="160" required />
              </Field>
              <button>Save note</button>
            </form>
          </aside>
        </div>
      )}
      {tab === "Today" && (
        <div className="two">
          <article className="panel">
            <span className="eyebrow">Next on your route</span>
            <h2>{next ? places[next.id].name : "Day complete"}</h2>
            {next && (
              <>
                <p>
                  {time(next.arrival)} · {places[next.id].minutes} min visit
                </p>
                <p>{places[next.id].note}</p>
                <div className="controls">
                  <button
                    className="primary"
                    onClick={() => save("visit", { place: next.id })}
                  >
                    Mark visited
                  </button>
                  <button onClick={() => save("skip", { place: next.id })}>
                    Skip
                  </button>
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.google.com/maps/dir/?api=1&destination=" +
                      places[next.id].lat +
                      "," +
                      places[next.id].lon
                    }
                  >
                    Directions <Icon name="diagonal" size={14} />
                  </a>
                </div>
              </>
            )}
            <hr />
            <h3>Adapt my day</h3>
            <div className="formgrid">
              <Field label="Scenario">
                <select value={reason} onChange={(e) => R(e.target.value)}>
                  {["Delay", "Rain", "Lower cost", "Lighter day"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              {reason === "Delay" && (
                <Field label="Minutes behind">
                  <input
                    type="number"
                    min="0"
                    max="240"
                    value={delay}
                    onChange={(e) => L(Number(e.target.value))}
                  />
                </Field>
              )}
            </div>
            <div className="controls">
              <button onClick={() => simulate()}>Preview changes</button>
              {t.undo && (
                <button onClick={() => save("undo")}>Undo change</button>
              )}
            </div>
            <hr />
            <h3>Weather</h3>
            <button
              disabled={busy}
              onClick={async () => {
                B(true);
                try {
                  W(await api("weather/" + t.city));
                } catch (e) {
                  notify(e.message);
                } finally {
                  B(false);
                }
              }}
            >
              {busy ? "Checking…" : "Check forecast"}
            </button>
            {forecast && (
              <div>
                <p>
                  {forecast.source}
                  {forecast.daily &&
                    (forecastIndex < 0
                      ? " · Selected day is outside the current forecast."
                      : " · " +
                        targetDate +
                        " · " +
                        forecast.daily.temperature_2m_max[forecastIndex] +
                        "°C · " +
                        forecast.daily.precipitation_probability_max[
                          forecastIndex
                        ] +
                        "% chance of rain")}
                </p>
                {forecastIndex >= 0 &&
                  forecast.daily.precipitation_probability_max[forecastIndex] >=
                    50 &&
                  day.some(
                    (s) => !places[s.id].indoor && s.status === "Planned",
                  ) && (
                    <button onClick={() => simulate("Rain")}>
                      Rain likely · preview indoor alternatives
                    </button>
                  )}
              </div>
            )}
          </article>
          <aside>
            <FreeTime
              key={d}
              t={t}
              day={d}
              places={places}
              select={V}
              notify={notify}
            />
            <div className="panel">
              <span className="eyebrow">Trip assistant</span>
              <h3>What should we do now?</h3>
              <p>
                Ask about your next stop, a delay, rain, a lighter day, or a
                lower budget.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  assist(command);
                }}
              >
                <Field label="Request">
                  <input
                    value={command}
                    onChange={(e) => A(e.target.value)}
                    placeholder="Make today less tiring"
                    required
                  />
                </Field>
                <div className="controls">
                  <button>Ask assistant</button>
                  <button type="button" onClick={listen}>
                    Voice input
                  </button>
                </div>
              </form>
              {answer && <p>{answer}</p>}
              <small>
                Trip-aware assistant · previews changes before applying
              </small>
            </div>
            <div className="panel">
              <h3>Budget outlook</h3>
              <p>
                {money(spent)} spent + {money(estimate)} estimated remaining
                entries and outbound transport.
              </p>
              <b>{money(t.budget - spent - estimate)} projected headroom</b>
            </div>
          </aside>
        </div>
      )}
      {tab === "Discover" && (
        <div className="panel">
          <div className="sectionhead">
            <div>
              <span className="eyebrow">Place guide</span>
              <h2>Explore {t.city}</h2>
            </div>
            <button aria-pressed={gems} onClick={() => G(!gems)}>
              Hidden gems
            </button>
          </div>
          <Field label="Find a place">
            <input
              value={search}
              onChange={(e) => H(e.target.value)}
              placeholder="Search by name"
            />
          </Field>
          <div className="guidegrid">
            {candidates.map((p) => (
              <article key={p.id}>
                <small>
                  {p.tag}
                  {p.gem ? " · Hidden gem" : ""}
                </small>
                <h3>{p.name}</h3>
                <p>{p.note}</p>
                <small>
                  {day.some((s) => s.id === p.id)
                    ? "Already on this day"
                    : p.id in detours
                      ? detours[p.id] +
                        " extra travel minutes · " +
                        p.minutes +
                        " min visit"
                      : "No verified fit in this day"}
                </small>
                <div className="controls">
                  <button onClick={() => V(p)}>Place guide</button>
                  <button
                    disabled={!(p.id in detours)}
                    onClick={() => save("add", { place: p.id })}
                  >
                    Add to day {d + 1}
                  </button>
                </div>
              </article>
            ))}
          </div>
          {!candidates.length && <p>No matching places.</p>}
        </div>
      )}
      {tab === "Money" && <Money t={t} save={save} />}
      {tab === "People" && (
        <>
          <div className="panel">
            <h3>Trip companions</h3>
            <p>{t.members.join(" · ")}</p>
            {t.owner && (
              <>
                <Field label="Invite link · gives editing access">
                  <input
                    readOnly
                    value={share}
                    onFocus={(e) => e.target.select()}
                  />
                </Field>
                <button onClick={() => save("invite")}>
                  Replace invite link
                </button>
              </>
            )}
          </div>
          <Preferences t={t} save={save} />
          <Community
            data={data}
            notify={notify}
            initial={t.city}
            trip={t}
            addPlace={(key) => save("add", { place: key })}
          />
        </>
      )}
      {tab === "Journal" && (
        <>
          <p className="muted">
            Trip score ·{" "}
            {t.score === null
              ? "Visit a stop to start"
              : t.score +
                "/100 (60% visits completed, 40% budget adherence)"}{" "}
            · {visited} of {t.days.flat().length} planned stops visited
          </p>
          <Journal t={t} save={save} d={d} places={places} reload={reload} />
        </>
      )}
      {detail && (
        <Modal title={detail.name} close={() => V(null)}>
          <p>{detail.note}</p>
          <div className="entry">
            <small>
              {detail.tag} · {detail.indoor ? "Indoor" : "Outdoor"} ·{" "}
              {detail.minutes} min
            </small>
            <b>
              {time(detail.opens)} – {time(detail.closes)} · {money(detail.fee)}{" "}
              est.
            </b>
          </div>
          <p className="muted">
            Indicative catalogue data. Confirm opening days, fees and access
            with the venue.
          </p>
          <button
            onClick={() => {
              try {
                readAloud(detail.note);
              } catch (e) {
                notify(e.message);
              }
            }}
          >
            Listen to place guide
          </button>
        </Modal>
      )}
      {preview && (
        <Modal title="Review your revised day" close={() => Q(null)}>
          <p>
            {preview.reason}
            {preview.delay ? " · " + preview.delay + " minutes" : ""}
          </p>
          {["before", "after"].map((k) => (
            <div className="entry" key={k}>
              <h3>{k === "before" ? "Current plan" : "Proposed plan"}</h3>
              {preview[k].map((s) => (
                <p key={s.id}>
                  {time(s.arrival)} · {places[s.id].name}
                  {s.pinned ? " · pinned" : ""}
                </p>
              ))}
            </div>
          ))}
          <button
            className="primary"
            onClick={async () => {
              if (
                await save("apply", {
                  reason: preview.reason,
                  delay: preview.delay,
                  version: preview.version,
                })
              )
                Q(null);
            }}
          >
            Apply changes
          </button>
        </Modal>
      )}
    </section>
  );
}
