import React from "react";

// Owned by the first-run builder: shown while the app's first data loads.
export default function Splash({ failed, onRetry }) {
  return (
    <div className="tt-splash" role="status">
      <span className="tt-splash-word">TripTribe</span>
      <span className="tt-mute">{failed || "Opening your field guide…"}</span>
      {failed && <button type="button" onClick={onRetry}>Try again</button>}
    </div>
  );
}
