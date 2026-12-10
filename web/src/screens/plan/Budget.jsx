import React, { useEffect, useRef, useState } from "react";
import { animateValue, m, useReducedMotion } from "motion/react";
import { TTIcon } from "../../kit/icons";
import { IconButton } from "../../kit/Button";
import { Pressable } from "../../kit/Pressable";
import { springs, stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";
import { perDayOf } from "./draft.js";
import { tripDays } from "./dates.js";
import { dayCost, presets, tripTotal, nudge, parseAmount, MIN_DAY } from "./budget.js";

const grouped = (n) => Math.round(n).toLocaleString("en-IN");
// Instrument Serif has no rupee glyph: the sign is set in the sans.
const Rupee = () => <span className="tt-plan-rupee">₹</span>;
const CROPS = ["18% 45%", "50% 40%", "84% 35%"];
const SIZES_ITSELF = typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content");

function useCountUp(value) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    if (reduce) {
      at.current = value;
      setShown(value);
      return;
    }
    const anim = animateValue({
      keyframes: [at.current, value], duration: 0.55, ease: [0.32, 0.72, 0, 1],
      onUpdate: (v) => {
        at.current = v;
        setShown(v);
      },
    });
    return () => anim.stop();
  }, [value, reduce]);
  return shown;
}

function Amount({ value, onChange, active }) {
  const [text, setText] = useState(null); // while typing
  const shown = text ?? grouped(value);
  return (
    <div className={"tt-plan-amount" + (active ? " is-on" : "")}>
      <IconButton icon="minus" label="Less per day" variant="soft" size={18} disabled={value <= MIN_DAY}
        onClick={() => onChange(nudge(value, -1))} />
      <label className="tt-plan-amount-in">
        <span className="tt-plan-amount-fig">
          <Rupee />
          <input className="tt-plan-amount-field" inputMode="numeric" enterKeyHint="done" aria-label="Rupees per person per day"
            value={shown} style={SIZES_ITSELF ? undefined : { width: `${Math.max(3, shown.length) + 0.4}ch` }}
            onFocus={(e) => {
              setText(String(value));
              requestAnimationFrame(() => e.target.select());
            }}
            onChange={(e) => {
              const v = parseAmount(e.target.value);
              setText(v ? String(v) : "");
              if (v >= MIN_DAY) onChange(v);
            }}
            onBlur={() => {
              const v = parseAmount(text);
              if (!v || v < MIN_DAY) onChange(MIN_DAY);
              setText(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        </span>
        <small>{active ? "Your own amount, a day each" : "Or set your own"}</small>
      </label>
      <IconButton icon="plus" label="More per day" variant="soft" size={18} onClick={() => onChange(nudge(value, 1))} />
    </div>
  );
}

export function Budget({ draft, update, data }) {
  const options = presets(dayCost(data, draft.city));
  const value = perDayOf(draft, data);
  const people = draft.count;
  const days = tripDays(draft);
  const sum = tripTotal(value, people, days);
  const total = useCountUp(sum);
  const photo = cityPhoto(draft.city).src;
  const set = (perDay) => update({ perDay });

  return (
    <>
      <div className="tt-plan-stamps">
        {options.map((o, i) => {
          const on = o.value === value;
          return (
            <m.div key={o.key} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + stagger(i), duration: 0.3 }}>
              <Pressable className={"tt-plan-stamp" + (on ? " is-on" : "")} aria-pressed={on} onClick={() => set(o.value)}
                aria-label={`${o.label}: ₹${grouped(o.value)} a day. ${o.note}`}>
                <span className="tt-plan-stamp-in">
                  <span className="tt-plan-stamp-ph" style={{ backgroundImage: `url(${photo})`, backgroundPosition: CROPS[i] }}>
                    <small>{o.label}</small>
                    <b className="tt-num">
                      <Rupee />
                      {grouped(o.value)}
                    </b>
                    <em>a day</em>
                  </span>
                </span>
                {on && (
                  <m.span className="tt-plan-ok" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={springs.press}>
                    <TTIcon name="check" size={14} />
                  </m.span>
                )}
              </Pressable>
            </m.div>
          );
        })}
      </div>
      <p className="tt-plan-stamp-note">{options.find((o) => o.value === value)?.note || "Your own number"}</p>

      <Amount value={value} onChange={set} active={!options.some((o) => o.value === value)} />

      <div className="tt-plan-rcw">
        <div className="tt-plan-rc">
          <div className="tt-plan-rc-ln">
            <span>
              ₹{grouped(value)} a day
            </span>
            <i />
            <span>
              × {people} {people === 1 ? "person" : "people"}
            </span>
          </div>
          <div className="tt-plan-rc-ln">
            <span>Trip length</span>
            <i />
            <span>
              × {days} {days === 1 ? "day" : "days"}
            </span>
          </div>
          <div className="tt-plan-rc-dash" />
          <div className="tt-plan-rc-tot">
            <small>Trip total</small>
            <b className="tt-num" aria-hidden="true">
              <Rupee />
              {grouped(total)}
            </b>
            <span className="tt-plan-sr" aria-live="polite">
              Trip total ₹{grouped(sum)}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
