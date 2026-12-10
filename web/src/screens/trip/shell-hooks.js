// Hooks shared by the trip tabs: the weather, a ticking clock, and actions with Undo.
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { useApp } from "../../app/context.js";
import { actionToast, friendlyError, undoKind } from "./shell-actions.js";

const weatherCache = new Map();

// GET /api/weather/<city>, once per city per page load.
export function useWeather(city) {
  const [weather, setWeather] = useState(() => weatherCache.get(city) || null);
  useEffect(() => {
    if (!city) return;
    if (weatherCache.has(city)) {
      setWeather(weatherCache.get(city));
      return;
    }
    let live = true;
    api("weather/" + encodeURIComponent(city))
      .then((w) => {
        weatherCache.set(city, w);
        if (live) setWeather(w);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [city]);
  return weather;
}

// The time now, refreshed every half minute (for the live Today tab).
export function useNow(every = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}
export const minutesOf = (date) => date.getHours() * 60 + date.getMinutes();

// Which sheet is open. Opening one clears the toast, so it never sits over the sheet.
export function useSheet() {
  const { notify } = useApp();
  const [sheet, setSheet] = useState(null);
  const open = useCallback((s) => {
    notify("");
    setSheet(s);
  }, [notify]);
  return [sheet, open, () => setSheet(null)];
}

// GET once per key; null while loading. key = null skips the request.
export function useApiGet(path) {
  const [state, setState] = useState({ path: null, data: null, error: "" });
  useEffect(() => {
    if (!path) return;
    let live = true;
    setState({ path, data: null, error: "" });
    api(path)
      .then((data) => live && setState({ path, data, error: "" }))
      .catch((e) => live && setState({ path, data: null, error: e.message }));
    return () => {
      live = false;
    };
  }, [path]);
  return state.path === path ? state : { path, data: null, error: "" };
}

// run(op, fields, { name, message }) posts a trip action for the day, then shows a toast.
// Undo uses the server's undo step, or repeats pin / vote, always with the latest version.
export function useTripAction({ trip, act, day }) {
  const { notify } = useApp();
  const latest = useRef(act);
  latest.current = act;
  const tripRef = useRef(trip);
  tripRef.current = trip;

  const run = useCallback(
    async (op, fields = {}, { name = "", message, silent = false, onError } = {}) => {
      const d = fields.day ?? day;
      const before = tripRef.current;
      try {
        const result = await latest.current(op, { day: d, ...fields });
        if (silent) return result;
        const stop = result?.days?.[d]?.find((s) => s.id === fields.place);
        const votes = (t) => t?.votes?.[fields.place]?.length || 0;
        const text = message || actionToast(op, name, {
          day: d, pinned: !!stop?.pinned, voted: votes(result) > votes(before),
        });
        const kind = undoKind(op, result);
        const undo = async () => {
          try {
            if (kind === "server") await latest.current("undo", { day: d });
            else await latest.current(op, { day: d, ...fields });
            notify("Undone");
          } catch (e) {
            notify(friendlyError(e));
          }
        };
        notify(text, kind ? { label: "Undo", onPress: undo } : undefined);
        return result;
      } catch (e) {
        if (onError) onError(friendlyError(e));
        else notify(friendlyError(e));
        return null;
      }
    },
    [day, notify],
  );
  return run;
}
