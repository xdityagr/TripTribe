import React from "react";

// A few icons the kit sprite doesn't have yet, drawn to the sprite's standard:
// 24px grid, 1.8 stroke, round caps and joins. If the sprite gains them, swap to TTIcon.
const PATHS = {
  pause: <path d="M9 6.5v11M15 6.5v11" strokeWidth="2.4" />,
  flag: <path d="M5.5 20.5V4.5m0 .5c3-1.6 5.5.9 8.5 0s3.5-1 4.5-.5v8.5c-1-.5-1.5-.4-4.5.5s-5.5-1.6-8.5 0" />,
  block: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m6.5 17.5 11-11" />
    </>
  ),
  trash: <path d="M4.5 7h15M9.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2m-8 0 .8 11.6A2 2 0 0 0 9.3 20.5h5.4a2 2 0 0 0 2-1.9L17.5 7M10.5 11v5.5M13.5 11v5.5" />,
  pen: <path d="M4.5 19.5h4l10-10a2.8 2.8 0 0 0-4-4l-10 10zM13 7l4 4" />,
};

export function Glyph({ name, size = 20, label }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": "true", focusable: "false" };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" {...a11y}>
      {PATHS[name]}
    </svg>
  );
}
