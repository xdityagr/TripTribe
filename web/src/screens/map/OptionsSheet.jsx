import React from "react";
import { useApp } from "../../app/context.js";
import { addDays, rangeLabel, todayIso } from "../../app/format.js";
import { Pressable } from "../../kit/Pressable";
import { Sheet } from "../../kit/Sheet";
import { TTIcon } from "../../kit/icons";
import { ownCityPhoto } from "./photo.js";
import { CityThumb } from "./Thumb";

// What the map shows: one of your trips, where you are, or one of our cities.
export function OptionsSheet({ open, onClose, current, onPick, canLocate }) {
  const { data } = useApp();
  const today = todayIso();
  const trips = (data.trips || []).filter((t) => t.date && addDays(t.date, (t.duration || 1) - 1) >= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return (
    <Sheet open={open} onClose={onClose} title="Show on the map">
      {trips.length > 0 && (
        <>
          <h3 className="tt-map-opt-h">Your trips</h3>
          <div className="tt-map-opt-trips">
            {trips.map((t) => (
              <Pressable key={t.id} className={"tt-map-opt-trip" + (current.trip === t.id ? " is-on" : "")} aria-pressed={current.trip === t.id}
                onClick={() => onPick({ trip: t.id })}>
                <CityThumb name={t.city} size={52} icon="trips" />
                <span className="tt-map-opt-tx">
                  <b>{t.title || t.city}</b>
                  <small className="tt-num">{t.city} · {rangeLabel(t.date, t.duration || 1)}</small>
                </span>
                {current.trip === t.id && <TTIcon name="check" size={20} />}
              </Pressable>
            ))}
          </div>
        </>
      )}
      <h3 className="tt-map-opt-h">Explore</h3>
      {canLocate && (
        <Pressable className="tt-map-opt-trip" onClick={() => onPick({ near: true })}>
          <span className="tt-map-opt-th is-icon">
            <TTIcon name="locate" size={24} />
          </span>
          <span className="tt-map-opt-tx">
            <b>Around me</b>
            <small>Where you are right now</small>
          </span>
        </Pressable>
      )}
      <div className="tt-map-opt-cities">
        {Object.keys(data.cities || {}).map((name) => {
          const ph = ownCityPhoto(name);
          return (
            <Pressable key={name} className="tt-map-opt-city" onClick={() => onPick({ city: name })}>
              {ph ? (
                <span className="tt-map-opt-city-ph" style={{ backgroundImage: `url(${ph.small || ph.src})`, backgroundPosition: ph.position }} />
              ) : (
                <span className="tt-map-opt-city-ph is-icon">
                  <TTIcon name="city" size={28} />
                </span>
              )}
              <b>{name}</b>
            </Pressable>
          );
        })}
      </div>
    </Sheet>
  );
}
