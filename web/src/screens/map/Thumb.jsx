import React from "react";
import { TTIcon } from "../../kit/icons";
import { kindVars, typeLook } from "./kinds.js";
import { ownCityPhoto } from "./photo.js";
import { spotPhotoUrl } from "./photo-url.js";

// A place with no photo of its own: its type's glyph in the deep colour on its tint. Never
// someone else's photo.
export function KindTile({ palette = "place", icon, size = 44, radius, className = "" }) {
  return (
    <span className={"tt-map-tile tt-k " + className}
      style={{ ...kindVars(palette), width: size, height: size, "--r": `${radius ?? Math.round(size * 0.3)}px` }} aria-hidden="true">
      <TTIcon name={icon || "pin"} size={Math.round(size * 0.46)} />
    </span>
  );
}

export function TypeTile({ spot, size = 44, radius, className = "" }) {
  const look = typeLook(spot);
  return <KindTile palette={look.palette} icon={look.icon} size={size} radius={radius} className={className} />;
}

function Photo({ url, size, radius, position }) {
  return (
    <span className="tt-map-thumb" aria-hidden="true"
      style={{ width: size, height: size, borderRadius: radius, backgroundImage: `url("${url}")`, backgroundPosition: position || undefined }} />
  );
}

// A photo, when the spot has one of its own; otherwise its type tile.
export function SpotThumb({ spot, size = 44, radius }) {
  const url = spotPhotoUrl(spot, size * 3);
  if (!url) return <TypeTile spot={spot} size={size} radius={radius} />;
  return <Photo url={url} size={size} radius={radius} position={spot.photo ? null : undefined} />;
}

// A city (or a trip to one): its own photo, or a city tile.
export function CityThumb({ name, size = 44, icon = "city", radius }) {
  const ph = ownCityPhoto(name);
  return ph ? <Photo url={ph.small || ph.src} size={size} radius={radius} position={ph.position} />
    : <KindTile palette="place" icon={icon} size={size} radius={radius} />;
}
