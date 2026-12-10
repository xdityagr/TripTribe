import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { monthGrid, moveFocus, nextRange } from "./calendar-grid.js";
import { IconButton } from "./Button";
import { springs } from "./motion.js";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const monthName = (y, m0) =>
  new Date(Date.UTC(y, m0, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const longDate = (iso) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
const monthOf = (iso) => ({ year: +iso.slice(0, 4), month0: +iso.slice(5, 7) - 1 });
const monthKey = ({ year, month0 }) => year * 12 + month0;

// Custom range calendar: Monday-first, past days disabled, holidays dotted.
export function Calendar({ value, onChange, today, month, marks = {}, maxDays = 7 }) {
  const [shown, setShown] = useState(month || monthOf(value.start || today));
  const [focus, setFocus] = useState(value.start || today);
  const [dir, setDir] = useState(0);
  const gridRef = useRef(null);
  const wantFocus = useRef(false);

  const change = (delta) => {
    const k = monthKey(shown) + delta;
    setDir(delta);
    setShown({ year: Math.floor(k / 12), month0: k % 12 });
  };
  const canGoBack = monthKey(shown) > monthKey(monthOf(today));

  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    gridRef.current?.querySelector(`[data-date="${focus}"]`)?.focus();
  }, [focus, shown]);

  const onKeyDown = (e) => {
    const from = e.target.dataset?.date || focus;
    let next = moveFocus(from, e.key);
    if (next === from) return;
    e.preventDefault();
    if (next < today) next = today;
    const target = monthOf(next);
    if (monthKey(target) !== monthKey(shown)) {
      setDir(monthKey(target) > monthKey(shown) ? 1 : -1);
      setShown(target);
    }
    wantFocus.current = true;
    setFocus(next);
  };

  const pick = (iso) => {
    setFocus(iso);
    onChange(nextRange(value, iso, maxDays));
  };

  const { start, end } = value;
  const weeks = monthGrid(shown.year, shown.month0);
  const inMonth = weeks.flat().includes(focus);
  const tabStop = inMonth ? focus : weeks.flat().find((d) => d && d >= today);

  return (
    <div className="tt-cal">
      <div className="tt-cal-head">
        <h3 className="tt-cal-title" aria-live="polite">
          {monthName(shown.year, shown.month0)}
        </h3>
        <span className="tt-cal-nav">
          <IconButton icon="chevl" label="Previous month" variant="soft" size={18} disabled={!canGoBack}
            onClick={() => change(-1)} />
          <IconButton icon="chev" label="Next month" variant="soft" size={18} onClick={() => change(1)} />
        </span>
      </div>
      <div className="tt-cal-wd" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="tt-cal-clip" ref={gridRef}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <m.div
            key={monthKey(shown)}
            className="tt-cal-grid"
            custom={dir}
            initial={{ opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -28 }}
            transition={{ duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
            onKeyDown={onKeyDown}
          >
            {weeks.flat().map((iso, i) => {
              if (!iso) return <span key={"x" + i} className="tt-cal-blank" />;
              const past = iso < today;
              const isStart = iso === start;
              const isEnd = iso === (end || null);
              const inside = start && end && iso > start && iso < end;
              const band = start && end && start !== end;
              const cls = [
                "tt-cal-d",
                past && "is-past",
                iso === today && "is-today",
                marks[iso] === "holiday" && "is-hol",
                inside && "is-in",
                isStart && band && "is-start",
                isEnd && band && "is-end",
              ].filter(Boolean).join(" ");
              const selected = isStart || isEnd;
              return (
                <button
                  key={iso}
                  type="button"
                  className={cls}
                  data-date={iso}
                  disabled={past}
                  tabIndex={iso === tabStop ? 0 : -1}
                  aria-pressed={selected || !!inside}
                  aria-label={longDate(iso) + (marks[iso] === "holiday" ? ", holiday" : "")}
                  onFocus={() => setFocus(iso)}
                  onClick={() => pick(iso)}
                >
                  {selected ? (
                    <m.span key={"sel" + iso} className="tt-cal-dot" initial={{ scale: 0.6 }} animate={{ scale: 1 }}
                      transition={springs.press}>
                      {+iso.slice(8)}
                    </m.span>
                  ) : (
                    <span>{+iso.slice(8)}</span>
                  )}
                </button>
              );
            })}
          </m.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
