import React, { useRef } from "react";
import { m } from "motion/react";
import { Pressable } from "../../kit/Pressable";
import { Button, IconButton } from "../../kit/Button";
import { TTIcon } from "../../kit/icons";
import { stagger } from "../../kit/motion.js";
import { cityPhoto, placePhoto } from "../../app/photos.js";
import { useSaved } from "../../app/saved.js";

// Saved cities (photo tiles, open the city guide) and saved places (rows, open the place).
export function Saved({ data, go, notify, suggestCity }) {
  const saved = useSaved();
  const latest = useRef(saved);
  latest.current = saved;
  const cities = saved.cities.filter((c) => data.cities?.[c]);
  const places = saved.places.map((id) => data.places?.[id]).filter(Boolean);

  const unsave = (kind, key, label) => {
    if (kind === "city") saved.toggleCity(key);
    else saved.togglePlace(key);
    notify(`${label} removed from saved`, {
      label: "Undo",
      onPress: () => (kind === "city" ? latest.current.toggleCity(key) : latest.current.togglePlace(key)),
    });
  };

  if (!cities.length && !places.length)
    return (
      <div className="tt-profile-saved-empty">
        <TTIcon name="heart" size={26} />
        <b>Nothing saved yet</b>
        <p>Tap the heart on a place or a city guide and it waits for you here.</p>
        {suggestCity && (
          <Button variant="secondary" icon="search2" onClick={() => go(`guide/${suggestCity}`)}>
            Explore {suggestCity}
          </Button>
        )}
      </div>
    );

  return (
    <>
      {cities.length > 0 && (
        <ul className="tt-profile-cities" role="list">
          {cities.map((c, i) => (
            <m.li key={c} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }}
              transition={{ delay: stagger(i), duration: 0.32, ease: [0.32, 0.72, 0, 1] }}>
              <Pressable className="tt-profile-city" onClick={() => go(`guide/${c}`)} aria-label={`${c} city guide`}>
                <img src={cityPhoto(c).src} alt="" loading="lazy" />
                <b>{c}</b>
                <small>{data.cities[c][0]}</small>
              </Pressable>
              <IconButton icon="heartf" label={`Remove ${c} from saved`} className="tt-profile-city-heart" size={18}
                onClick={() => unsave("city", c, c)} />
            </m.li>
          ))}
        </ul>
      )}
      {places.length > 0 && (
        <ul className="tt-profile-places" role="list">
          {places.map((p, i) => (
            <m.li key={p.id} className="tt-profile-place" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: stagger(i), duration: 0.3, ease: [0.32, 0.72, 0, 1] }}>
              <Pressable className="tt-profile-place-open" onClick={() => go(`place/${p.id}`)}>
                <img src={placePhoto(p).src} alt="" loading="lazy" />
                <span>
                  <b>{p.name}</b>
                  <small>
                    {p.tag} · {p.city}
                    {p.gem ? " · hidden gem" : ""}
                  </small>
                </span>
              </Pressable>
              <IconButton icon="heartf" label={`Remove ${p.name} from saved`} className="tt-profile-heart" size={20}
                onClick={() => unsave("place", p.id, p.name)} />
            </m.li>
          ))}
        </ul>
      )}
    </>
  );
}
