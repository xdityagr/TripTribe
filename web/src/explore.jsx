import React, { useState } from "react";
import { Icon, photo } from "./ui";
export function Guide({ city, data, plan, back, saved, toggle }) {
  const [cat, setCat] = useState("All"),
    [open, setOpen] = useState("");
  const local = Object.values(data.places).filter((p) => p.city === city);
  return (
    <section className="city-guide">
      <button className="backlink" onClick={back}>
        <Icon name="back" />
        Explore destinations
      </button>
      <div
        className="guide-banner"
        style={{
          backgroundImage:
            "linear-gradient(90deg,#18231dde,transparent),url(" +
            photo(city) +
            ")",
        }}
      >
        <span className="micro">
          <Icon name="pin" size={15} />
          {data.cities[city][0]}
        </span>
        <h1>{city}</h1>
        <p>{data.cities[city][1]}</p>
        <div className="controls">
          <button className="cream" onClick={() => plan(city)}>
            Plan this trip <Icon name="arrow" size={16} />
          </button>
          <button
            aria-pressed={saved.includes(city)}
            className="guide-save"
            onClick={() => toggle(city)}
          >
            <Icon name="heart" />
            {saved.includes(city) ? "Saved" : "Save"}
          </button>
        </div>
      </div>
      <div className="collection-head">
        <h2>Places to explore</h2>
      </div>
      <div className="filter-pills">
        {["All", ...new Set(local.map((p) => p.tag))].map((k) => (
          <button key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="guide-places">
        {local
          .filter((p) => cat === "All" || cat === p.tag)
          .map((p) => (
            <article key={p.id}>
              <button
                aria-expanded={open === p.id}
                onClick={() => setOpen(open === p.id ? "" : p.id)}
              >
                <span className="spot-icon">
                  <Icon
                    name={
                      {
                        Nature: "leaf",
                        Heritage: "palace",
                        Food: "food",
                        Shopping: "bag",
                        Craft: "craft",
                        History: "clock",
                      }[p.tag]
                    }
                  />
                </span>
                <span>
                  <small>
                    {p.tag} · {p.minutes} min
                  </small>
                  <strong>{p.name}</strong>
                </span>
                <Icon name="down" size={16} />
              </button>
              {open === p.id && <p>{p.note}</p>}
            </article>
          ))}
      </div>
    </section>
  );
}
