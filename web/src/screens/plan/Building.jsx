import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { Button } from "../../kit/Button";
import { PhotoMelt } from "../../kit/PhotoMelt";
import { springs } from "../../kit/motion.js";
import { api } from "../../app/api.js";
import { useApp } from "../../app/context.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { dayLabel } from "../../app/format.js";
import { buildPayload, errorStep, clearDraft } from "./draft.js";
import { compactRange, tripDays } from "./dates.js";
import { whoLabel } from "./people.js";
import { checklist, dayOneRows } from "./building.js";

const MADE = "tt.plan.made";
const STEP_NAME = { where: "the city", when: "the dates", who: "who's coming", vibe: "the vibe", budget: "the budget" };
const readMade = () => {
  try {
    return JSON.parse(sessionStorage.getItem(MADE));
  } catch {
    return null;
  }
};

// Step 6: the trip is created while a checklist ticks through, then the trip opens.
export function Building({ draft, onDone, onFix }) {
  const { data, reload, notify } = useApp();
  const reduce = useReducedMotion();
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const started = useRef(false);

  const create = useCallback(async () => {
    setError(null);
    try {
      const made = readMade();
      let id = made?.draft === draft.id ? made.trip : null;
      if (!id) {
        ({ id } = await api("trips", buildPayload(draft, data)));
        try {
          sessionStorage.setItem(MADE, JSON.stringify({ draft: draft.id, trip: id }));
        } catch {}
      }
      clearDraft(sessionStorage);
      const t = await api("trips/" + id).catch(() => ({ id, days: [] }));
      setTrip(t);
    } catch (e) {
      setError(e.status ? e : Error("We couldn't reach TripTribe. Check your connection and try again."));
    }
  }, [draft, data]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    create();
  }, [create]);

  // Tick the checklist once the trip exists; then open it.
  useEffect(() => {
    if (!trip || error) return;
    if (tick < 4) {
      const t = setTimeout(() => setTick((n) => n + 1), reduce ? 120 : tick === 0 ? 500 : 650);
      return () => clearTimeout(t);
    }
    const t = setTimeout(async () => {
      await reload().catch(() => {});
      const here = location.hash === "#plan/building";
      const open = () => onDone(trip.id);
      if (here) open();
      if (draft.together || !here)
        notify(here ? "Your invite link is waiting on the People tab" : `Your ${draft.city} trip is ready`, {
          label: "Open", onPress: () => onDone(trip.id, here ? "people" : ""),
        });
    }, reduce ? 150 : 550);
    return () => clearTimeout(t);
  }, [trip, error, tick]);

  const steps = checklist(trip, draft, data);
  const rows = dayOneRows(trip, data);
  const days = tripDays(draft);
  const fix = error && errorStep(error.message);
  const line = [compactRange(draft.date, days), whoLabel(draft.group, draft.count).toLowerCase(), `${draft.pace.toLowerCase()} pace`];
  const ready = tick >= 4;

  return (
    <div className="tt-plan-build">
      <PhotoMelt src={cityPhoto(draft.city).src} position={cityPhoto(draft.city).position}>
        <div className="tt-plan-bh">
          <small className="tt-num">{line.filter(Boolean).join(" · ")}</small>
          <h1>
            {ready ? "Your trip is ready:" : "Building your"}
            <b>{draft.city} trip</b>
          </h1>
        </div>

        <div className="tt-plan-steps" aria-live="polite">
          {error ? (
            <div className="tt-plan-err" role="alert">
              <b>We couldn't build this one</b>
              <p>{error.message}</p>
              <div className="tt-plan-err-btns">
                {fix && (
                  <Button variant="primary" onClick={() => onFix(fix)}>
                    Change {STEP_NAME[fix]}
                  </Button>
                )}
                <Button variant={fix ? "secondary" : "primary"} onClick={create}>
                  Try again
                </Button>
              </div>
            </div>
          ) : (
            steps.map((s, i) => {
              const state = i < tick ? "done" : i === tick && (trip || i === 0) ? "run" : "todo";
              return (
                <div key={i} className={"tt-plan-sp is-" + state}>
                  <span className="tt-plan-sp-o">
                    <AnimatePresence>
                      {state === "done" && (
                        <m.span initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={springs.press}>
                          <TTIcon name="check" size={15} />
                        </m.span>
                      )}
                    </AnimatePresence>
                  </span>
                  <span>
                    {state === "done" ? s.done : s.run}
                    {state === "done" && s.em && <em>{" ·\u00a0" + s.em.replace(" ", "\u00a0")}</em>}
                    {state === "run" && <em>…</em>}
                  </span>
                </div>
              );
            })
          )}
        </div>

        <div className="tt-plan-dayc">
          <p className="tt-plan-dl">Day 1 · {draft.date ? dayLabel(draft.date) : ""}</p>
          {[0, 1, 2].map((i) => {
            const r = rows[i];
            const shown = r && i < tick;
            if (!r && ready) return null;
            return shown ? (
              <m.div key={"r" + i} className="tt-plan-it" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                <span className="tt-plan-th" style={{ backgroundImage: `url(${placePhoto(r.place).src})` }} />
                <span>
                  <b>{r.name}</b>
                  <small className="tt-num">{r.meta}</small>
                </span>
              </m.div>
            ) : (
              <div key={"s" + i} className="tt-plan-it is-sk" aria-hidden="true">
                <span className="tt-plan-th" />
                <span>
                  <i style={{ width: ["60%", "52%", "44%"][i] }} />
                  <i style={{ width: ["38%", "30%", "34%"][i] }} />
                </span>
              </div>
            );
          })}
        </div>
      </PhotoMelt>
    </div>
  );
}
