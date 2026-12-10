import React, { useEffect, useState } from "react";
import { m } from "motion/react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { Button } from "../../kit/Button";
import { Chip } from "../../kit/Chip";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { clock } from "../../app/format.js";
import { friendlyError } from "./shell-actions.js";
import { compareDays } from "./today-words.js";

export const REASONS = [
  { value: "Delay", icon: "clock", title: "Running late", sub: "Push the rest of the day back" },
  { value: "Rain", icon: "rain", title: "It's raining", sub: "Swap outdoor stops for indoor ones" },
  { value: "Lighter day", icon: "leaf", title: "Want a lighter day", sub: "Fewer, shorter stops" },
  { value: "Lower cost", icon: "wallet", title: "Lower cost", sub: "Swap paid stops for free ones" },
];
const DELAYS = [15, 30, 45, 60, 90, 120];

// The trip assistant: say what changed, see the day before and after, then apply (with Undo).
export function ChangeDaySheet({ open, onClose, trip, day, act, run, places, preset }) {
  const [reason, setReason] = useState("Delay");
  const [delay, setDelay] = useState(30);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setReason(preset?.reason || "Delay");
    setDelay(preset?.delay || 30);
    setPreview(null);
    setError("");
  }, [open]);

  const fields = { reason, delay: reason === "Delay" ? delay : 0 };
  const look = async () => {
    setBusy(true);
    setError("");
    try {
      const p = await act("preview", { day, ...fields });
      setPreview(p);
    } catch (e) {
      setError(friendlyError(e));
    }
    setBusy(false);
  };
  const apply = async () => {
    setBusy(true);
    setError("");
    const r = await run("apply", fields, { onError: setError });
    setBusy(false);
    if (r) onClose();
  };

  const name = (s) => places[s.id]?.name || "A stop";
  const diff = preview && compareDays(preview.before, preview.after);

  return (
    <Sheet open={open} onClose={onClose} title={preview ? "Your new day" : "What changed?"}>
      {!preview ? (
        <>
          <div className="tt-today-why" role="radiogroup" aria-label="What changed">
            {REASONS.map((r, i) => (
              <m.div key={r.value} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: stagger(i), duration: 0.24 }}>
                <Pressable role="radio" aria-checked={reason === r.value}
                  className={"tt-today-why-opt" + (reason === r.value ? " is-on" : "")} onClick={() => setReason(r.value)}>
                  <TTIcon name={r.icon} size={22} />
                  <span><b>{r.title}</b><small>{r.sub}</small></span>
                  <i className="tt-today-why-dot" aria-hidden="true" />
                </Pressable>
              </m.div>
            ))}
          </div>
          {reason === "Delay" && (
            <>
              <h3 className="tt-trip-sheet-h">How late?</h3>
              <div className="tt-trip-chips">
                {DELAYS.map((n) => (
                  <Chip key={n} selected={delay === n} onToggle={() => setDelay(n)}>{n < 60 ? `${n} min` : `${n / 60} h`}</Chip>
                ))}
              </div>
            </>
          )}
          {error && <p className="tt-trip-sheet-err" role="alert">{error}</p>}
          <div className="tt-trip-sheet-cta">
            <Button variant="cta" icon="spark" disabled={busy} onClick={look}>{busy ? "Working it out…" : "See the new day"}</Button>
          </div>
        </>
      ) : (
        <>
          <p className="tt-trip-sheet-lead">{diff.summary}. Pinned stops keep their times.</p>
          <div className="tt-today-cmp">
            <div className="tt-today-cmp-col">
              <small>Your day</small>
              {preview.before.map((s) => (
                <p key={s.id} className={diff.now.has(s.id) ? "" : "is-gone"}>
                  <b className="tt-num">{clock(s.arrival)}</b><span>{name(s)}</span>
                </p>
              ))}
            </div>
            <span className="tt-today-cmp-arrow" aria-hidden="true"><TTIcon name="arrow" size={18} /></span>
            <div className="tt-today-cmp-col is-new">
              <small>New day</small>
              {preview.after.map((s) => {
                const old = diff.was.get(s.id);
                return (
                  <p key={s.id} className={!old ? "is-added" : old.arrival !== s.arrival ? "is-moved" : ""}>
                    <b className="tt-num">{clock(s.arrival)}</b><span>{name(s)}</span>
                  </p>
                );
              })}
            </div>
          </div>
          {error && <p className="tt-trip-sheet-err" role="alert">{error}</p>}
          <div className="tt-trip-sheet-cta is-two">
            <Button variant="secondary" onClick={onClose} disabled={busy}>Keep my day</Button>
            <Button variant="primary" icon="check" onClick={apply} disabled={busy}>{busy ? "Applying…" : "Apply"}</Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
