// A place's own photo, at the size it is drawn. Pure functions, no React.
//
// Google's photos come through the server's photo endpoint and are sized with the map engine's
// photoAt (results.js). Our own catalogue files are used as they are.
import { ownPhoto } from "./photo.js";
import { photoAt } from "./results.js";

// A spot's own photo: Google's (spot.photo) or our catalogue's, never a stand-in.
//   -> { url, width, height, author, own?, small?, position?, caption? } or null
export function spotPhoto(spot) {
  if (spot?.photo && typeof spot.photo.url === "string" && spot.photo.url) return spot.photo;
  const mine = ownPhoto(spot);
  return mine
    ? { url: mine.src, own: true, small: mine.small || null, position: mine.position || null, caption: mine.caption || null, author: null }
    : null;
}

// A photo's url at a width: our own file as it is (its small file when that is enough), Google's
// sized by the photo endpoint.
export function photoSrc(photo, width) {
  if (!photo) return null;
  if (photo.own) return photo.small && width <= 400 ? photo.small : photo.url;
  return photoAt(photo, width);
}

// A spot's photo url at a width, or null when it has no photo of its own.
export const spotPhotoUrl = (spot, width) => photoSrc(spotPhoto(spot), width);

// The same photo at any size: its url without the size the endpoint was asked for.
export const photoKey = (url) => String(url || "").replace(/([?&])w=\d+&?/, "$1").replace(/[?&]$/, "");
