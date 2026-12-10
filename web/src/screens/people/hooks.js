import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../../app/api.js";
import { useApp } from "../../app/context.js";
import { opMessage } from "./relation.js";

// GET an API path; { data, error, loading, reload, setData }. A null path loads nothing.
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!path) return setState({ data: null, error: null, loading: false });
    const n = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api(path);
      if (n === seq.current) setState({ data, error: null, loading: false });
      return data;
    } catch (error) {
      if (n === seq.current) setState({ data: null, error, loading: false });
      return null;
    }
  }, [path]);
  useEffect(() => {
    load();
  }, [load]);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === "function" ? fn(s.data) : fn })), []);
  return { ...state, reload: load, setData };
}

// A value that settles `ms` after it stops changing.
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

// POST /api/tribe {username, op}, one person at a time. Returns [act, busyUsername].
// act resolves true when the server agreed; errors become a toast.
export function useTribeOp() {
  const { notify, reload } = useApp();
  const [busy, setBusy] = useState(null);
  const act = useCallback(
    async (person, op, { quiet = false } = {}) => {
      setBusy(person.username);
      try {
        await api("tribe", { username: person.username, op });
        if (!quiet) notify(opMessage(op, person.name || person.username));
        reload().catch(() => {});
        return true;
      } catch (e) {
        notify(errorText(e));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [notify, reload],
  );
  return [act, busy];
}

// Ticket notches sit on the perforation: measures where it is and sets --y on the ticket.
export function useNotch(ticket, perf, deps = []) {
  useLayoutEffect(() => {
    const place = () => {
      if (ticket.current && perf.current)
        ticket.current.style.setProperty("--y", perf.current.offsetTop + perf.current.offsetHeight / 2 + "px");
    };
    place();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (ro && ticket.current) ro.observe(ticket.current);
    return () => ro?.disconnect();
  }, deps);
}

// A failed request as a toast. The accounts server's own 404s say what's missing ("No one goes by
// @x here."); a bare "Not Found" means the server predates these endpoints.
export function errorText(e, older = "This needs the updated TripTribe server.") {
  if (e?.status === 404 && (!e.message || e.message === "Not Found")) return older;
  return e?.message || "Something went wrong. Please try again.";
}

// Says why a people endpoint failed, in words.
export function loadProblem(error) {
  if (!error) return null;
  if (error.status === 401 || error.status === 403) return "signin";
  if (error.status === 404) return "missing";
  return "offline";
}
