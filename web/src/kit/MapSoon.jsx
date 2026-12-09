import React from "react";
import { TTIcon } from "./icons";

// Placeholder for the Map tab until the Map slice lands.
export function MapSoon() {
  return (
    <section className="tt tt-soon">
      <span className="tt-soon-icon">
        <TTIcon name="map" size={30} />
      </span>
      <h1 className="tt-serif tt-soon-title">Map</h1>
      <p className="tt-mute">Your trip map arrives in a later step of the redesign.</p>
    </section>
  );
}
