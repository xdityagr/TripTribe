import React, { useEffect, useState } from "react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { clock } from "../../app/format.js";
import { useApp } from "../../app/context.js";
import { lockedCount, moveTargets } from "./shell-actions.js";
import { photoStyle } from "./plan-timeline.jsx";
import { SheetRow } from "./shell-parts.jsx";

// Actions for one stop: Visited, Skip, Pin, Move to…, Move earlier, Remove, Vote.
export function StopSheet({ open, onClose, trip, day, index, places, run }) {
  const { go } = useApp();
  const [view, setView] = useState("menu");
  useEffect(() => {
    if (open) setView("menu");
  }, [open, index]);
  const stops = trip.days[day] || [];
  const stop = stops[index];
  const place = stop && places[stop.id];
  if (!place) return <Sheet open={false} onClose={onClose} />;

  const name = place.name;
  const doit = (op, fields = {}) => {
    onClose();
    run(op, { place: stop.id, ...fields }, { name });
  };
  const planned = stop.status === "Planned";
  const votes = trip.votes?.[stop.id]?.length || 0;
  const targets = moveTargets(stops, index, (s) => places[s.id]?.name || "a stop");
  // Move earlier and Remove re-time the whole day, so the server refuses them once it has begun.
  const begun = lockedCount(stops) > 0;

  return (
    <Sheet open={open} onClose={onClose} title={view === "move" ? `Move ${name}` : name}>
      {view === "menu" ? (
        <>
          <Pressable className="tt-trip-ss-head" onClick={() => { onClose(); go("place/" + place.id); }}>
            <span className="tt-trip-ss-ph" style={photoStyle(place)} aria-hidden="true" />
            <span className="tt-trip-ss-tx">
              <small className="tt-num">{clock(stop.arrival)} – {clock(stop.end)} · {place.tag}</small>
              <b>See the place</b>
            </span>
            <TTIcon name="chev" size={18} />
          </Pressable>
          <div className="tt-trip-rows">
            {planned && <SheetRow i={0} icon="check" title="Visited" sub="Tick it off the day" onClick={() => doit("visit")} trailing={null} />}
            {planned && <SheetRow i={1} icon="arrow" title="Skip" sub="Leave it out today" onClick={() => doit("skip")} trailing={null} />}
            <SheetRow i={2} icon="pin" title={stop.pinned ? "Unpin" : `Pin ${clock(stop.arrival)}`}
              sub={stop.pinned ? "Let the time move when the day changes" : "Keep this time when the day changes"}
              onClick={() => doit("pin")} trailing={null} />
            <SheetRow i={3} icon="sliders" title="Move to…" sub={planned ? "Pick its place in the day" : "Done stops stay where they are"}
              disabled={!targets.length} onClick={() => setView("move")} />
            <SheetRow i={4} icon="down" iconClass="is-up" title="Move earlier"
              sub={begun ? "The day has begun: use Move to…" : "Swap with the stop before"}
              disabled={index === 0 || begun} onClick={() => doit("earlier")} trailing={null} />
            <SheetRow i={5} icon={votes ? "heartf" : "heart"} title="Vote"
              sub={votes ? `${votes} ${votes === 1 ? "vote" : "votes"} so far · tap again to take yours back` : "Tell the group you want this one"}
              onClick={() => doit("vote")} trailing={null} />
            <SheetRow i={6} icon="x" title="Remove" danger
              sub={stop.pinned ? "Unpin it first" : begun ? "The day has begun: Skip it instead" : `Take it off Day ${day + 1}`}
              disabled={stop.pinned || begun} onClick={() => doit("remove")} trailing={null} />
          </div>
        </>
      ) : (
        <div className="tt-trip-rows">
          <p className="tt-trip-sheet-lead">The day is re-timed around its new spot. One Undo puts it back.</p>
          {targets.map((t, k) => (
            <SheetRow key={t.to} i={k} lead={<span className="tt-trip-row-num tt-num">{t.to + 1}</span>} title={t.label} sub={t.sub}
              onClick={() => doit("move", { to: t.to })} trailing={null} />
          ))}
          <SheetRow i={targets.length} icon="chevl" title="Back" onClick={() => setView("menu")} trailing={null} />
        </div>
      )}
    </Sheet>
  );
}
