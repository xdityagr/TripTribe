// A spot's own photo, never a stand-in. app/photos.js fills a gap with the city's photo (or
// another city's), which is right for a city card but wrong on the map: Lodhi Art District
// must not show Humayun's Tomb. So a place shows a photo only when it has its own, and a city
// only its own city photo. Everything else is drawn as its kind's icon tile.
import { cityPhoto, placePhoto } from "../../app/photos.js";

// Not a place link (ph.google): the map knows from the place's Google pick whether it has a photo.
const own = (ph) => (ph && !ph.fallback && !ph.google && ph.src ? ph : null);

// -> { src, small, position, caption } or null
export function ownPhoto(spot) {
  if (!spot) return null;
  if (spot.place) return own(placePhoto(spot.place));
  if (spot.source === "city") return own(cityPhoto(spot.name));
  return null;
}

// A city's own photo by name (trips and city rows), or null.
export const ownCityPhoto = (name) => own(cityPhoto(name));
