import React from "react";
import { TTIcon } from "../../kit/icons";
import { photoSpot } from "../place/spot.js";
import { ownCityPhoto, ownPhoto } from "./photo.js";
import { PLACE_COLOR } from "./kinds.js";

// A place's kind as a small tile: its colour, its glyph, the same as its pin.
export function KindTile({ color, icon, size = 44, className = "" }) {
  return (
    <span className={"tt-map-tile " + className} style={{ width: size, height: size, "--pin": color, "--r": `${Math.round(size * 0.3)}px` }}
      aria-hidden="true">
      <TTIcon name={icon || "pin"} size={Math.round(size * 0.46)} />
    </span>
  );
}

function Photo({ ph, size, position }) {
  return (
    <span className="tt-map-thumb" aria-hidden="true" style={{ width: size, height: size, backgroundImage: `url(${ph.small || ph.src})`,
      backgroundPosition: position || ph.position }} />
  );
}

// A photo, when the spot has one of its own; otherwise its kind tile. Never a stand-in.
export function SpotThumb({ spot, size = 44 }) {
  const ph = ownPhoto(spot);
  if (!ph) return <KindTile color={spot.color} icon={spot.icon} size={size} />;
  return <Photo ph={ph} size={size} position={spot.place ? photoSpot(spot.place.id) : null} />;
}

// A city (or a trip to one): its own photo, or a city tile.
export function CityThumb({ name, size = 44, icon = "city" }) {
  const ph = ownCityPhoto(name);
  return ph ? <Photo ph={ph} size={size} /> : <KindTile color={PLACE_COLOR} icon={icon} size={size} />;
}
