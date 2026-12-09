import React from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityPhoto } from "../../app/photos.js";
import { STYLES, describeStyle, stylePayload } from "./styles.js";

// A perforated postage stamp with a photo inside (home.html .pst, larger).
export function Stamp({ city, label, corner, className = "", tilt = 0, lazy = false, children }) {
  return (
    <span className={"tt-profile-stamp-wrap " + className} style={{ "--tilt": tilt + "deg" }}>
      <span className="tt-profile-stamp">
        <span className="tt-profile-stamp-img">
          <img src={cityPhoto(city).src} alt="" loading={lazy ? "lazy" : undefined} />
          {corner && <em>{corner}</em>}
          {label && <span>{label}</span>}
        </span>
      </span>
      {children}
    </span>
  );
}

// "Your travel style" as a big perforated stamp; tap to change it.
export function TravelStyle({ style, onChange }) {
  const d = describeStyle(style);
  if (!d)
    return (
      <Pressable className="tt-profile-style is-empty" onClick={onChange}>
        <span className="tt-profile-style-fan" aria-hidden="true">
          {STYLES.slice(0, 3).map((s, i) => (
            <Stamp key={s.name} city={s.city} label={i === 2 ? s.name.toUpperCase() : null} tilt={[-9, 2, 11][i]} />
          ))}
        </span>
        <span className="tt-profile-style-text">
          <b className="tt-profile-style-name">Which one are you?</b>
          <span className="tt-profile-style-line">Pick a style and every new plan starts from it: the pace, and the places you love.</span>
          <span className="tt-profile-link">Choose a style</span>
        </span>
      </Pressable>
    );
  return (
    <Pressable className="tt-profile-style" onClick={onChange} aria-label={`Your travel style: ${d.name}. ${d.line} Change it`}>
      <Stamp city={d.city} label={d.name.toUpperCase()} corner="TT" tilt={-4} className="is-big" />
      <span className="tt-profile-style-text">
        <b className="tt-profile-style-name">{d.name}</b>
        <span className="tt-profile-style-line">{d.line}</span>
        <span className="tt-profile-traits">
          {d.traits.map((t, i) => (
            <React.Fragment key={t}>
              {i > 0 && <i />}
              {t}
            </React.Fragment>
          ))}
        </span>
        <span className="tt-profile-link">Change</span>
      </span>
    </Pressable>
  );
}

// Every style as a stamp. Tapping one saves it.
export function StylePicker({ open, onClose, current, onPick, busy }) {
  return (
    <Sheet open={open} onClose={onClose} title="Your travel style">
      <p className="tt-profile-sheet-lead">Pick the one that sounds most like you. New plans start from its pace and interests, and you can change it any time.</p>
      <div className="tt-profile-styles">
        {STYLES.map((s, i) => {
          const on = current === s.name;
          return (
            <m.div key={s.name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: stagger(i), duration: 0.3, ease: [0.32, 0.72, 0, 1] }}>
              <Pressable className={"tt-profile-style-opt" + (on ? " is-on" : "")} aria-pressed={on} disabled={busy}
                onClick={() => onPick(stylePayload(s))}>
                <Stamp city={s.city} label={s.name.toUpperCase()} tilt={i % 2 ? 2 : -2} lazy>
                  {on && (
                    <span className="tt-profile-style-check" aria-hidden="true">
                      <TTIcon name="check" size={16} />
                    </span>
                  )}
                </Stamp>
                <b>{s.name}</b>
                <span>{s.line}</span>
              </Pressable>
            </m.div>
          );
        })}
      </div>
    </Sheet>
  );
}
