// Data hooks for the Map: where the device is, search, what's around, the trip, saved spots.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { idPath } from "../../app/ids.js";
import { boxParam } from "./geom.js";
import { readSaved, toggleSaved, writeSaved } from "./links.js";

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

  useEffect(() => {
    if (!supported()) return;
    if (!navigator.permissions?.query) return setStatus("idle");
    navigator.permissions.query({ name: "geolocation" })
      .then((p) => (p.state === "granted" ? read(true) : live.current && setStatus("idle")))
      .catch(() => live.current && setStatus("idle"));
  }, [read]);

  return { pos, status, locate: () => read(false) };
}

// GET /api/geo/... without app/api.js, so a newer request can cancel an older one.
async function getJson(path, signal) {
  const res = await fetch("/api/" + path, { signal });
  let body = null;
  try {
    body = await res.json();
  } catch {}
  if (!res.ok) throw Error(typeof body?.detail === "string" ? body.detail : "The map service is busy. Try again in a moment.");
  return body;
}

const searchMemo = new Map();
// Search across India, 300 ms after typing stops. Biased to `near` (the map centre).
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
      getJson("geo/search?" + params, ctrl.signal)
        .then((body) => {
          const results = Array.isArray(body?.results) ? body.results : [];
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
export function useNearby() {
  const [state, setState] = useState({ kind: null, box: null, status: "idle", results: [], error: "" });
  const ctrl = useRef(null);
  const load = useCallback((kind, box) => {
    ctrl.current?.abort();
    const key = kind + "|" + boxParam(box);
    if (nearbyMemo.has(key)) return setState({ kind, box, status: "done", results: nearbyMemo.get(key), error: "" });
    const c = (ctrl.current = new AbortController());
    setState({ kind, box, status: "loading", results: [], error: "" });
    getJson(`geo/nearby?kind=${kind}&bbox=${boxParam(box)}`, c.signal)
      .then((body) => {
        const results = Array.isArray(body?.results) ? body.results : [];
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

// One trip, loaded when id is set, with act(op, fields) as app/trip.js has it.
export function useMapTrip(id) {
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    if (!id) return null;
    try {
      const t = await api(idPath("trips", id));
      setTrip(t);
      setError("");
      return t;
    } catch (e) {
      setError(e.message);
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
      if (t?.id) setTrip(t);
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
