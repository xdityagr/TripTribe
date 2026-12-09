import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { api, Brand, Icon, Field, Modal, photo, dayDate } from "./ui";
import Workspace from "./workspace";
import Community from "./community";

import Journey, { cities } from "./journey";
import { Guide } from "./explore";
import { Discover } from "./discover";
import { IconSprite } from "./kit/icons";
import { MotionRoot } from "./kit/MotionRoot";
import { KitPage } from "./kit/KitPage";
function App() {
  const lastExploreView = useRef({});
  const [data, D] = useState(null),
    [route, R] = useState(location.hash.slice(1) || "home"),
    [saved, setSaved] = useState(() => {
      try {
        const v = JSON.parse(localStorage.getItem("triptribe.saved") || "[]");
        return Array.isArray(v) ? v : [];
      } catch {
        return [];
      }
    }),
    [msg, M] = useState(""),
    [story, Y] = useState(null),
    [profile, P] = useState(false);
  const reload = async () => D(await api("home"));
  const go = (x) => {
    location.hash = x;
    R(x);
    window.scrollTo(0, 0);
  };
  useEffect(() => {
    reload().catch((e) => M(e.message));
    const f = () => R(location.hash.slice(1) || "home");
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => M(""), 6500);
    return () => clearTimeout(id);
  }, [msg]);
  useEffect(() => {
    if (!data) return;
    if (route.startsWith("join/"))
      api(route, {})
        .then(async (r) => {
          await reload();
          go("trip/" + r.id);
        })
        .catch((e) => {
          M(e.message);
          go("home");
        });
    if (route.startsWith("story/")) {
      Y(null);
      api("stories/" + route.split("/")[1])
        .then(Y)
        .catch((e) => M(e.message));
    }
  }, [route, !!data]);
  if (route === "kit")
    return (
      <>
        <IconSprite />
        <KitPage />
      </>
    );
  if (!data)
    return (
      <main>
        <IconSprite />
        <Brand />
        <p role="status">{msg || "Opening your field guide…"}</p>
      </main>
    );
  const plan = (city) => go("plan/" + city + "/1");
  const planSelectedCity = (city, origin) => {
    const key = "triptribe.plan.v2." + city;
    try {
      const previous = JSON.parse(sessionStorage.getItem(key) || "{}");
      sessionStorage.setItem(
        key,
        JSON.stringify({
          ...previous,
          city,
          origin_id:
            origin ?? (previous.city === city ? previous.origin_id : ""),
        }),
      );
    } catch {}
    go("plan/" + city + "/2");
  };
  const explore = (city) => go("guide/" + city);
  const toggle = (city) => {
    const v = saved.includes(city)
      ? saved.filter((x) => x !== city)
      : [...saved, city];
    setSaved(v);
    try {
      localStorage.setItem("triptribe.saved", JSON.stringify(v));
    } catch {}
  };
  const [page, rawCity, rawStep] = route.split("/");
  const selected = cities.includes(rawCity) ? rawCity : cities[0];
  const step = [1, 2, 3].includes(Number(rawStep)) ? Number(rawStep) : 1;
  const links = [
    ["home", "Explore", "compass"],
    ["trips", "My trips", "bag"],
    ["community", "Community", "people"],
  ];
  const active = page === "trip" ? "trips" : page === "guide" ? "home" : page;
  const created = async (id) => {
    await reload();
    go("trip/" + id);
  };
  return (
    <>
      <IconSprite />
      <div
        className={
          "shell " +
          (page === "home" || page === "saved" ? "discovery-shell" : "")
        }
      >
        <header className="nav">
          <button
            className="brandbtn"
            aria-label="TripTribe home"
            onClick={() => go("home")}
          >
            <Brand />
          </button>
          <nav aria-label="Main navigation">
            {links.map(([r, label, icon]) => (
              <button
                key={r}
                aria-current={active === r ? "page" : undefined}
                onClick={() => go(r)}
              >
                <Icon name={icon} size={16} />
                {label}
              </button>
            ))}
          </nav>
          <div className="navactions">
            <button className="nav-new-trip" onClick={() => plan(cities[0])}>
              <Icon name="plus" size={15} /> New trip
            </button>
            <button
              className="header-save"
              aria-label="Saved places"
              aria-current={page === "saved" ? "page" : undefined}
              onClick={() => go("saved")}
            >
              <Icon name="heart" size={19} />
            </button>
            <button
              className="avatar"
              aria-label="Traveller profile"
              onClick={() => P(true)}
            >
              <Icon name="user" size={18} />
            </button>
          </div>
        </header>
        <main>
          {page === "plan" ? (
            <Journey
              key={selected}
              data={data}
              initial={selected}
              step={step}
              go={go}
              created={created}
            />
          ) : page === "guide" ? (
            <Guide
              key={selected}
              city={selected}
              data={data}
              saved={saved}
              toggle={toggle}
              plan={planSelectedCity}
              back={() => go("home")}
            />
          ) : route === "home" || route === "saved" ? (
            <Discover
              lastView={lastExploreView}
              planArea={planSelectedCity}
              key={route}
              data={data}
              explore={explore}
              saved={saved}
              toggle={toggle}
              onlySaved={route === "saved"}
            />
          ) : route === "trips" ? (
            <section>
              <div className="sectionhead">
                <h1>My trips</h1>
                <button className="primary" onClick={() => plan(cities[0])}>
                  New trip
                </button>
              </div>
              {!data.trips.length && (
                <p>
                  Your travel journals will appear here. Start with a
                  destination and the time you have.
                </p>
              )}
              <div className="destgrid">
                {data.trips.map((t) => (
                  <button
                    className="destcard"
                    key={t.id}
                    onClick={() => go("trip/" + t.id)}
                  >
                    <div className="pic">
                      <img src={photo(t.city)} alt="" />
                    </div>
                    <div className="placecap">
                      <span>
                        {t.city} · {dayDate(t.date, 0)}
                      </span>
                      <h3>{t.title}</h3>
                      <p>{t.duration} days</p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          ) : route.startsWith("trip/") ? (
            <Workspace
              key={route}
              id={route.split("/")[1]}
              data={data}
              notify={M}
              reload={reload}
            />
          ) : route === "community" ? (
            <Community data={data} notify={M} />
          ) : route.startsWith("story/") ? (
            <section>
              <h1>{story?.title || "Shared story"}</h1>
              {story && (
                <>
                  <p>
                    {story.city} · {story.visits.length} visits
                  </p>
                  {story.visits.map((v, i) => (
                    <p key={i}>{v}</p>
                  ))}
                  <div className="gallery">
                    {story.photos.map((x, i) => (
                      <img
                        key={i}
                        src={x.src}
                        alt={"Travel photo " + (i + 1)}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : (
            <button onClick={() => go("home")}>Open field guide</button>
          )}
        </main>
        <footer>
          <Brand />
          <span>India travel field guide</span>
        </footer>
      </div>
      {msg && (
        <div className="toast" role="status">
          {msg}
          <button aria-label="Dismiss" onClick={() => M("")}>
            <Icon name="close" size={15} />
          </button>
        </div>
      )}
      {page !== "plan" && (
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {[...links, ["saved", "Saved", "heart"]].map(([r, label, icon]) => (
            <button
              key={r}
              aria-current={active === r ? "page" : undefined}
              onClick={() => go(r)}
            >
              <Icon name={icon} size={20} />
              {label}
            </button>
          ))}
        </nav>
      )}
      {profile && (
        <Modal title="Traveller profile" close={() => P(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("profile", {
                  name: new FormData(e.target).get("name"),
                });
                await reload();
                P(false);
              } catch (x) {
                M(x.message);
              }
            }}
          >
            <Field label="Display name">
              <input
                name="name"
                required
                maxLength="40"
                defaultValue={data.name}
              />
            </Field>
            <p className="muted">
              This local profile belongs to this browser. Open a trip invite
              here to collaborate.
            </p>
            <h3>Travel DNA</h3>
            <p>
              {data.dna.pace
                ? data.dna.pace + " pace · " + data.dna.interests.join(", ")
                : "Save your preferences from a trip journal to personalise your next plan."}
            </p>
            <button className="primary">Save profile</button>
          </form>
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionRoot>
    <App />
  </MotionRoot>,
);
