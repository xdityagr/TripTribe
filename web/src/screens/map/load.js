// Loads the base map's code. Two engines:
//   Google: the Maps JavaScript API from Google's servers (never bundled), when the server has
//           Places on with a browser key (fetch.js placesConfig). gmaps.js dresses it as MapLibre.
//   MapLibre (about 450 KB gzipped, so only when the Map screen opens) with OpenFreeMap's style:
//           otherwise, and whenever Google can't load (blocked, slow, a key it refuses).
import { STYLE_URL, paletteFor, restyle } from "./style.js";

let lib = null;
export function loadMapLib() {
  return (lib ||= Promise.all([import("maplibre-gl"), import("./worker.js")])
    .then(([maplibre, worker]) => {
      maplibre.setWorkerUrl(worker.workerUrl);
      return maplibre;
    })
    .catch((e) => {
      lib = null; // a failed download is tried again next time
      throw e;
    }));
}

// The base style is fetched once and painted per theme ("light" | "dark").
let raw = null;
export function loadStyle(theme = "light") {
  raw ||= fetch(STYLE_URL)
    .then((r) => {
      if (!r.ok) throw Error("style " + r.status);
      return r.json();
    })
    .catch((e) => {
      raw = null;
      throw e;
    });
  return raw.then((style) => restyle(style, paletteFor(theme)));
}

// ---- Google ----
export const GOOGLE_WAIT = 12000; // ms for Google's script and libraries before the free map takes over
const CALLBACK = "__ttGoogleMapsReady";

// The script's address. region=IN draws India's borders as Indian maps must; labels in English.
export const googleMapsUrl = (key, callback = CALLBACK) =>
  "https://maps.googleapis.com/maps/api/js?" + new URLSearchParams({
    key, v: "weekly", loading: "async", callback, region: "IN", language: "en",
  });

// Google calls window.gm_authFailure when it refuses the key (wrong site, billing off): from then
// on, for the rest of the session, the map is MapLibre's.
let refused = false;
const refusals = new Set();
export const googleRefused = () => refused;
export function onGoogleRefusal(fn) {
  refusals.add(fn);
  return () => refusals.delete(fn);
}
function watchRefusal(win) {
  const before = win.gm_authFailure;
  win.gm_authFailure = () => {
    refused = true;
    for (const fn of [...refusals]) fn();
    if (typeof before === "function") before();
  };
}

// The script tag, added once. A slow script keeps loading after the map gave up waiting, and
// the next map to open waits for that same one.
let script = null;
function googleScript(key, win) {
  script ||= new Promise((resolve, reject) => {
    if (win.google?.maps?.importLibrary) return resolve(win.google.maps);
    watchRefusal(win);
    win[CALLBACK] = () => {
      delete win[CALLBACK];
      resolve(win.google.maps);
    };
    const s = win.document.createElement("script");
    s.src = googleMapsUrl(key);
    s.async = true;
    s.onerror = () => {
      script = null;
      s.remove();
      reject(Error("google script failed"));
    };
    win.document.head.append(s);
  });
  return script;
}

let google = null;
// -> { g: the google.maps namespace with the maps and core libraries, createGoogleMap, Marker }.
// Rejects when Google refused the key this session, or takes longer than `wait`.
export function loadGoogle(key, { win = globalThis.window, wait = GOOGLE_WAIT } = {}) {
  if (refused) return Promise.reject(Error("google refused the key"));
  google ||= new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("google timed out")), wait);
    googleScript(key, win)
      .then((maps) => Promise.all([maps.importLibrary("maps"), maps.importLibrary("core"), import("./gmaps.js")])
        .then(([mapsLib, core, mod]) => {
          const g = { ...maps, ...core, ...mapsLib, event: core.event || maps.event };
          return { g, ...mod.googleEngine(g) };
        }))
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  }).catch((e) => {
    google = null; // tried again the next time the map opens
    throw e;
  });
  return google;
}

// ---- which engine is drawing (MapCredit shows OpenFreeMap's credit only on MapLibre's map) ----
let engine = "maplibre";
const engineWatchers = new Set();
export const currentEngine = () => engine;
export function setEngine(next) {
  if (next === engine) return;
  engine = next;
  for (const fn of [...engineWatchers]) fn(next);
}
export function onEngine(fn) {
  engineWatchers.add(fn);
  return () => engineWatchers.delete(fn);
}
