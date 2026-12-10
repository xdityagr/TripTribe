import React, { useEffect, useState } from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { api } from "../../app/api.js";
import { duration } from "../../app/format.js";
import { placePhoto } from "../../app/photos.js";
import { useApp } from "../../app/context.js";
import { gapLabel, optionsQuery, pickSuggestion, tripPlaceIds } from "./plan-gaps.js";
import { photoBg } from "./plan-days.jsx";

// Ask the Trip Brain (/options) what fits each free window. Each place is offered once.
// Returns [{ index, at, minutes, option, place }].
export function useGapSuggestions(trip, day, gaps, places) {
  const key = `${trip.id}:${day}:${trip.version}:` + gaps.map((g) => `${g.index}-${g.at}-${g.minutes}`).join(",");
  const [state, setState] = useState({ key: null, slots: [] });
  useEffect(() => {
    if (!gaps.length) {
      setState({ key, slots: [] });
      return;
    }
    let live = true;
    Promise.all(gaps.map((g) => api(`trips/${trip.id}/options?${optionsQuery(day, g)}`).catch(() => [])))
      .then((lists) => {
        const taken = tripPlaceIds(trip.days);
        const slots = [];
        lists.forEach((options, k) => {
          const pick = pickSuggestion(options, taken);
          if (!pick || !places[pick.place]) return;
          taken.add(pick.place);
          slots.push({ ...gaps[k], option: pick, place: places[pick.place] });
        });
        if (live) setState({ key, slots });
      });
    return () => {
      live = false;
    };
  }, [key]);
  return state.key === key ? state.slots : [];
}

// The dashed slot exactly where the free time is: "40 FREE MIN AT 2:05 · Bada Bazaar fits here  (+)".
export function GapSlot({ slot, onAdd, busy, className = "" }) {
  const { go } = useApp();
  const p = slot.place;
  const photo = placePhoto(p);
  return (
    <m.div className={"tt-trip-gap " + className} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}>
      <Pressable className="tt-trip-gap-ph" aria-label={`About ${p.name}`} onClick={() => go("place/" + p.id)}
        style={photoBg(photo, p.id)} />
      <span className="tt-trip-gap-tx">
        <small><TTIcon name="spark" size={12} />{gapLabel(slot)}</small>
        <b>{p.name} fits here</b>
        <span className="tt-num">{p.tag} · {duration(p.minutes)} · {p.fee ? `₹${p.fee}` : "free"}{p.gem ? " · hidden gem" : ""}</span>
      </span>
      <Pressable className="tt-trip-gap-add" aria-label={`Add ${p.name} here`} disabled={busy} onClick={() => onAdd(slot)}>
        <TTIcon name="plus" size={20} />
      </Pressable>
    </m.div>
  );
}
