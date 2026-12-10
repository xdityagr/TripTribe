import React, { useEffect, useRef, useState } from "react";
import { PhotoMelt } from "../../kit/PhotoMelt";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { cityPhoto } from "../../app/photos.js";
import { firstName, greeting } from "../../app/format.js";
import { QUICK } from "./ask.js";
import { tripWhen, weatherLine } from "./pick.js";
import { Bell } from "../people/Bell";

const MELT_H = 524; // the mockup's 572px header, less the phone status bar it was drawn under

// The melt header: where you are (or your next trip, or the season's pick), the greeting,
// one quiet caption line, and the ask bar.
export function HomeHeader({ name, avatar, focus, today, weather, here, onLocate, onPickCity, onProfile, onAsk, onChip, chips, askCity, firstTrip }) {
  const photo = cityPhoto(focus.city);
  const wx = weatherLine(weather);
  const first = name && name !== "Traveller" ? firstName(name) : "";
  const showLocate = here.supported && !["here", "away", "denied", "unsupported"].includes(here.status);

  let small, strong;
  if (focus.mode === "here") (small = here.manual ? "Showing" : "You're in"), (strong = focus.city);
  else if (focus.mode === "trip") (small = `Next trip · ${tripWhen(focus.trip, today)}`), (strong = focus.city);
  else if (focus.mode === "home") (small = "Your home city"), (strong = focus.city);
  else (small = "Pick of the season"), (strong = focus.city);

  const reason = focus.mode === "trip" ? "Showing your next trip" : focus.mode === "season" ? "Showing the season's pick" : null;
  const landmark = (focus.mode === "here" || focus.mode === "home") && photo.caption && !photo.fallback ? photo.caption : null;
  const bits = [
    wx && { key: "wx", icon: wx.icon, text: wx.text, num: true },
    landmark && { key: "lm", icon: "camera", text: landmark },
    reason && { key: "why", icon: null, text: reason },
  ].filter(Boolean);

  return (
    <PhotoMelt src={photo.src} position={photo.position || "58% 30%"} height={MELT_H} className="tt-home-melt">
      <div className="tt-home-top">
        <Pressable className="tt-home-ava" aria-label="Your profile" onClick={onProfile}>
          {avatar ? <img src={avatar} alt="" width={44} height={44} decoding="async" /> : (first || name || "T").trim()[0].toUpperCase()}
        </Pressable>
        <Pressable className="tt-home-loc" onClick={onPickCity} aria-label={`${small} ${strong}. Change city`}>
          <small>{small}</small>
          <strong>
            <TTIcon name={focus.mode === "trip" ? "trips" : focus.mode === "here" ? "pin" : focus.mode === "home" ? "home" : "spark"} size={16} />
            <span>{strong}</span>
            <TTIcon name="down" size={13} className="tt-home-loc-more" />
          </strong>
        </Pressable>
        {showLocate && (
          <Pressable className="tt-home-locate" onClick={onLocate} disabled={here.status === "asking"}
            aria-label={here.status === "asking" ? "Finding you" : "Use my location"} title="Use my location">
            <TTIcon name="locate" size={18} />
          </Pressable>
        )}
        <Bell />
      </div>

      <div className="tt-home-hello">
        <p className="tt-home-greet">
          {greeting()}
          {first ? `, ${first}` : ""}
        </p>
        <h1 className="tt-home-h1">
          Where to <b>{firstTrip ? "first?" : "next?"}</b>
        </h1>
        {bits.length > 0 && (
          <p className="tt-home-cap">
            {bits.map((b, i) => (
              <React.Fragment key={b.key}>
                {i > 0 && <i aria-hidden="true" />}
                <span className={b.num ? "tt-num" : undefined}>
                  {b.icon && <TTIcon name={b.icon} size={17} />}
                  {b.text}
                </span>
              </React.Fragment>
            ))}
          </p>
        )}
      </div>

      <AskBar city={askCity} onAsk={onAsk} />
      <div className="tt-home-quick" role="group" aria-label="Quick starts">
        {/* Kit chip styling, but these start a plan rather than toggle, so no aria-pressed. */}
        {QUICK.filter((q) => chips[q.key]).map((q) => (
          <Pressable key={q.key} className="tt-chip tt-home-chip" onClick={() => onChip(q.key)}>
            <TTIcon name={q.icon} size={17} />
            <span>{q.label}</span>
          </Pressable>
        ))}
      </div>
    </PhotoMelt>
  );
}

const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

// "Plan 2 days in Kochi…": type or say it; Enter or the arrow starts the plan flow, prefilled.
function AskBar({ city, onAsk }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const rec = useRef(null);
  const input = useRef(null);
  useEffect(() => () => rec.current?.abort?.(), []);

  const submit = (e) => {
    e?.preventDefault();
    onAsk(text);
  };
  const listen = () => {
    if (listening) return rec.current?.stop();
    const r = new Recognition();
    r.lang = "en-IN";
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (ev) => {
      const said = [...ev.results].map((x) => x[0].transcript).join(" ");
      setText(said);
    };
    r.onend = () => {
      setListening(false);
      input.current?.focus();
    };
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <form className="tt-home-ask" onSubmit={submit} role="search">
      <div className="tt-home-field" onClick={() => input.current?.focus()}>
        <TTIcon name="search" size={23} />
        <input
          ref={input}
          className="tt-home-input"
          type="text"
          enterKeyHint="go"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={listening ? "Listening…" : `Plan 2 days in ${city || "Kochi"}…`}
          aria-label="Ask for a trip, for example: plan 2 days in Kochi"
        />
        {text.trim() && (
          <Pressable className="tt-home-go" type="submit" aria-label="Start planning">
            <TTIcon name="arrow" size={20} />
          </Pressable>
        )}
      </div>
      {Recognition && (
        <Pressable
          className={"tt-home-mic" + (listening ? " is-on" : "")}
          aria-label={listening ? "Stop listening" : "Say where you want to go"}
          aria-pressed={listening}
          onClick={listen}
        >
          <TTIcon name="mic" size={23} />
        </Pressable>
      )}
    </form>
  );
}
