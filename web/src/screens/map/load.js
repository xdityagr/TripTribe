// Loads MapLibre (about 450 KB gzipped, so only when the Map screen opens) and the base style.
import { STYLE_URL, restyle } from "./style.js";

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

let style = null;
export function loadStyle() {
  return (style ||= fetch(STYLE_URL)
    .then((r) => {
      if (!r.ok) throw Error("style " + r.status);
      return r.json();
    })
    .then(restyle)
    .catch((e) => {
      style = null;
      throw e;
    }));
}
