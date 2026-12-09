import React, { useEffect, useRef, useState } from "react";
import { Icon, photo, time } from "./ui";
import { AreaPanel, areasFor, feeLabel } from "./areas";

const sequence = ["Kochi", "Udaipur", "Jaipur", "Panaji", "Mysuru", "Delhi"];
const features = {
  Kochi: [
    "Fort Kochi at dusk",
    "Watch the fishing nets from the promenade as the light fades.",
  ],
  Udaipur: [
    "Along Lake Pichola",
    "Explore the ghats, palace courtyards and kitchens of the old city.",
  ],
  Jaipur: [
    "Inside the Pink City",
    "Find a morning route through Jaipur’s palaces and arcaded markets.",
  ],
  Panaji: [
    "A walk in Fontainhas",
    "Follow painted lanes from the Latin Quarter to the Mandovi.",
  ],
  Mysuru: [
    "Mysuru’s palace quarter",
    "Pair a palace visit with flowers, spices and a tiffin stop.",
  ],
  Delhi: [
    "The gardens of Delhi",
    "Spend a day between garden tombs, shaded paths and market kitchens.",
  ],
};
const categoryIcon = {
  Heritage: "palace",
  Food: "food",
  Shopping: "bag",
  History: "clock",
  Craft: "craft",
  Nature: "leaf",
};
function Search({ data, onSelect }) {
  const [query, setQuery] = useState(""),
    [focused, setFocused] = useState(false);
  const input = useRef(null),
    q = query.trim().toLocaleLowerCase();
  const hits = q
    ? sequence.flatMap((city) => {
        const areas = areasFor(city, data.places);
        const cityHit = (city + " " + data.cities[city][0])
          .toLowerCase()
          .includes(q)
          ? [{ city, index: 0, label: city, type: data.cities[city][0] }]
          : [];
        return [
          ...cityHit,
          ...areas.flatMap((area, index) => [
            ...(area.name.toLowerCase().includes(q)
              ? [{ city, index, label: area.name, type: city }]
              : []),
            ...area.places
              .filter((p) => (p.name + " " + p.tag).toLowerCase().includes(q))
              .map((p) => ({
                city,
                index,
                label: p.name,
                type: city,
                place: p.id,
              })),
          ]),
        ];
      })
    : [];
  function pick(hit) {
    onSelect(hit);
    setQuery("");
    setFocused(false);
    input.current.blur();
  }
  return (
    <div
      className="travel-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (hits[0]) pick(hits[0]);
        }}
      >
        <Icon name="search" size={18} />
        <input
          ref={input}
          type="search"
          value={query}
          onFocus={() => setFocused(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setFocused(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setFocused(false);
              input.current.blur();
            }
          }}
          aria-label="Search cities, areas and places"
          placeholder="Search cities, areas, places…"
        />
      </form>
      {focused && q && (
        <div className="travel-results" aria-label="Search matches">
          {hits.slice(0, 8).map((h) => (
            <button
              key={h.city + h.label + (h.place || "")}
              onClick={() => pick(h)}
            >
              <Icon name="pin" size={16} />
              <span>
                {h.label}
                <small>{h.type}</small>
              </span>
              <Icon name="chevron" size={14} />
            </button>
          ))}
          {!hits.length && <p>No matches in the six city guides.</p>}
        </div>
      )}
    </div>
  );
}
function Saved({ data, saved, explore, toggle }) {
  return (
    <section className="saved-view">
      <h1>Saved places</h1>
      {!saved.length ? (
        <p>Tap the heart on a destination to save it here.</p>
      ) : (
        <div className="saved-grid">
          {saved
            .filter((c) => sequence.includes(c))
            .map((c) => (
              <article key={c}>
                <img src={photo(c)} alt="" />
                <button
                  className="photo-heart"
                  aria-label={"Unsave " + c}
                  aria-pressed="true"
                  onClick={() => toggle(c)}
                >
                  <Icon name="heart" />
                </button>
                <button className="saved-open" onClick={() => explore(c)}>
                  <span>
                    <small>{data.cities[c][0]}</small>
                    {c}
                  </span>
                  <Icon name="arrow" />
                </button>
              </article>
            ))}
        </div>
      )}
    </section>
  );
}
export function Discover({
  lastView,
  data,
  explore,
  saved,
  toggle,
  planArea,
  onlySaved,
}) {
  const [city, setCity] = useState(lastView.current.city ?? "Kochi"),
    [active, setActive] = useState(lastView.current.active ?? 0),
    [mobileMap, setMobileMap] = useState(lastView.current.mobileMap ?? false),
    [opened, setOpened] = useState("");
  const [category, setCategory] = useState(lastView.current.category ?? "All");
  useEffect(() => {
    lastView.current = { city, active, mobileMap, category };
  }, [lastView, city, active, mobileMap, category]);
  const placesBlock = useRef(null),
    cityRail = useRef(null);
  const areas = areasFor(city, data.places),
    area = areas[active],
    visibleCities = sequence.filter(
      (c) =>
        category === "All" ||
        (category === "Coastal"
          ? ["Kochi", "Panaji"].includes(c)
          : ["Jaipur", "Delhi", "Mysuru", "Udaipur"].includes(c)),
    );
  function chooseCity(c, i = 0) {
    setCity(c);
    setActive(i);
    setOpened("");
  }
  function chooseArea(i) {
    setActive(i);
    setOpened("");
  }
  function filter(value) {
    setCategory(value);
    const pool =
      value === "Coastal"
        ? ["Kochi", "Panaji"]
        : value === "Heritage"
          ? ["Udaipur", "Jaipur", "Mysuru", "Delhi"]
          : sequence;
    if (!pool.includes(city)) chooseCity(pool[0]);
  }
  function pick(hit) {
    setCategory("All");
    chooseCity(hit.city, hit.index);
    setMobileMap(true);
    if (hit.place) {
      setOpened(hit.place);
      requestAnimationFrame(() =>
        placesBlock.current?.scrollIntoView({
          block: "start",
          behavior: "instant",
        }),
      );
    }
  }
  useEffect(() => {
    const rail = cityRail.current;
    const chip = rail?.querySelector('[aria-pressed="true"]');
    if (chip)
      rail.scrollLeft +=
        chip.getBoundingClientRect().left -
        rail.getBoundingClientRect().left -
        (rail.clientWidth - chip.offsetWidth) / 2;
  }, [city]);
  if (onlySaved)
    return (
      <Saved data={data} saved={saved} explore={explore} toggle={toggle} />
    );
  return (
    <section className="studio">
      <div className="discover-heading">
        <div>
          <h1>
            Discover India<span>.</span>
          </h1>
        </div>
        <Search data={data} onSelect={pick} />
      </div>
      <div className="cities-bar">
        <div className="city-strip" ref={cityRail} aria-label="Destinations">
          {visibleCities.map((c) => (
            <button
              key={c}
              aria-label={"Preview " + c}
              aria-pressed={city === c}
              onClick={() => chooseCity(c)}
            >
              <span className="city-thumb">
                <img src={photo(c)} alt="" />
              </span>
              <span>{c}</span>
            </button>
          ))}
        </div>
        <div className="city-filter">
          <Icon name="sliders" size={15} />
          <select
            value={category}
            aria-label="Destination collection"
            onChange={(e) => filter(e.target.value)}
          >
            <option value="All">All destinations</option>
            <option>Coastal</option>
            <option>Heritage</option>
          </select>
          <Icon name="down" size={13} />
        </div>
      </div>
      <div className="view-toggle" aria-label="Destination view">
        <button aria-pressed={!mobileMap} onClick={() => setMobileMap(false)}>
          <Icon name="compass" size={15} /> Spotlight
        </button>
        <button aria-pressed={mobileMap} onClick={() => setMobileMap(true)}>
          <Icon name="map" size={15} /> Area map
        </button>
      </div>
      <div
        className={
          "studio-stage " + (mobileMap ? "show-map" : "show-spotlight")
        }
      >
        <article
          className={"cinema-card cinema-" + city.toLowerCase()}
          key={city}
        >
          <img
            className="cinema-image"
            src={city === "Udaipur" ? "/lake.webp" : photo(city)}
            alt={city + " destination artwork"}
            fetchPriority="high"
          />
          <div className="cinema-top">
            <span>
              <Icon name="pin" size={15} />
              {city}, {data.cities[city][0]}
            </span>
            <button
              className="photo-heart"
              aria-label={(saved.includes(city) ? "Unsave " : "Save ") + city}
              aria-pressed={saved.includes(city)}
              onClick={() => toggle(city)}
            >
              <Icon name="heart" size={18} />
            </button>
          </div>
          <div className="cinema-bottom">
            <h2>{features[city][0]}</h2>
            <p>{features[city][1]}</p>
            <div className="feature-actions">
              <button onClick={() => planArea(city)} className="white-action">
                Plan a trip <Icon name="arrow" size={16} />
              </button>
              <button onClick={() => explore(city)} className="glass-action">
                City guide <Icon name="diagonal" size={15} />
              </button>
            </div>
          </div>
        </article>
        <AreaPanel
          key={city}
          city={city}
          areas={areas}
          active={active}
          choose={chooseArea}
          plan={planArea}
        />
      </div>
      <section className="local-stops" ref={placesBlock}>
        <div className="stops-heading">
          <h2>Inside {area.name}</h2>
          <button onClick={() => explore(city)}>
            Full city guide <Icon name="arrow" size={15} />
          </button>
        </div>
        <div className="stops-grid">
          {area.places.map((p) => (
            <article key={p.id}>
              <button
                className="spot-row"
                aria-expanded={opened === p.id}
                onClick={() => setOpened(opened === p.id ? "" : p.id)}
              >
                <span className={"spot-symbol tag-" + p.tag}>
                  <Icon name={categoryIcon[p.tag]} />
                </span>
                <span>
                  <small>{p.tag}</small>
                  <strong>{p.name}</strong>
                  <small>
                    {p.minutes} min ·{" "}
                    {p.fee ? feeLabel(p.fee) + " estimated" : "Free"}
                  </small>
                </span>
                <Icon name={opened === p.id ? "minus" : "plus"} size={14} />
              </button>
              {opened === p.id && (
                <div className="spot-extra">
                  <p>{p.note}</p>
                  <small>
                    Indicative hours · {time(p.opens)} – {time(p.closes)}
                  </small>
                  <button onClick={() => planArea(city, p.id)}>
                    Start here <Icon name="arrow" size={14} />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}
