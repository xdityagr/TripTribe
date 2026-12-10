// Data hooks for Home: where you are, the weather, and community days.
import { useCallback, useEffect, useState } from "react";
import { api } from "../../app/api.js";
import { snapCity } from "./travel.js";
import { currentHere, dropsManual, readManual, writeManual } from "./here.js";

const HERE_KEY = "tt.here";
const HERE_FRESH_MS = 30 * 60 * 1000;

const readHere = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(HERE_KEY));
    return v && Date.now() - v.at < HERE_FRESH_MS ? v : null;
  } catch {
    return null;
  }
};
const writeHere = (v) => {
  try {
    sessionStorage.setItem(HERE_KEY, JSON.stringify({ ...v, at: Date.now() }));
  } catch {}
};

// "You're in": browser geolocation, asked only when the person taps "Use my location".
// If the site already has permission, it is read quietly on open (no prompt is shown).
//   status: idle | asking | here | away | denied | error | unsupported
export function useHere(cities) {
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator;
  const [state, setState] = useState(() => readHere() || { status: supported ? "idle" : "unsupported", city: null });
  const [manual, setManual] = useState(readManual);

  // Pick a city by hand; null goes back to the located one.
  const choose = useCallback((city) => {
    writeManual(city);
    setManual(city || null);
  }, []);

  const locate = useCallback(
    (quiet = false) =>
      new Promise((resolve) => {
        if (!supported) return resolve({ status: "unsupported", city: null });
        if (!quiet) setState((s) => ({ ...s, status: "asking" }));
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const city = snapCity({ lat: pos.coords.latitude, lon: pos.coords.longitude }, cities, 40);
            const next = city ? { status: "here", city } : { status: "away", city: null };
            if (!quiet && dropsManual(next.status)) choose(null); // you asked to follow the phone
            writeHere(next);
            setState(next);
            resolve(next);
          },
          (err) => {
            const next = { status: err && err.code === 1 ? "denied" : "error", city: null };
            if (!quiet) setState(next);
            else setState((s) => (s.status === "asking" ? { status: "idle", city: null } : s));
            resolve(next);
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
        );
      }),
    [cities, supported, choose],
  );

  useEffect(() => {
    if (!supported || readHere() || !navigator.permissions?.query) return;
    let live = true;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((p) => live && p.state === "granted" && locate(true))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [supported, locate]);

  return { ...currentHere({ manual, located: state }), located: state, supported, locate, choose };
}

// Current weather per city, fetched once per page load.
const weatherCache = new Map();
export function useWeather(city) {
  const [current, setCurrent] = useState(() => weatherCache.get(city)?.value ?? null);
  useEffect(() => {
    if (!city) return;
    let live = true;
    if (!weatherCache.has(city)) {
      const entry = { value: null };
      entry.promise = api("weather/" + encodeURIComponent(city))
        .then((w) => (entry.value = w?.current || null))
        .catch(() => null);
      weatherCache.set(city, entry);
    }
    const entry = weatherCache.get(city);
    setCurrent(entry.value);
    entry.promise.then(() => live && setCurrent(entry.value));
    return () => {
      live = false;
    };
  }, [city]);
  return current;
}

// Every city's community posts, in one list (each post carries its city).
export function useCommunity(cities) {
  const [posts, setPosts] = useState(null);
  const key = cities.join("|");
  const load = useCallback(async () => {
    const lists = await Promise.all(
      cities.map((c) =>
        api("community/" + encodeURIComponent(c))
          .then((list) => (Array.isArray(list) ? list.map((p) => ({ city: c, ...p })) : []))
          .catch(() => []),
      ),
    );
    setPosts(lists.flat());
  }, [key]);
  useEffect(() => {
    load();
  }, [load]);
  return { posts, setPosts, reload: load };
}
