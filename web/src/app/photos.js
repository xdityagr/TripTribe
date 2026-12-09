// Every photo the screens use comes through here, so swapping in the real photos
// (photo rounds 1 and 2) is a change to this file only.
// Rule (spec section 13): a fallback photo never gets a landmark caption.
const CITY = {}; // city -> { src, caption } once real photos land in /photos/
const PLACE = {}; // place id -> { src, caption }

export function cityPhoto(city) {
  if (CITY[city]) return CITY[city];
  return { src: "/" + String(city || "udaipur").toLowerCase() + ".webp", caption: null, fallback: true };
}
// A place photo, or its city's photo uncaptioned.
export function placePhoto(place) {
  if (!place) return cityPhoto();
  if (PLACE[place.id]) return PLACE[place.id];
  return { ...cityPhoto(place.city), caption: null, fallback: true };
}
