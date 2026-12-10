// Every photo the screens use comes through here: cities from photo-data.js, places from Google.
// Rule (spec section 13): a fallback photo never gets a landmark caption.
import { CITY_PHOTOS } from "./photo-data.js";

const FALLBACK_CITY = "Udaipur";

// A place's photo is its own, from Google, or the no-photo picture: never its city's (a city photo
// standing in for a place shows the wrong place). The server's link names the place, not Google's
// photo, so it never changes and the browser keeps each photo a day.
export const NO_PHOTO = "/tt/no-photo.svg";
let googlePhotos = false; // the server says so with the home data (place_photos)
export const setPlacePhotos = (on) => void (googlePhotos = !!on);
const placeLink = (id, w) => `/api/places/photo?place=${encodeURIComponent(id)}&w=${w}`;

const byName = Object.fromEntries(Object.entries(CITY_PHOTOS).map(([k, v]) => [k.toLowerCase(), v]));

// A city's own photo, or (for a city without one yet) a neutral stand-in, uncaptioned.
export function cityPhoto(city) {
  const own = byName[String(city || "").toLowerCase()];
  if (own) return { ...own, fallback: false };
  return { ...CITY_PHOTOS[FALLBACK_CITY], caption: null, fallback: true };
}
// A place's own photo, or the no-photo picture. -> { src, small, position, caption, fallback, google? }
export function placePhoto(place) {
  const id = place?.id;
  if (googlePhotos && id != null && id !== "") {
    return { src: placeLink(id, 800), small: placeLink(id, 400), position: "center", caption: null, fallback: false, google: true };
  }
  return { src: NO_PHOTO, small: NO_PHOTO, position: "center", caption: null, fallback: true };
}
// Every photo in use with its credit, for the credits sheet.
export function photoCredits() {
  return Object.entries(CITY_PHOTOS).map(([city, p]) => ({ city, caption: p.caption, ...p.credit }));
}
