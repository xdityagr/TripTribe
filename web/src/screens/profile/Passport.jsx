import React from "react";
import { Monogram } from "../../app/common.jsx";
import { cityCode } from "../trips/ticket.js";
import { mrzLines } from "./mrz.js";

// The header: a traveller card with the monogram as its photo, the name in serif,
// the home city with its airport, and the machine-readable lines along the foot.
export function Passport({ data, totals, onEditName, onEditHome }) {
  const name = data.name || "Traveller";
  const home = data.home;
  const code = home ? cityCode(home, data.home_cities) : "";
  const [l1, l2] = mrzLines({ name, code, ...totals, year: new Date().getFullYear() });
  return (
    <div className="tt-profile-pass">
      <div className="tt-profile-pass-top">
        <span className="tt-profile-label">Traveller</span>
        <span className="tt-profile-pass-word">TripTribe</span>
      </div>
      <div className="tt-profile-pass-main">
        <Monogram name={name} size={92} you className="tt-profile-mono" />
        <div className="tt-profile-pass-id">
          <button type="button" className="tt-profile-pass-field" onClick={onEditName} aria-label={`Name: ${name}. Change`}>
            <span className="tt-profile-label">Name</span>
            <b className="tt-profile-pass-name">{name}</b>
          </button>
          <button type="button" className="tt-profile-pass-field" onClick={onEditHome} aria-label={`Home city: ${home || "not set"}. Change`}>
            <span className="tt-profile-label">Home</span>
            <span className="tt-profile-pass-home">
              {home || "Add your home city"}
              {code && <em>{code}</em>}
            </span>
          </button>
        </div>
      </div>
      <div className="tt-profile-mrz" aria-hidden="true">
        <span>{l1}</span>
        <span>{l2}</span>
      </div>
    </div>
  );
}
