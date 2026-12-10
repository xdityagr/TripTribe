import React, { useEffect, useRef, useState } from "react";
import { Sheet } from "../../kit/Sheet";
import { Button } from "../../kit/Button";
import { TTIcon } from "../../kit/icons";
import { TripRow } from "./TripRow";
import { planIn } from "./prefill.js";

const fold = (s) => String(s || "").toLowerCase().trim();

// Search your trips by title or city. A city you have no trip to offers to plan one.
export function FindTrip({ open, onClose, trips, data, today, go }) {
  const [q, setQ] = useState("");
  const input = useRef(null);
  useEffect(() => {
    if (!open) return;
    setQ("");
    const id = setTimeout(() => input.current?.focus(), 60);
    return () => clearTimeout(id);
  }, [open]);
  const query = fold(q);
  const hits = query ? trips.filter((t) => fold(t.title).includes(query) || fold(t.city).includes(query)) : trips;
  const city = query && Object.keys(data.cities || {}).find((c) => fold(c).startsWith(query));
  return (
    <Sheet open={open} onClose={onClose} title="Find a trip">
      <label className="tt-trips-search">
        <TTIcon name="search2" size={20} />
        <input ref={input} className="tt-trips-search-input" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search by trip or city" aria-label="Search your trips" type="search" />
      </label>
      <div className="tt-trips-found">
        {hits.map((t) => (
          <TripRow key={t.id} trip={t} today={today} onOpen={() => { onClose(); go(`trip/${t.id}`); }} />
        ))}
        {!hits.length && (
          <p className="tt-trips-found-none">No trip matches “{q.trim()}”.</p>
        )}
        {city && !hits.some((t) => t.city === city) && (
          <Button variant="secondary" icon="plus" className="tt-trips-found-plan" onClick={() => { onClose(); planIn(go, city); }}>
            Plan a trip to {city}
          </Button>
        )}
      </div>
    </Sheet>
  );
}
