import React, { useState } from "react";
import { Icon } from "./ui";
export function isoDate(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function plusDays(date, days) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + days);
  return isoDate(d);
}
export function dateLabel(date, options = { day: "numeric", month: "short" }) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-IN", options);
}
export function Calendar({
  value,
  onChange,
  duration = 1,
  label = "Start date",
  name,
}) {
  const [page, setPage] = useState(
    () => new Date((value || isoDate(new Date())) + "T12:00:00"),
  );
  const year = page.getFullYear(),
    month = page.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7,
    days = new Date(year, month + 1, 0).getDate();
  const end = value && plusDays(value, duration - 1);
  const turn = (n) => setPage(new Date(year, month + n, 1));
  return (
    <section className="tt-calendar" aria-label={label}>
      {name && <input type="hidden" name={name} value={value || ""} />}
      <div className="cal-head">
        <strong aria-live="polite">
          {page.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
        </strong>
        <span>
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => turn(-1)}
          >
            <Icon name="left" />
          </button>
          <button type="button" aria-label="Next month" onClick={() => turn(1)}>
            <Icon name="chevron" />
          </button>
        </span>
      </div>
      <div className="cal-grid">
        {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => (
          <small key={x}>{x}</small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <i key={"blank" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const dt = isoDate(new Date(year, month, i + 1));
          return (
            <button
              key={dt}
              type="button"
              aria-label={dateLabel(dt, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              aria-pressed={dt === value}
              className={
                dt === value
                  ? "start"
                  : dt > value && dt <= end
                    ? "in-range"
                    : ""
              }
              onClick={() => onChange(dt)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </section>
  );
}
