// GET /api/... without app/api.js, so a newer request can cancel an older one.
// A cancel stays a cancel (AbortError), even when it lands while the answer is being read, and an
// answer that isn't JSON is a busy service: neither may pass for "nothing found".
// An error carries the answer's status and, from the Places endpoints, its code
// ("places_off" | "places_busy" | "places_down").
const BUSY = "The map service is busy. Try again in a moment.";

async function read(res, signal) {
  let body;
  try {
    body = await res.json();
  } catch (e) {
    if (e?.name === "AbortError" || signal?.aborted) throw e?.name === "AbortError" ? e : Object.assign(Error("Cancelled"), { name: "AbortError" });
    throw Object.assign(Error(BUSY), { status: res.status });
  }
  if (!res.ok) {
    throw Object.assign(Error(typeof body?.detail === "string" ? body.detail : BUSY), {
      status: res.status, code: typeof body?.error === "string" ? body.error : null,
    });
  }
  return body;
}

export async function getJson(path, signal, fetcher = fetch) {
  return read(await fetcher("/api/" + path, { signal }), signal);
}

export async function postJson(path, body, signal, fetcher = fetch) {
  const res = await fetcher("/api/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal,
  });
  return read(res, signal);
}

// ---- Google Places ----
// GET /api/places/config -> { enabled, mapsKey }: whether the server answers the Places
// endpoints, and the browser key for Google's base map. Asked once a session. A server without
// Places (or one that can't say) means off, and the map and its data stay on the free services.
const OFF = Object.freeze({ enabled: false, mapsKey: null, mapId: null });
let config = null;

export function placesConfig(fetcher = fetch) {
  config ||= getJson("places/config", undefined, fetcher)
    .then((b) => {
      const on = b?.enabled === true;
      const text = (v) => (on && typeof v === "string" && v.trim() ? v.trim() : null);
      const mapsKey = text(b?.mapsKey);
      // A Map ID means nothing without the key that opens the map.
      return Object.freeze({ enabled: on, mapsKey, mapId: mapsKey ? text(b?.mapId) : null });
    })
    .catch((e) => {
      if (!e?.status) config = null; // no answer at all (offline): ask again next time
      return OFF;
    });
  return config;
}

// A Places endpoint said it is off ("places_off"): stop asking it this session.
export function placesGone() {
  config = Promise.resolve(OFF);
}

// For tests: forget the answer.
export function resetPlacesConfig() {
  config = null;
}

// Answers that mean "use the free services instead, quietly": Places is off, busy or down.
export const FALLBACK_STATUS = new Set([429, 502, 503]);
export function fallsBack(e) {
  if (e?.code === "places_off" || e?.status === 503) placesGone();
  return FALLBACK_STATUS.has(e?.status) || ["places_off", "places_busy", "places_down"].includes(e?.code);
}
