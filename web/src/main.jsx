import React, { Suspense, memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./app/api.js";
import { setPlacePhotos } from "./app/photos.js";
import { fadeInPhotos } from "./app/fade.js";
import { AppContext } from "./app/context.js";
import { lazyScreen } from "./app/lazy.js";
import { IconSprite } from "./kit/icons";
import { MotionRoot } from "./kit/MotionRoot";
import { Toast } from "./kit/Toast";
import { GlassNav } from "./kit/GlassNav";
import { Screen } from "./kit/Screen";
import Home from "./screens/Home";
import Splash from "./screens/Splash";
import { firstRunView, onBoot } from "./app/firstrun.js";
import { idPath, routeFromHash } from "./app/ids.js";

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
const Welcome = lazyScreen(() => import("./screens/Welcome"));
const UserProfile = lazyScreen(() => import("./screens/UserProfile"));
const PeopleSearch = lazyScreen(() => import("./screens/PeopleSearch"));
const Activity = lazyScreen(() => import("./screens/Activity"));
const PostDetail = lazyScreen(() => import("./screens/PostDetail"));
const SCREENS = [Onboarding, TripScreen, PlanFlow, Trips, Place, CityGuide, Profile, MapScreen, Tribe, Story,
  UserProfile, PeopleSearch, Activity, PostDetail, Welcome];
const Loading = () => <div className="tt-screen" aria-busy="true" />;

const NO_NAV = ["plan", "onboarding", "place", "story", "join", "welcome", "user", "people", "activity", "post"];
// A link whose id isn't one the server makes opens Home instead (see app/ids.js).
const readHash = () => routeFromHash(location.hash).route;
const BAD_LINK = "That link isn't right. Check it and try again.";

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
    setPlacePhotos(d?.place_photos); // before any screen draws a place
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
    const first = firstRunView(data, readHash().split("/")[0]);
    if (first === "welcome") Welcome.preload().catch(() => {});
    if (first === "onboarding") Onboarding.preload().catch(() => {});
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 800));
    idle(() => SCREENS.forEach((s) => s.preload().catch(() => {})));
  }, [!!data]);

  useEffect(() => {
    onBoot({ reload, go, notify });
    reload().catch((e) => setFailed(e.message));
    if (routeFromHash(location.hash).refused) notify(BAD_LINK);
    const onHash = () => {
      const { route: next, refused } = routeFromHash(location.hash);
      if (refused) notify(BAD_LINK);
      setRoute(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [reload]);

  // Invite links: join the trip, then offer to claim a seat on the People tab.
  useEffect(() => {
    if (!data || !route.startsWith("join/")) return;
    Promise.resolve()
      .then(() => api(idPath("join", route.split("/")[1]), {}))
      .then(async (r) => {
        await reload();
        go(`trip/${r.id}/people`);
      })
      .catch((e) => {
        notify(e.message);
        go("home");
      });
  }, [route, !!data]);

  // The navbar follows `route` at once; the screens follow `shown`, which React renders in the
  // background in small slices, so the navbar's lens slides on free frames instead of stalling while
  // the next screen is built (it froze for 100ms+ on a phone).
  const shown = useDeferredValue(route);
  const plan = useCallback(() => go("plan"), [go]);
  const ctx = useMemo(() => ({ data, reload, route: shown, go, back, notify }), [data, reload, shown, go, back, notify]);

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
        <Splash failed={failed} onRetry={() => { setFailed(""); reload().catch((e) => setFailed(e.message)); }} />
      </div>
    );

  const parts = shown.split("/");
  const root = parts[0];
  // First open: the welcome (sign up or look around), then onboarding. firstrun.js decides.
  const first = firstRunView(data, root);
  const view = first || root;

  let content;
  switch (view) {
    case "welcome":
      content = <Welcome />;
      break;
    case "onboarding":
      content = <Onboarding />;
      break;
    case "user":
      content = <UserProfile username={parts[1]} />;
      break;
    case "people":
      content = <PeopleSearch section={parts[1]} />;
      break;
    case "activity":
      content = <Activity />;
      break;
    case "post":
      content = <PostDetail id={parts[1]} />;
      break;
    case "trips":
      content = <Trips />;
      break;
    case "story":
      content = <Story storyKey={parts[1]} />;
      break;
    case "plan":
      content = <PlanFlow route={shown} />;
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
      <Main showNav={showNav} screen={first || screenKey(shown)} ctx={ctx}>
        {content}
      </Main>
      <Toast message={toast?.text} action={toast?.action} onClose={() => setToast(null)} />
      {showNav && <Nav route={route} go={go} onPlan={plan} />}
    </AppContext.Provider>
  );
}

// The screen, redrawn only when what it shows changes (ctx carries the shown route and the data), so
// a tap on the navbar redraws the navbar alone first.
const Main = memo(
  function Main({ showNav, screen, children }) {
    return (
      <div className={"tt tt-app" + (showNav ? " has-nav" : "")}>
        <main className="tt-main">
          <Screen route={screen}>
            <Suspense fallback={<Loading />}>{children}</Suspense>
          </Screen>
        </main>
      </div>
    );
  },
  (a, b) => a.showNav === b.showNav && a.screen === b.screen && a.ctx === b.ctx,
);
const Nav = memo(GlassNav);

fadeInPhotos(document.getElementById("root"));
createRoot(document.getElementById("root")).render(
  <MotionRoot>
    <App />
  </MotionRoot>,
);
