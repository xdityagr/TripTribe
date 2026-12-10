import React from "react";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { distanceLabel } from "../place/near.js";
import { spotLine } from "./SearchBar";
import { SpotThumb } from "./Thumb";

const WHY = {
  webgl: {
    title: "This browser can't draw the map",
    text: "Map drawing (WebGL) is switched off or not supported here, so here are the same places as a list. Directions still open in Google Maps.",
  },
  offline: {
    title: "The map couldn't load",
    text: "You may be offline, or the map service is slow right now. Here are the same places as a list.",
  },
};

// No map: a calm note, then the places the map would show, nearest first.
export function MapFallback({ reason, title, sub, spots, selectedId, onSpot, onRetry, loading }) {
  const why = WHY[reason] || WHY.offline;
  return (
    <div className="tt-map-fallback">
      <div className="tt-map-fb-note">
        <span className="tt-map-fb-ic">
          <TTIcon name="mapoff" size={24} />
        </span>
        <div>
          <h2>{why.title}</h2>
          <p>{why.text}</p>
          {reason !== "webgl" && (
            <Pressable className="tt-map-btn is-soft tt-map-fb-retry" onClick={onRetry}>
              <TTIcon name="map" size={17} />
              Try the map again
            </Pressable>
          )}
        </div>
      </div>
      <div className="tt-map-fb-hd">
        <b>{title}</b>
        {sub && <small className="tt-num">{sub}</small>}
      </div>
      <ol className="tt-map-list is-fallback">
        {spots.map((s) => (
          <li key={s.id}>
            <Pressable className={"tt-map-row" + (selectedId === s.id ? " is-on" : "")} onClick={() => onSpot(s)}>
              <SpotThumb spot={s} size={50} />
              <span className="tt-map-row-tx">
                <b>{s.n ? `${s.n}. ` : ""}{s.name}</b>
                <small>{spotLine(s)}</small>
              </span>
              {s.km !== undefined && <span className="tt-map-row-km tt-num">{distanceLabel(s.km)}</span>}
            </Pressable>
          </li>
        ))}
        {!spots.length && loading && [0, 1, 2].map((i) => <li key={i} className="tt-map-skel is-row" aria-hidden="true" />)}
        {!spots.length && !loading && <li className="tt-map-empty">Nothing to list here yet. Pick a layer above, or search.</li>}
      </ol>
    </div>
  );
}
