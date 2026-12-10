// Data hooks for the Map: where the device is, search, what's around, Tribe picks on Google,
// the trip, saved spots.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { idPath } from "../../app/ids.js";
import { fallsBack, getJson, placesConfig, postJson } from "./fetch.js";
import { boxParam } from "./geom.js";
import { headingFrom } from "./heading.js";
import { readSaved, toggleSaved, writeSaved } from "./links.js";
import { nearbyCircle, pickKey, picksToAsk, recordPicks, spotsFromGoogle, withPick } from "./results.js";

const supported = () => typeof navigator !== "undefined" && "geolocation" in navigator;

// The device's position. Read quietly on open when location is already allowed (no prompt);
// locate() asks, and resolves to { pos } or { error: "denied" | "error" | "unsupported" }.
// status: idle | checking | asking | here | denied | error | unsupported
export function useDevice() {
  const [pos, setPos] = useState(null);
  const [status, setStatus] = useState(() => (supported() ? "checking" : "unsupported"));
  const live = useRef(true);
  useEffect(() => () => void (live.current = false), []);

  const read = useCallback((quiet) => new Promise((resolve) => {
    if (!supported()) return resolve({ error: "unsupported" });
    if (!quiet) setStatus("asking");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const next = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy };
        if (live.current) {
          setPos(next);
          setStatus("here");
        }
        resolve({ pos: next });
      },
      (err) => {
        const error = err?.code === 1 ? "denied" : "error";
        if (live.current) setStatus(quiet ? "idle" : error);
        resolve({ error });
      },
      quiet ? { maximumAge: 10 * 60 * 1000, timeout: 8000 } : { enableHighAccuracy: true, maximumAge: 30 * 1000, timeout: 12000 },
    );
  }), []);

  // Once we know where you are, the dot follows you (gently: no high accuracy, answers up to 10 s old).
  const here = status === "here";
  useEffect(() => {
    if (!here || !supported() || !navigator.geolocation.watchPosition) return undefined;
    const id = navigator.geolocation.watchPosition(
      (p) => live.current && setPos({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => {},
      { maximumAge: 10 * 1000, timeout: 20 * 1000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [here]);

  useEffect(() => {
    if (!supported()) return;
    if (!navigator.permissions?.query) return setStatus("idle");
    navigator.permissions.query({ name: "geolocation" })
      .then((p) => (p.state === "granted" ? read(true) : live.current && setStatus("idle")))
      .catch(() => live.current && setStatus("idle"));
  }, [read]);

  return { pos, status, locate: () => read(false) };
}

// iOS asks before it shares the compass, and only from a tap: call this first thing in the tap.
export function askCompass() {
  const ask = globalThis.DeviceOrientationEvent?.requestPermission;
  if (typeof ask === "function") ask.call(globalThis.DeviceOrientationEvent).catch(() => {});
}

// Which way the phone faces (degrees from north), or null: while `on`, from the compass, at most
// ten times a second and only for a turn of 3 degrees or more.
export function useHeading(on) {
  const [heading, setHeading] = useState(null);
  useEffect(() => {
    const win = globalThis.window;
    if (!on || !win) return undefined;
    const type = "ondeviceorientationabsolute" in win ? "deviceorientationabsolute" : "deviceorientation";
    let last = 0, shown = null;
    const onTurn = (e) => {
      const now = Date.now();
      if (now - last < 100) return;
      const h = headingFrom(e, win.screen?.orientation?.angle ?? win.orientation ?? 0);
      if (h === null) return;
      const moved = shown === null ? 360 : Math.abs(((h - shown + 540) % 360) - 180);
      if (moved < 3) return;
      last = now;
      shown = h;
      setHeading(h);
    };
    win.addEventListener(type, onTurn);
    return () => win.removeEventListener(type, onTurn);
  }, [on]);
  return heading;
}

// Asks Google Places (backend/places.py) when the server has it on; when it's off, busy or
// down, asks the free OpenStreetMap service (/api/geo) instead, quietly. -> the first's answer.
async function placesOr(places, free) {
  if (!(await placesConfig()).enabled) return free();
  try {
    return await places();
  } catch (e) {
    if (e?.name === "AbortError" || !fallsBack(e)) throw e;
    return free();
  }
}

const searchMemo = new Map();
// Search across India, 300 ms after typing stops. Biased to `near` (the map centre). Results are
// Google spots (spotFromGoogle) when Places is on, else /api/geo results; mergeResults takes both.
export function useGeoSearch(query, near) {
  const q = query.trim().replace(/\s+/g, " ");
  const bias = near ? `${near.lat.toFixed(1)},${near.lon.toFixed(1)}` : "";
  const key = q.toLowerCase() + "|" + bias;
  const [state, setState] = useState({ key: "", results: [], loading: false, error: "" });
  useEffect(() => {
    if (q.length < 2) return setState({ key, results: [], loading: false, error: "" });
    if (searchMemo.has(key)) return setState({ key, results: searchMemo.get(key), loading: false, error: "" });
    setState((s) => ({ ...s, loading: true, error: "" }));
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      const params = new URLSearchParams({ q });
      if (near) {
        params.set("lat", near.lat.toFixed(4));
        params.set("lon", near.lon.toFixed(4));
      }
      placesOr(
        () => getJson("places/search?" + params, ctrl.signal).then((body) => spotsFromGoogle(body?.places)),
        () => getJson("geo/search?" + params, ctrl.signal).then((body) => (Array.isArray(body?.results) ? body.results : [])),
      )
        .then((results) => {
          searchMemo.set(key, results);
          setState({ key, results, loading: false, error: "" });
        })
        .catch((e) => e.name !== "AbortError" && setState({ key, results: [], loading: false, error: e.message }));
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [key]);
  return { ...state, stale: state.key !== key };
}

const nearbyMemo = new Map();
// "What's around": one kind in one box. status: idle | loading | done | error
// With Places on, Google's places in the circle around the box (as spots, see spotFromGoogle);
// else /api/geo results. MapScreen's spotFromOsm passes the Google spots through as they are.
export function useNearby() {
  const [state, setState] = useState({ kind: null, box: null, status: "idle", results: [], error: "" });
  const ctrl = useRef(null);
  const load = useCallback((kind, box) => {
    ctrl.current?.abort();
    const key = kind + "|" + boxParam(box);
    if (nearbyMemo.has(key)) return setState({ kind, box, status: "done", results: nearbyMemo.get(key), error: "" });
    const c = (ctrl.current = new AbortController());
    setState({ kind, box, status: "loading", results: [], error: "" });
    const circle = nearbyCircle(box);
    const near = new URLSearchParams({ lat: circle.lat.toFixed(5), lon: circle.lon.toFixed(5), kind, radius: String(circle.radius) });
    placesOr(
      () => getJson("places/nearby?" + near, c.signal).then((body) => spotsFromGoogle(body?.places, kind)),
      () => getJson(`geo/nearby?kind=${kind}&bbox=${boxParam(box)}`, c.signal)
        .then((body) => (Array.isArray(body?.results) ? body.results : [])),
    )
      .then((results) => {
        nearbyMemo.set(key, results);
        setState({ kind, box, status: "done", results, error: "" });
      })
      .catch((e) => e.name !== "AbortError" && setState({ kind, box, status: "error", results: [], error: e.message }));
  }, []);
  const clear = useCallback(() => {
    ctrl.current?.abort();
    setState({ kind: null, box: null, status: "idle", results: [], error: "" });
  }, []);
  useEffect(() => () => ctrl.current?.abort(), []);
  return { ...state, load, clear };
}

// Tribe picks (our guide's places) with their Google id and photo, when Places is on: those in
// `spots` the session hasn't asked about go in one POST /api/places/picks, a moment after they
// come into reach. -> `spots`, each with googleId and photo once Google has matched it (the rest
// as they were). Answers are kept for the session (picksMemo), so a view is never asked twice.
const picksMemo = new Map();
const picksAsking = new Set();
let picksRest = 0; // after a busy answer, wait until then before asking again
export function usePicks(spots) {
  const [version, setVersion] = useState(0);
  const latest = useRef(spots);
  latest.current = spots;
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const want = picksToAsk(spots, picksMemo, picksAsking).map((i) => i.key).join("|");
  useEffect(() => {
    if (!want) return undefined;
    const t = setTimeout(async () => {
      if (!(await placesConfig()).enabled || Date.now() < picksRest) return;
      const items = picksToAsk(latest.current, picksMemo, picksAsking);
      if (!items.length) return;
      items.forEach((i) => picksAsking.add(i.key));
      try {
        const body = await postJson("places/picks", { items });
        recordPicks(picksMemo, items, body?.picks);
      } catch (e) {
        if (fallsBack(e)) picksRest = Date.now() + 60000;
      } finally {
        items.forEach((i) => picksAsking.delete(i.key));
      }
      if (live.current) setVersion((v) => v + 1);
    }, 250);
    return () => clearTimeout(t);
  }, [want]);
  return useMemo(() => (spots || []).map((s) => (picksMemo.has(pickKey(s)) ? withPick(s, picksMemo) : s)), [spots, version]);
}
// The pick the session has for one spot, if any (the place card asks for a picked spot's details).
export const pickFor = (spot) => picksMemo.get(pickKey(spot)) || null;

// One trip, loaded when id is set, with act(op, fields) as app/trip.js has it.
export function useMapTrip(id) {
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");
  // The trip showing now: a slow answer for one you've switched away from must not replace it.
  const current = useRef(id);
  current.current = id;
  const refresh = useCallback(async () => {
    if (!id) return null;
    try {
      const t = await api(idPath("trips", id));
      if (current.current !== id) return null;
      setTrip(t);
      setError("");
      return t;
    } catch (e) {
      if (current.current === id) setError(e.message);
      throw e;
    }
  }, [id]);
  useEffect(() => {
    setTrip(null);
    setError("");
    refresh().catch(() => {});
  }, [refresh]);
  const act = useCallback(async (op, fields = {}) => {
    try {
      const t = await api(idPath("trips", id, "action"), { op, version: trip?.version, day: 0, ...fields });
      if (t?.id && current.current === id) setTrip(t);
      return t;
    } catch (e) {
      if (e.status === 409) await refresh().catch(() => {});
      throw e;
    }
  }, [id, trip?.version, refresh]);
  return { trip: id ? trip : null, error, act };
}

// Spots saved from the map that are not in our catalogue.
export function useMapSaved() {
  const [list, setList] = useState(() => readSaved());
  // Returns true when the spot is now saved.
  const toggle = (spot) => {
    const next = toggleSaved(list, spot);
    setList(next);
    writeSaved(next);
    return next.length > list.length;
  };
  return { list, has: (id) => list.some((s) => s.id === id), toggle };
}
