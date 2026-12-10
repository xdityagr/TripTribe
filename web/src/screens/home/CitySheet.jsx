import React, { useMemo, useState } from "react";
import { Sheet } from "../../kit/Sheet";
import { Pressable } from "../../kit/Pressable";
import { TTIcon } from "../../kit/icons";
import { cityPhoto } from "../../app/photos.js";
import { homeCityList, searchCities } from "./cities.js";
import { followsPhone } from "./here.js";

// "Where are you?": pick any city by hand, or go back to the located one.
export function CitySheet({ open, onClose, current, manual, located, homeCities, catalogue, home, onChoose, onLocate }) {
  const [query, setQuery] = useState("");
  const all = useMemo(() => homeCityList(homeCities, catalogue), [homeCities, catalogue]);
  const list = searchCities(all, query).slice(0, 60);
  const following = followsPhone({ manual, located });
  const close = () => {
    setQuery("");
    onClose();
  };
  const pick = (city) => {
    onChoose(city);
    close();
  };
  return (
    <Sheet open={open} onClose={close} title="Where are you?">
      <div className="tt-citysheet">
        <label className="tt-citysheet-search">
          <TTIcon name="search" size={18} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a city" aria-label="Search a city"
            autoComplete="off" enterKeyHint="search" />
          {query && (
            <Pressable className="tt-citysheet-clear" aria-label="Clear search" onClick={() => setQuery("")}>
              <TTIcon name="x" size={14} />
            </Pressable>
          )}
        </label>
        {!query && (
          <div className="tt-citysheet-quick">
            <Pressable className={"tt-citysheet-row is-locate" + (following ? " is-on" : "")} onClick={() => { onLocate(); close(); }}>
              <span className="tt-citysheet-ic"><TTIcon name="locate" size={19} /></span>
              <span className="tt-citysheet-txt"><b>Use my location</b><small>Follow where this phone is</small></span>
              {following && <TTIcon name="check" size={18} />}
            </Pressable>
            {home && home !== current && (
              <Pressable className="tt-citysheet-row" onClick={() => pick(home)}>
                <span className="tt-citysheet-ic"><TTIcon name="home" size={19} /></span>
                <span className="tt-citysheet-txt"><b>{home}</b><small>Your home city</small></span>
              </Pressable>
            )}
          </div>
        )}
        <ul className="tt-citysheet-list" aria-label="Cities">
          {list.map((c) => {
            const photo = cityPhoto(c.name);
            const on = manual && c.name === current;
            return (
              <li key={c.name}>
                <Pressable className={"tt-citysheet-row" + (on ? " is-on" : "")} onClick={() => pick(c.name)} aria-pressed={on}>
                  {photo.fallback ? (
                    <span className="tt-citysheet-ic"><TTIcon name="pin" size={18} /></span>
                  ) : (
                    <img className="tt-citysheet-ph" src={photo.small || photo.src} alt="" loading="lazy" decoding="async" />
                  )}
                  <span className="tt-citysheet-txt"><b>{c.name}</b><small>{[c.state, c.code].filter(Boolean).join(" · ")}</small></span>
                  {on && <TTIcon name="check" size={18} />}
                </Pressable>
              </li>
            );
          })}
          {!list.length && <li className="tt-citysheet-none">No city called “{query}” yet.</li>}
        </ul>
      </div>
    </Sheet>
  );
}
