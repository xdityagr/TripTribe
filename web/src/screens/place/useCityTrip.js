import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { useApp } from "../../app/context.js";
import { clock, todayIso } from "../../app/format.js";
import { bestSlot, firstOpenDay, partOfDay, pickBestDay, placeInTrip, tripsInCity } from "./fit.js";

// Your next (or current) trip in `city`, and where any of its places would fit.
//   planFor(id) -> { kind: "none" | "loading" | "planned" | "fits" | "full", day, minutes, stop }
//   add(id)     -> adds the place on its best day, toasts with a link to the trip.
export function useCityTrip(city) {
  const { data, go, notify, reload } = useApp();
  const today = todayIso();
  const summary = tripsInCity(data?.trips, city, today)[0] || null;
  const [state, setState] = useState({ loading: !!summary, trip: null, fits: [] });
  const [busy, setBusy] = useState(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);

  const load = useCallback(async () => {
    if (!summary) return setState({ loading: false, trip: null, fits: [] });
    const trip = await api("trips/" + summary.id);
    const from = firstOpenDay(trip, today);
    const fits = await Promise.all(
      trip.days.map((_, d) => (d < from ? {} : api(`trips/${trip.id}/radar?day=${d}`).catch(() => ({})))),
    );
    if (live.current) setState({ loading: false, trip, fits });
    return trip;
  }, [summary?.id, today]);

  useEffect(() => {
    setState((s) => ({ ...s, loading: !!summary }));
    load().catch(() => live.current && setState({ loading: false, trip: null, fits: [], failed: true }));
  }, [load]);

  const base = (trip) => {
    const o = trip?.origin_id && data.places[trip.origin_id];
    const c = data.cities?.[city] || [];
    return o ? { lat: o.lat, lon: o.lon } : { lat: c[2], lon: c[3] };
  };

  const planFor = (id) => {
    if (!summary) return { kind: "none" };
    if (state.loading) return { kind: "loading" };
    const { trip, fits } = state;
    if (!trip) return { kind: "none" };
    const planned = placeInTrip(trip, id);
    if (planned) return { kind: "planned", ...planned };
    const best = pickBestDay(trip, fits, id, today);
    if (!best) return { kind: "full" };
    const place = data.places[id];
    const slot = bestSlot(trip.days[best.day], place, data.places, base(trip), trip.start);
    return { kind: "fits", day: best.day, minutes: slot.minutes, part: partOfDay(slot.minutes) };
  };

  const add = async (id) => {
    const plan = planFor(id);
    if (plan.kind !== "fits" || busy) return null;
    setBusy(id);
    const send = (trip) => api(`trips/${trip.id}/action`, { op: "add", version: trip.version, day: plan.day, place: id });
    try {
      let next;
      try {
        next = await send(state.trip);
      } catch (e) {
        if (e.status !== 409) throw e;
        next = await send(await api("trips/" + state.trip.id)); // someone else edited: retry once on the fresh version
      }
      const stop = next.days[plan.day].find((s) => s.id === id);
      const tripId = next.id;
      notify(`${data.places[id].name} added to Day ${plan.day + 1}${stop ? " · " + clock(stop.arrival) : ""}`, {
        label: "View trip",
        onPress: () => go("trip/" + tripId),
      });
      reload().catch(() => {});
      await load().catch(() => {});
      return next;
    } catch (e) {
      notify(e.message);
      return null;
    } finally {
      if (live.current) setBusy(null);
    }
  };

  return { summary, trip: state.trip, loading: state.loading, planFor, add, busy };
}

// Hand the plan flow a city to start from.
export function planTripTo(city, go) {
  try {
    sessionStorage.setItem("tt.plan.prefill", JSON.stringify({ city }));
  } catch {}
  go("plan");
}
