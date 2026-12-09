import React, { useState, useEffect } from "react";
import { api, Modal, Field, Icon } from "./ui";
import { Calendar, isoDate, dateLabel } from "./calendar";
const kinds = [
  "Buddy",
  "Join a day",
  "Carpool",
  "Hidden gem",
  "Travel story",
  "Safety report",
];
export default function Community({
  data,
  notify,
  initial = "Udaipur",
  addPlace,
  trip,
}) {
  const [city, C] = useState(initial),
    [postDate, setPostDate] = useState(() => isoDate(new Date())),
    [posts, P] = useState([]),
    [form, F] = useState(false),
    [kind, K] = useState("Join a day"),
    [filter, Q] = useState("All"),
    [compatible, setCompatible] = useState(false),
    [busy, B] = useState(false);
  async function load() {
    P(await api("community/" + encodeURIComponent(city)));
  }
  useEffect(() => {
    let live = true;
    P([]);
    api("community/" + encodeURIComponent(city))
      .then((x) => {
        if (live) P(x);
      })
      .catch((e) => notify(e.message));
    return () => {
      live = false;
    };
  }, [city]);
  async function mutate(path, body) {
    B(true);
    try {
      await api(path, body);
      await load();
      F(false);
      return true;
    } catch (e) {
      notify(e.message);
    } finally {
      B(false);
    }
  }
  function fit(post) {
    if (!trip || post.city !== trip.city) return 0;
    const offset = (Date.parse(post.date) - Date.parse(trip.date)) / 86400000;
    if (offset < 0 || offset >= trip.duration) return 0;
    return (
      1 +
      Number(trip.interests.includes(post.interest)) +
      Number(trip.pace === post.pace)
    );
  }
  const items = posts
    .filter(
      (x) =>
        (filter === "All" || x.kind === filter) && (!compatible || fit(x) > 0),
    )
    .sort((a, b) => fit(b) - fit(a));
  return (
    <section>
      <div className="sectionhead">
        <div>
          <span className="eyebrow">
            <i /> Local connections
          </span>
          <h2>Community</h2>
        </div>
        <button className="primary" onClick={() => F(true)}>
          <Icon name="plus" /> Create post
        </button>
      </div>
      <div className="controls">
        <Field label="Destination">
          <select value={city} onChange={(e) => C(e.target.value)}>
            {Object.keys(data.cities).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Show">
          <select value={filter} onChange={(e) => Q(e.target.value)}>
            {["All", ...kinds].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </Field>
        {trip && (
          <button
            aria-pressed={compatible}
            onClick={() => setCompatible(!compatible)}
          >
            Match my trip dates
          </button>
        )}
      </div>
      {!items.length && (
        <div className="empty">
          <Icon name="people" size={32} />
          <h3>No posts here yet</h3>
          <p>
            Share a discovery, request company for a day, or offer seats on a
            route in {city}.
          </p>
        </div>
      )}
      {items.map((post) => (
        <article className="panel" key={post.id}>
          <span className="eyebrow">
            {post.kind} · {post.city}
          </span>
          <h3>{post.title}</h3>
          <p>{post.text}</p>
          <small>
            {post.host} · {post.date} · {post.review}
            {post.interest && " · " + post.interest}
            {post.pace && " · " + post.pace}
            {fit(post) > 0 && " · dates overlap"}
            {["Buddy", "Carpool", "Join a day"].includes(post.kind) &&
              " · " + post.capacity + " places"}
          </small>
          <div className="controls">
            {post.place && addPlace && post.city === initial && (
              <button onClick={() => addPlace(post.place)}>
                Add discovery to selected day
              </button>
            )}
            {post.mine ? (
              <>
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate("community/" + post.id, { op: "delete" })
                  }
                >
                  Remove post
                </button>
                {post.applicants.map((a) => (
                  <div key={a.key}>
                    {a.name} · {a.status}{" "}
                    {a.status === "Requested" &&
                      ["Accept", "Decline"].map((op) => (
                        <button
                          disabled={busy}
                          key={op}
                          onClick={() =>
                            mutate("community/" + post.id, { op, key: a.key })
                          }
                        >
                          {op}
                        </button>
                      ))}
                  </div>
                ))}
              </>
            ) : (
              <>
                {["Buddy", "Carpool", "Join a day"].includes(post.kind) && (
                  <button
                    disabled={busy || !!post.status}
                    onClick={() =>
                      mutate("community/" + post.id, { op: "request" })
                    }
                  >
                    {post.status || "Request to join"}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate("community/" + post.id, { op: "report" })
                  }
                >
                  Report
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate("community/" + post.id, { op: "block" })
                  }
                >
                  Block host
                </button>
              </>
            )}
          </div>
        </article>
      ))}
      {form && (
        <Modal title={"Post in " + city} close={() => F(false)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.target));
              mutate("community", {
                ...f,
                kind,
                city,
                capacity: Number(f.capacity || 1),
              });
            }}
          >
            <Field label="Post type">
              <select value={kind} onChange={(e) => K(e.target.value)}>
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </Field>
            <Field label="Linked place">
              <select name="place">
                <option value="">No linked place</option>
                {Object.values(data.places)
                  .filter((p) => p.city === city)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Title">
              <input name="title" maxLength="100" required />
            </Field>
            <Field
              label={
                kind === "Carpool"
                  ? "Route, vehicle, timing and shared cost"
                  : kind === "Safety report"
                    ? "Observation and supporting details"
                    : "Details, interests and meeting area"
              }
            >
              <textarea name="text" maxLength="1000" required />
            </Field>
            <div className="formgrid">
              <details className="details-box post-date">
                <summary>
                  <Icon name="calendar" />{" "}
                  {dateLabel(postDate, {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                  <Icon name="down" size={15} />
                </summary>
                <Calendar
                  label="Post date"
                  name="date"
                  value={postDate}
                  onChange={setPostDate}
                />
              </details>
              <Field label="Travel interest">
                <select name="interest">
                  {[
                    "Heritage",
                    "History",
                    "Nature",
                    "Food",
                    "Craft",
                    "Shopping",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Travel pace">
                <select name="pace">
                  {["Balanced", "Relaxed", "Packed"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Capacity">
                <input
                  name="capacity"
                  type="number"
                  min="1"
                  max="20"
                  defaultValue="1"
                  required
                />
              </Field>
            </div>
            <p className="muted">
              {kind === "Safety report"
                ? "Reports are private pending operator review."
                : "Posts are visible to other profiles on this instance. Keep private meeting details off the public board."}
            </p>
            <button disabled={busy} className="primary">
              {kind === "Safety report" ? "Submit for review" : "Publish post"}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
