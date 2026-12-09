import React, { useState } from "react";
import { api, Field, time, money } from "./ui";
export function FreeTime({ t, day, places, select, notify }) {
  const [hours, H] = useState("12:00"),
    [window, W] = useState(120),
    [options, O] = useState(null);
  const search = async (e) => {
    e.preventDefault();
    const [h, m] = hours.split(":").map(Number);
    try {
      O(
        await api(
          "trips/" +
            t.id +
            "/options?day=" +
            day +
            "&at=" +
            (h * 60 + m) +
            "&window=" +
            window,
        ),
      );
    } catch (e) {
      notify(e.message);
    }
  };
  return (
    <form className="panel" onSubmit={search}>
      <h3>What fits now?</h3>
      <div className="formgrid">
        <Field label="Local time">
          <input
            type="time"
            value={hours}
            onChange={(e) => H(e.target.value)}
            required
          />
        </Field>
        <Field label="Free minutes">
          <input
            type="number"
            min="1"
            max="720"
            value={window}
            onChange={(e) => W(e.target.value)}
            required
          />
        </Field>
      </div>
      <button>Find nearby options</button>
      {options &&
        (!options.length ? (
          <p>No visit fits this window with the return journey.</p>
        ) : (
          options.map((x) => (
            <div className="entry" key={x.place}>
              <button
                className="textlink"
                type="button"
                onClick={() => select(places[x.place])}
              >
                {places[x.place].name}
              </button>
              <small>
                {x.total} min including return · {money(x.cost)} group estimate
              </small>
            </div>
          ))
        ))}
    </form>
  );
}
export function Preferences({ t, save }) {
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        save("preference", Object.fromEntries(new FormData(e.target)));
      }}
    >
      <h3>Group preferences</h3>
      <p>
        {Object.entries(t.preferences || {})
          .map(([n, v]) => n + " · " + v.join(", "))
          .join(" / ") ||
          "Record each traveller’s main interest to help order the day."}
      </p>
      <div className="formgrid">
        <Field label="Member">
          <select name="member">
            {t.members.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </Field>
        <Field label="Interest">
          <select name="interest">
            {["Nature", "Food", "Craft", "Heritage", "History", "Shopping"].map(
              (n) => (
                <option key={n}>{n}</option>
              ),
            )}
          </select>
        </Field>
      </div>
      <div className="controls">
        <button>Save preference</button>
        <button type="button" onClick={() => save("balance")}>
          Order day by group votes and interests
        </button>
      </div>
    </form>
  );
}
