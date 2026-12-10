import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import { idPath } from "./ids.js";

// Loads one trip and performs actions on it.
//   act(op, fields) posts /api/trips/<id>/action with the current version,
//   stores the returned trip and returns it. On a version clash it reloads and throws.
export function useTrip(id) {
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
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
    refresh().catch(() => {});
  }, [refresh]);
  const act = useCallback(
    async (op, fields = {}) => {
      try {
        const t = await api(idPath("trips", id, "action"), { op, version: trip?.version, day: 0, ...fields });
        if (t && t.id) setTrip(t);
        return t;
      } catch (e) {
        if (e.status === 409) await refresh().catch(() => {});
        throw e;
      }
    },
    [id, trip?.version, refresh],
  );
  return { trip, setTrip, error, act, refresh };
}
