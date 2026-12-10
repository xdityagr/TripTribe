import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./app/api.js";
import { AppContext } from "./app/context.js";
import { lazyScreen } from "./app/lazy.js";
import { IconSprite } from "./kit/icons";
import { MotionRoot } from "./kit/MotionRoot";
import { Toast } from "./kit/Toast";
import { GlassNav } from "./kit/GlassNav";
import { Screen } from "./kit/Screen";
import Home from "./screens/Home";

// Home ships in the first download; every other screen is its own chunk.
const KitPage = lazyScreen(() => import("./kit/KitPage").then((m) => ({ default: m.KitPage })));
const Onboarding = lazyScreen(() => import("./screens/Onboarding"));
const Profile = lazyScreen(() => import("./screens/Profile"));
const Trips = lazyScreen(() => import("./screens/Trips"));
const Story = lazyScreen(() => import("./screens/Story"));
const PlanFlow = lazyScreen(() => import("./screens/PlanFlow"));
const TripScreen = lazyScreen(() => import("./screens/trip/TripScreen"));
const Place = lazyScreen(() => import("./screens/Place"));
const CityGuide = lazyScreen(() => import("./screens/CityGuide"));
const MapScreen = lazyScreen(() => import("./screens/MapScreen"));
const Tribe = lazyScreen(() => import("./screens/Tribe"));
const SCREENS = [Onboarding, TripScreen, PlanFlow, Trips, Place, CityGuide, Profile, MapScreen, Tribe, Story];
const Loading = () => <div className="tt-screen" aria-busy="true" />;

const NO_NAV = ["plan", "onboarding", "place", "story", "join"];
const readHash = () => decodeURIComponent(location.hash.slice(1)) || "home";

// The key Screen animates on: trip tabs switch inside one screen, so they share a key.
const screenKey = (route) => {
  const [root, a] = route.split("/");
  return root === "trip" ? `trip/${a}` : route;
};

function App() {
  const [data, setData] = useState(null);
  const [route, setRoute] = useState(readHash);
  const [toast, setToast] = useState(null);
  const [failed, setFailed] = useState("");

  const reload = useCallback(async () => {
    const d = await api("home");
    setData(d);
    return d;
  }, []);
  const go = useCallback((next) => {
    if (readHash() !== next) location.hash = next;
    setRoute(next);
  }, []);
  const back = useCallback(
    (fallback = "home") => {
      let stack = [];
      try {
        stack = JSON.parse(sessionStorage.getItem("tt.navstack")) || [];
      } catch {}
      if (stack.length > 1) history.back();
      else go(fallback);
    },
    [go],
  );
  const notify = useCallback((text, action) => setToast(text ? { text, action } : null), []);

  // Fetch the other screens once the first one is up, so later taps never wait.
  useEffect(() => {
    if (!data) return;
    if (!data.home) Onboarding.preload().catch(() => {});
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 800));
    idle(() => SCREENS.forEach((s) => s.preload().catch(() => {})));
  }, [!!data]);

  useEffect(() => {
    reload().catch((e) => setFailed(e.message));
    const onHash = () => setRoute(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [reload]);

  // Invite links: join the trip, then offer to claim a seat on the People tab.
  useEffect(() => {
    if (!data || !route.startsWith("join/")) return;
    api(route, {})
      .then(async (r) => {
        await reload();
        go(`trip/${r.id}/people`);
      })
      .catch((e) => {
        notify(e.message);
        go("home");
      });
  }, [route, !!data]);

  const ctx = useMemo(() => ({ data, reload, route, go, back, notify }), [data, reload, route, go, back, notify]);

  if (route === "kit")
    return (
      <>
        <IconSprite />
        <Suspense fallback={null}>
          <KitPage />
        </Suspense>
      </>
    );

  if (!data)
    return (
      <div className="tt tt-app">
        <IconSprite />
        <div className="tt-splash" role="status">
          <span className="tt-splash-word">TripTribe</span>
          <span className="tt-mute">{failed || "Opening your field guide…"}</span>
        </div>
      </div>
    );

  const parts = route.split("/");
  const root = parts[0];
  const needsOnboarding = !data.home && !["join", "story", "onboarding"].includes(root);
  const view = needsOnboarding ? "onboarding" : root;

  let content;
  switch (view) {
    case "onboarding":
      content = <Onboarding />;
      break;
    case "trips":
      content = <Trips />;
      break;
    case "story":
      content = <Story storyKey={parts[1]} />;
      break;
    case "plan":
      content = <PlanFlow route={route} />;
      break;
    case "trip":
      content = <TripScreen id={parts[1]} tab={parts[2] || "plan"} />;
      break;
    case "place":
      content = <Place id={parts[1]} />;
      break;
    case "guide":
      content = <CityGuide city={parts[1]} />;
      break;
    case "map":
      content = <MapScreen />;
      break;
    case "community":
      content = <Tribe />;
      break;
    case "profile":
    case "saved":
      content = <Profile section={view === "saved" ? "saved" : parts[1]} />;
      break;
    case "join":
      content = (
        <div className="tt-splash" role="status">
          <span className="tt-splash-word">Joining…</span>
        </div>
      );
      break;
    default:
      content = <Home />;
  }
  const showNav = !NO_NAV.includes(view);

  return (
    <AppContext.Provider value={ctx}>
      <IconSprite />
      <div className={"tt tt-app" + (showNav ? " has-nav" : "")}>
        <main className="tt-main">
          <Screen route={needsOnboarding ? "onboarding" : screenKey(route)}>
            <Suspense fallback={<Loading />}>{content}</Suspense>
          </Screen>
        </main>
      </div>
      <Toast message={toast?.text} action={toast?.action} onClose={() => setToast(null)} />
      {showNav && <GlassNav route={route} go={go} onPlan={() => go("plan")} />}
    </AppContext.Provider>
  );
}

createRoot(document.getElementById("root")).render(
  <MotionRoot>
    <App />
  </MotionRoot>,
);
