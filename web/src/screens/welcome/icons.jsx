import React from "react";

// Icons the kit sprite doesn't have, drawn to its standard: 24 grid, 1.8 stroke, round caps.
const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" };

export function MailIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...line}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.6" />
      <path d="m4.6 7.4 7.4 5.4 7.4-5.4" />
    </svg>
  );
}

export function PhoneIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...line}>
      <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.8" />
      <path d="M10.6 17.6h2.8" />
    </svg>
  );
}

// Google's own "G", in its brand colours, as its sign-in guidelines ask.
export function GoogleG({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

// The app mark: the paper plane on its coral tile.
export function Mark({ size = 30 }) {
  return (
    <span className="tt-welcome-mark" style={{ width: size, height: size, borderRadius: size * 0.28 }} aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <path d="m7 23 23-13-9 23-3-12-11 2Z" fill="#fff8eb" />
        <path d="m18 21 12-11-9 23z" fill="#ffcf9e" />
      </svg>
    </span>
  );
}

// A small ring that turns while something is on its way.
export function Spinner({ size = 20 }) {
  return (
    <svg className="tt-welcome-spin" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.4" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}
