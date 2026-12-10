// Every photo the screens use comes through here, so adding photos (round 2: places)
// is a change to photo-data.js only.
// Rule (spec section 13): a fallback photo never gets a landmark caption.
import { CITY_PHOTOS } from "./photo-data.js";

const PLACE = {}; // place id -> photo, once round 2 lands
const FALLBACK_CITY = "Udaipur";

const byName = Object.fromEntries(Object.entries(CITY_PHOTOS).map(([k, v]) => [k.toLowerCase(), v]));

// A city's own photo, or (for a city without one yet) a neutral stand-in, uncaptioned.
export function cityPhoto(city) {
  const own = byName[String(city || "").toLowerCase()];
  if (own) return { ...own, fallback: false };
  return { ...CITY_PHOTOS[FALLBACK_CITY], caption: null, fallback: true };
}
// A place photo, or its city's photo uncaptioned.
export function placePhoto(place) {
  if (!place) return cityPhoto();
  if (PLACE[place.id]) return PLACE[place.id];
  return { ...cityPhoto(place.city), caption: null, fallback: true };
}
// Every photo in use with its credit, for the credits sheet.
export function photoCredits() {
  return Object.entries(CITY_PHOTOS).map(([city, p]) => ({ city, caption: p.caption, ...p.credit }));
}
