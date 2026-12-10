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
  // A speech bubble with its tail low on the left.
  comment: <path d="M12 3.8a8 8 0 1 1-3.9 15L4 20l1.3-3.9A8 8 0 0 1 12 3.8Z" />,
  send: <path d="M12 19.5v-15M5.8 10.5 12 4.5l6.2 6" strokeWidth="2.2" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.6" />
      <path d="M15.5 8.5V6.2a1.7 1.7 0 0 0-1.7-1.7H6.2a1.7 1.7 0 0 0-1.7 1.7v7.6a1.7 1.7 0 0 0 1.7 1.7h2.3" />
    </>
  ),
  // Two photos, one behind the other.
  photos: (
    <>
      <rect x="3.5" y="7" width="14" height="13" rx="2.6" />
      <path d="M7.5 4h10.3A2.7 2.7 0 0 1 20.5 6.7v9.8" />
      <path d="m4 17.2 4-4 3.2 3.2 2-2 4 4" />
      <circle cx="13.3" cy="11" r="1.4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.6" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.2 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.2-3.4-8.5s1-6.1 3.4-8.5Z" />
    </>
  ),
  check: <path d="m5.5 12.5 4.2 4.2 8.8-9.4" strokeWidth="2.2" />,
  refresh: <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />,
};

export function Glyph({ name, size = 20, label, className }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": "true", focusable: "false" };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={className} {...a11y}>
      {PATHS[name]}
    </svg>
  );
}
