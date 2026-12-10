import React from "react";
import { Monogram } from "../../app/common.jsx";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { describeStyle } from "./styles.js";
import { Stamp } from "./TravelStyle";

// The traveller card, passport style: the photo (or monogram), the name in serif, @username,
// home with its airport code, the bio and languages, a perforated stub with the stats in serif
// figures, and the machine-readable lines along the foot.
// Used for your own profile and for anyone else's (`style` adds their travel-style stamp).
export function Passport({
  name, username, avatar, home, code, bio, languages = [], label = "Traveller", style = null,
  stats = null, mrz = null, locked = false, onName, onHome, onPhoto,
}) {
  const shown = name || "Traveller";
  const st = describeStyle(style);
  return (
    <div className={"tt-profile-pass" + (stats ? " has-stub" : "") + (mrz ? "" : " no-mrz")}>
      <div className="tt-profile-pass-top">
        <span className="tt-profile-label">{label}</span>
        <span className="tt-profile-pass-word">TripTribe</span>
      </div>
      <div className="tt-profile-pass-main">
        <Photo name={shown} avatar={avatar} onPhoto={onPhoto} />
        <div className="tt-profile-pass-id">
          <Field onPress={onName} label={`Name: ${shown}. Change`}>
            <span className="tt-profile-label">Name</span>
            <b className="tt-profile-pass-name">{shown}</b>
            {username && <span className="tt-profile-pass-handle">@{username}</span>}
          </Field>
          {(home || onHome) && (
            <Field onPress={onHome} label={`Home city: ${home || "not set"}. Change`}>
              <span className="tt-profile-label">Home</span>
              <span className="tt-profile-pass-home">
                {home || "Add your home city"}
                {code && <em>{code}</em>}
              </span>
            </Field>
          )}
        </div>
      </div>

      {locked && (
        <p className="tt-profile-pass-locked">
          <TTIcon name="info" size={17} />
          <span>This profile is private. Only their tribe sees their trips and posts.</span>
        </p>
      )}

      {(bio || languages.length > 0) && (
        <div className="tt-profile-pass-about">
          {bio && <p className="tt-profile-pass-bio">{bio}</p>}
          {languages.length > 0 && (
            <p className="tt-profile-pass-langs">
              <span className="tt-profile-label">Speaks</span>
              <span>
                {languages.map((l, i) => (
                  <React.Fragment key={l}>
                    {i > 0 && <i aria-hidden="true" />}
                    {l}
                  </React.Fragment>
                ))}
              </span>
            </p>
          )}
        </div>
      )}

      {st && (
        <div className="tt-profile-pass-style">
          <span className="tt-profile-pass-style-tx">
            <span className="tt-profile-label">Travel style</span>
            <b>{st.name}</b>
            <small>{st.traits.join(" · ")}</small>
          </span>
          <Stamp city={st.city} label={st.name.toUpperCase()} tilt={5} className="tt-profile-pass-stamp" lazy />
        </div>
      )}

      {stats && (
        <div className="tt-profile-pass-stub">
          {stats.map((s) => {
            const body = (
              <>
                <small>{s.label}</small>
                <b className={"tt-num" + (s.value == null ? " is-none" : "")}>{s.value == null ? "–" : s.value.toLocaleString("en-IN")}</b>
              </>
            );
            return s.onPress ? (
              <Pressable key={s.key} className="tt-profile-pass-stat" onClick={s.onPress}
                aria-label={`${s.value ?? "No"} ${s.label.toLowerCase()}. Open`}>
                {body}
              </Pressable>
            ) : (
              <span key={s.key} className="tt-profile-pass-stat">{body}</span>
            );
          })}
        </div>
      )}

      {mrz && (
        <div className="tt-profile-mrz" aria-hidden="true">
          <span>{mrz[0]}</span>
          <span>{mrz[1]}</span>
        </div>
      )}
    </div>
  );
}

function Field({ onPress, label, children }) {
  if (!onPress) return <div className="tt-profile-pass-field">{children}</div>;
  return (
    <button type="button" className="tt-profile-pass-field" onClick={onPress} aria-label={label}>
      {children}
    </button>
  );
}

// The passport photo: their picture, or the serif monogram until they add one.
function Photo({ name, avatar, onPhoto }) {
  const inner = avatar ? (
    <img src={avatar} alt="" decoding="async" />
  ) : (
    <Monogram name={name} size={92} className="tt-profile-mono" />
  );
  if (!onPhoto) return <span className="tt-profile-photo">{inner}</span>;
  return (
    <Pressable className="tt-profile-photo is-edit" onClick={onPhoto} aria-label={avatar ? "Change your photo" : "Add a photo"}>
      {inner}
      <span className="tt-profile-photo-cam" aria-hidden="true">
        <TTIcon name="camera" size={15} />
      </span>
    </Pressable>
  );
}
