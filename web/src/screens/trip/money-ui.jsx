import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { animateValue, useReducedMotion } from "motion/react";
import { useApp } from "../../app/context.js";
import { Pressable } from "../../kit/Pressable";
import { Monogram } from "../../app/common";
import { firstName } from "../../app/format.js";
import { barcodeBars } from "./money-ledger.js";

// A serif money figure. Instrument Serif has no ₹, so the symbol is set in the sans.
export function Rupees({ paise = 0, className = "" }) {
  const r = Math.round(paise / 100);
  return (
    <span className={`tt-money-fig ${className}`.trim()}>
      {r < 0 && "−"}
      <span className="tt-money-rs">₹</span>
      {Math.abs(r).toLocaleString("en-IN")}
    </span>
  );
}

// Counts a figure up to its new value (from 0 on first show). Instant under reduced motion.
export function useCountUp(target, duration = 0.7) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? target : 0);
  const from = useRef(reduce ? target : 0);
  useEffect(() => {
    if (reduce || from.current === target) {
      from.current = target;
      setShown(target);
      return;
    }
    const ctl = animateValue({
      keyframes: [from.current, target],
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    return () => ctl.stop();
  }, [target, reduce]);
  return shown;
}

export function Barcode({ seed, label }) {
  const bars = barcodeBars(seed);
  return (
    <div className="tt-money-bc">
      <svg width="195" height="34" viewBox="0 0 150 26" aria-hidden="true" focusable="false">
        {bars.map((b) => <rect key={b.x} x={b.x} y="0" width={b.w} height="26" rx=".3" />)}
      </svg>
      {label && <span>{label}</span>}
    </div>
  );
}

// A member as a pickable chip: monogram and first name.
// `multi` = one of several picks (outlined when on); otherwise a single choice (filled when on).
export function PersonChip({ name, you, selected, onPress, note, multi = false }) {
  const cls = "tt-money-pchip" + (multi ? " is-multi" : "") + (selected ? " is-on" : "");
  return (
    <Pressable className={cls} aria-pressed={selected} onClick={onPress}>
      <Monogram name={name} size={30} you={you} />
      <span>{you ? "You" : firstName(name)}</span>
      {note && <small className="tt-num">{note}</small>}
    </Pressable>
  );
}

// Section heading used across Money, People and Journal.
export function SectionHead({ kicker, title, aside, id }) {
  return (
    <header className="tt-money-sec">
      <div>
        {kicker && <p className="tt-money-sec-k">{kicker}</p>}
        <h2 id={id} className="tt-money-sec-t">{title}</h2>
      </div>
      {aside && <span className="tt-money-sec-a">{aside}</span>}
    </header>
  );
}

// Old servers answer new actions with "Unknown action."; say what that means.
export function friendly(e) {
  const msg = e?.message || "Something went wrong. Please try again.";
  return /unknown action/i.test(msg) ? "This needs the updated TripTribe server. Try again after the update." : msg;
}

// Runs a trip action with a busy flag; errors become a toast. Returns the result or null.
export function useRun() {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn, done) => {
      setBusy(true);
      try {
        const out = await fn();
        if (done) notify(typeof done === "function" ? done(out) : done);
        return out;
      } catch (e) {
        notify(friendly(e));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [notify],
  );
  return [run, busy];
}

// Ticket notches sit on the perforation: measures where it is and sets --y on the ticket.
export function useNotch(ticket, perf, deps = []) {
  useLayoutEffect(() => {
    const place = () => {
      if (ticket.current && perf.current)
        ticket.current.style.setProperty("--y", perf.current.offsetTop + perf.current.offsetHeight / 2 + "px");
    };
    place();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (ro && ticket.current) ro.observe(ticket.current);
    return () => ro?.disconnect();
  }, deps);
}

// A backspace glyph in the sprite's style (24 grid, 1.8 stroke, round caps).
export function BackspaceIcon({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M8.5 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-10L3.5 12z" />
      <path d="m11.5 9.5 5 5M16.5 9.5l-5 5" />
    </svg>
  );
}
