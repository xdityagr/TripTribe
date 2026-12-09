import React from "react";
import { TTIcon } from "../../kit/icons";

// A perforated postage stamp with a photo, a value in the corner and a caption.
export function Stamp({ src, label, value, faded = false, className = "", style }) {
  return (
    <span className={`tt-home-stamp ${faded ? "is-faded" : ""} ${className}`.trim()} style={style} aria-hidden="true">
      <span className="tt-home-stamp-paper">
        <span className="tt-home-stamp-img" style={{ backgroundImage: `url(${src})` }}>
          {value != null && <em>₹{value}</em>}
          {label && <b>{label}</b>}
        </span>
      </span>
    </span>
  );
}

// The dashed stamp still to collect: "+ GOA in 4 days".
export function EmptyStamp({ label, sub, className = "", style }) {
  return (
    <span className={`tt-home-stamp-empty ${className}`.trim()} style={style} aria-hidden="true">
      <TTIcon name="plus" size={15} />
      <b>{label}</b>
      {sub && <small>{sub}</small>}
    </span>
  );
}

// A round postmark with the month and year, and wavy cancel lines.
export function Postmark({ month, year, className = "", style }) {
  const wave = (y) => `M52 ${y} q6.5 -4.5 13 0 t13 0 t13 0 t13 0`;
  return (
    <svg className={`tt-home-postmark ${className}`.trim()} style={style} width="109" height="52" viewBox="0 0 109 52" aria-hidden="true">
      <circle cx="25" cy="26" r="21" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <text x="25" y="23.5" textAnchor="middle" fontSize="7.8" fontWeight="800" letterSpacing="1" fill="currentColor">{month}</text>
      <text x="25" y="34" textAnchor="middle" fontSize="7.8" fontWeight="800" letterSpacing="1" fill="currentColor">{year}</text>
      {[16, 25, 34].map((y) => (
        <path key={y} d={wave(y)} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      ))}
    </svg>
  );
}
