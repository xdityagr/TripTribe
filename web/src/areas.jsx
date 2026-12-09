import React, { useState } from "react";
import { Icon } from "./ui";

// Landmark numbers are the stable IDs from the editorial city catalogue.
// Positions belong to the illustrated overview. Street view uses the recorded coordinates.
const guides = {
  Udaipur: [
    ["Lakefront", [2, 3, 1], 38, 66],
    ["Old city", [5, 6], 71, 47],
    ["Shilpgram", [4], 29, 24],
  ],
  Kochi: [
    ["Fort Kochi", [1, 6], 28, 24],
    ["Burgher Street", [4, 5], 38, 63],
    ["Mattancherry", [2, 3], 73, 50],
  ],
  Jaipur: [
    ["Pink City", [1, 2, 3, 8], 39, 51],
    ["Amer", [4, 6, 10, 5], 72, 22],
    ["Ram Niwas", [7, 9, 12], 58, 76],
    ["Jawahar Circle", [11], 22, 85],
  ],
  Panaji: [
    ["Fontainhas", [1, 6], 72, 63],
    ["Mandovi", [2, 3, 4], 48, 28],
    ["Campal", [5], 23, 56],
  ],
  Mysuru: [
    ["Palace quarter", [1, 3, 6], 47, 63],
    ["Market district", [2, 5], 27, 25],
    ["Karanji Lake", [4], 78, 47],
  ],
  Delhi: [
    ["Nizamuddin", [1, 2], 73, 62],
    ["Lodhi district", [4, 5, 6], 27, 67],
    ["Pragati Maidan", [3], 58, 26],
  ],
};
export function areasFor(city, places) {
  return guides[city].map(([name, ids, x, y]) => ({
    name,
    x,
    y,
    places: ids.map((i) => places[city.toLowerCase() + "-" + i]),
  }));
}
export const feeLabel = (amount) =>
  amount ? "₹" + amount.toLocaleString("en-IN") : "Free";
function duration(n) {
  const h = Math.floor(n / 60),
    m = n % 60;
  return [h && h + "h", m && m + "m"].filter(Boolean).join(" ");
}
function metrics(area) {
  const fees = area.places.map((p) => p.fee);
  return {
    count: area.places.length,
    fees:
      Math.min(...fees) === Math.max(...fees)
        ? feeLabel(fees[0])
        : "₹" + Math.min(...fees) + "–" + Math.max(...fees),
    visiting: duration(area.places.reduce((n, p) => n + p.minutes, 0)),
    tags: [...new Set(area.places.map((p) => p.tag))].join(", "),
  };
}

function AreaSketch({ city, areas, active, choose }) {
  const shapes = {
    Udaipur:
      "M-30 99Q49 69 84 105T133 122Q179 129 189 155T213 195Q214 214 175 230L185 264H-30Z",
    Kochi:
      "M0 0H480V65Q378 38 368 93T331 192L294 260H249Q292 193 291 131T320 71Q252 46 170 44T0 64Z",
    Panaji: "M-20 15Q80 69 181 40T360 32Q427 47 480 34V0H-20Z",
    Mysuru: "M352 105Q416 89 422 133T400 171Q374 180 366 150T352 105Z",
    Delhi: "M421 -5Q405 55 439 123T417 260H447Q471 191 456 139T449-5Z",
    Jaipur: "M315 65Q352 73 337 91T309 94Q298 82 315 65Z",
  };
  return (
    <div className="area-sketch">
      <svg
        className="map-paper"
        viewBox="0 0 460 250"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="blocks"
            width="57"
            height="38"
            patternTransform="rotate(-22)"
            patternUnits="userSpaceOnUse"
          >
            <rect width="57" height="38" fill="#e9e6dc" />
            <rect x="2" y="2" width="32" height="15" rx="2" fill="#deddd3" />
            <rect x="37" y="2" width="17" height="31" rx="3" fill="#e0dcd1" />
            <rect x="3" y="20" width="29" height="14" rx="2" fill="#e0e0d6" />
            <path d="M0 0h57M0 0v38" stroke="#fbf9ed" strokeWidth="4" />
          </pattern>
        </defs>
        <rect width="460" height="250" fill="url(#blocks)" />
        <g fill="#b5c9aa" opacity=".82">
          <path d="M-8 43 60 10 93 30 65 59 12 72Z" />
          <path d="m270 160 49-27 26 16-11 43-44 11Z" />
          <path d="m400-8 43 4 23 51-51-3Z" />
        </g>
        <g fill="none" stroke="#fcfaef" strokeWidth="8">
          <path d="M-10 216Q83 136 176 126T313 95Q396 81 477 12" />
          <path d="M105-11Q119 62 165 108T243 257" />
          <path d="M-15 78Q75 94 119 69T229 42Q307 44 345-8" />
          <path d="M301-8Q264 70 306 117T400 262" />
        </g>
        <path
          d={shapes[city]}
          fill="#a9cbd0"
          stroke="#f4f7e9"
          strokeWidth="4"
        />
        {areas.map((area, i) => (
          <path
            key={area.name}
            style={{ cursor: "pointer" }}
            onClick={() => choose(i)}
            transform={`translate(${area.x * 4.6} ${area.y * 2.5}) rotate(${i * 49 - 18})`}
            d="M-49-7 -31-28 5-33 42-21 50 5 34 28 3 34-36 22Z"
            fill={i === active ? "#e18a4e" : "#94a891"}
            fillOpacity={i === active ? ".42" : ".18"}
            stroke={i === active ? "#925d3f" : "#859681"}
            strokeWidth={i === active ? "1.8" : "1"}
            strokeDasharray={i === active ? undefined : "4 3"}
          />
        ))}
      </svg>
      {areas.map((area, i) => (
        <button
          key={area.name}
          aria-pressed={active === i}
          aria-label={"Preview " + area.name}
          className={"area-pin pin-" + i}
          style={{ left: area.x + "%", top: area.y + "%" }}
          onClick={() => choose(i)}
        >
          <i />
          <span>{area.name}</span>
        </button>
      ))}
      <span className="map-key">Illustrated area guide</span>
      <span className="map-north">
        <Icon name="compass" size={17} /> N
      </span>
    </div>
  );
}
export function AreaPanel({ city, areas, active, choose, plan }) {
  const [mode, setMode] = useState("areas"),
    [other, setOther] = useState(null);
  const area = areas[active],
    p = area.places[0],
    comparison =
      areas[
        other !== null && other !== active ? other : (active + 1) % areas.length
      ];
  const bbox = [
    p.lon - 0.014,
    p.lat - 0.007,
    p.lon + 0.014,
    p.lat + 0.007,
  ].join(",");
  return (
    <section className="map-panel" aria-label="Area selection">
      <div className="map-bar">
        <h2>Area preview</h2>
        <button
          onClick={() => setMode(mode === "compare" ? "areas" : "compare")}
        >
          <Icon name={mode === "compare" ? "back" : "sliders"} size={14} />
          {mode === "compare" ? "Back" : "Compare"}
        </button>
      </div>
      {mode === "compare" ? (
        <div className="area-comparison">
          <h3>Compare areas</h3>
          <label>
            Compare {area.name} with{" "}
            <select
              aria-label="Comparison area"
              value={comparison.name}
              onChange={(e) =>
                setOther(areas.findIndex((a) => a.name === e.target.value))
              }
            >
              {areas
                .filter((a) => a !== area)
                .map((a) => (
                  <option key={a.name}>{a.name}</option>
                ))}
            </select>
          </label>
          <table>
            <thead>
              <tr>
                <td />
                <th>{area.name}</th>
                <th>{comparison.name}</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Places", "count"],
                ["Stop cost¹", "fees"],
                ["Time at stops", "visiting"],
                ["Interests", "tags"],
              ].map(([label, k]) => (
                <tr key={k}>
                  <th>{label}</th>
                  <td>{metrics(area)[k]}</td>
                  <td>{metrics(comparison)[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            ¹ Estimated per person, per stop. Time excludes transfers.
          </small>
          <button
            className="map-start"
            onClick={() => {
              choose(areas.indexOf(comparison));
              setMode("areas");
            }}
          >
            Preview {comparison.name}
            <Icon name="arrow" size={15} />
          </button>
        </div>
      ) : (
        <>
          {mode === "street" ? (
            <div className="street-map">
              <iframe
                key={p.id}
                title={"Street map of " + area.name}
                src={
                  "https://www.openstreetmap.org/export/embed.html?bbox=" +
                  encodeURIComponent(bbox) +
                  "&layer=mapnik&marker=" +
                  p.lat +
                  "%2C" +
                  p.lon
                }
                loading="lazy"
              />
              <a
                href={
                  "https://www.openstreetmap.org/?mlat=" +
                  p.lat +
                  "&mlon=" +
                  p.lon +
                  "#map=15/" +
                  p.lat +
                  "/" +
                  p.lon
                }
                target="_blank"
                rel="noreferrer"
              >
                Open street map <Icon name="diagonal" size={13} />
              </a>
            </div>
          ) : (
            <AreaSketch
              city={city}
              areas={areas}
              active={active}
              choose={choose}
            />
          )}
          <div className="area-detail">
            <div className="area-title">
              <h3>{area.name}</h3>
              <button
                className="street-switch"
                onClick={() => setMode(mode === "street" ? "areas" : "street")}
              >
                <Icon name="map" size={14} />
                {mode === "street" ? "Area guide" : "Street map"}
              </button>
            </div>
            <p>{area.places.map((p) => p.name).join(" · ")}</p>
            <div className="area-facts">
              <span>
                <Icon name="pin" size={15} />
                {area.places.length}{" "}
                {area.places.length === 1 ? "place" : "places"}
              </span>
              <span>
                <Icon name="clock" size={15} />
                {metrics(area).visiting} visiting
              </span>
            </div>
            <button className="map-start" onClick={() => plan(city, p.id)}>
              Start my trip here <Icon name="arrow" size={16} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
