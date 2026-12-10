import React, { useState } from "react";
import { m } from "motion/react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { duration } from "../../app/format.js";
import { useApiGet } from "./shell-hooks.js";
import { photoStyle } from "./plan-timeline.jsx";

// "Add a place to Day N": the places that fit the day (/radar), the easiest first.
export function AddSheet({ open, onClose, trip, day, places, run }) {
  const radar = useApiGet(open ? `trips/${trip.id}/radar?day=${day}&v=${trip.version}` : null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const local = Object.values(places).filter((p) => p.city === trip.city);
  const inDay = new Set((trip.days[day] || []).map((s) => s.id));
  const dayOf = {};
  trip.days.forEach((stops, d) => stops.forEach((s) => (dayOf[s.id] = d)));
  const fit = radar.data || {};
  const fits = local.filter((p) => p.id in fit && !inDay.has(p.id)).sort((a, b) => fit[a.id] - fit[b.id]);
  const rest = local.filter((p) => !(p.id in fit) && !inDay.has(p.id));

  const add = async (p) => {
    setBusy(p.id);
    setError("");
    const r = await run("add", { place: p.id }, { name: p.name, onError: setError });
    setBusy("");
    if (r) onClose();
  };

  const row = (p, i, ok) => (
    <m.div key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: stagger(i), duration: 0.24 }}>
      <Pressable className={"tt-trip-ap" + (ok ? "" : " is-off")} disabled={!ok || !!busy} onClick={() => add(p)}
        aria-label={ok ? `Add ${p.name} to Day ${day + 1}` : `${p.name} does not fit Day ${day + 1}`}>
        <span className="tt-trip-ap-ph" style={photoStyle(p)} aria-hidden="true" />
        <span className="tt-trip-ap-tx">
          <b>{p.name}</b>
          <span className="tt-num">{p.tag} · {duration(p.minutes)} · {p.fee ? `₹${p.fee}` : "free"}</span>
          <small className={ok ? "is-fit" : ""}>
            {ok
              ? fit[p.id] > 0 ? `Fits · ${duration(fit[p.id])} more travel` : "Fits right on your way"
              : "No room in this day's hours"}
            {dayOf[p.id] != null && ` · on Day ${dayOf[p.id] + 1}`}
          </small>
        </span>
        {ok && <span className="tt-trip-ap-add" aria-hidden="true">{busy === p.id ? <i className="tt-trip-spin" /> : <TTIcon name="plus" size={19} />}</span>}
      </Pressable>
    </m.div>
  );

  return (
    <Sheet open={open} onClose={onClose} title={`Add a place to Day ${day + 1}`}>
      {!radar.data && !radar.error && (
        <div className="tt-trip-ap-list" aria-busy="true">
          {[0, 1, 2].map((i) => <i key={i} className="tt-trip-sk tt-trip-sk-row" />)}
        </div>
      )}
      {radar.error && <p className="tt-trip-sheet-lead">{radar.error}</p>}
      {radar.data && (
        <>
          {error && <p className="tt-trip-sheet-err" role="alert">{error}</p>}
          <p className="tt-trip-sheet-lead">
            {fits.length
              ? `These fit Day ${day + 1}'s hours. The day is re-timed to make room.`
              : `Nothing else fits Day ${day + 1}'s hours. Remove a stop or try another day.`}
          </p>
          <div className="tt-trip-ap-list">{fits.map((p, i) => row(p, i, true))}</div>
          {rest.length > 0 && (
            <>
              <h3 className="tt-trip-sheet-h">Won't fit Day {day + 1}</h3>
              <div className="tt-trip-ap-list">{rest.map((p, i) => row(p, i + fits.length, false))}</div>
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
