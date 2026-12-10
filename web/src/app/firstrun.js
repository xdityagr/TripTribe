// Owned by the first-run builder. main.jsx asks this module which first-run screen,
// if any, to show instead of the route, and calls onBoot once when the app starts.
// It ships in the first download, so it stays tiny: sign-in itself lives in auth.js.

// Shared links and the first-run screens themselves always open, even on a first visit.
// A trip is only reachable through a join link, so the joiner sees it before the welcome.
const OPEN = ["join", "story", "post", "user", "trip", "welcome", "onboarding"];
const GUEST = "tt.guest";
const REDIRECT = "tt.auth.redirect";
const safe = (f) => {
  try {
    return f();
  } catch {
    return null; // storage can be missing or blocked
  }
};

// "Look around first": this browser chose to stay a guest for now.
export const isGuest = () => safe(() => localStorage.getItem(GUEST)) === "1";
export const setGuest = (on = true) => safe(() => (on ? localStorage.setItem(GUEST, "1") : localStorage.removeItem(GUEST)));

// The profile is finished when an account has a username and a home, or a guest a home.
export const profileDone = (data) => !!data && !!data.home && (!data.account || !!data.account.username);

// "welcome" | "onboarding" | null (show the route).
export function firstRunView(data, root, guest = isGuest()) {
  if (!data || OPEN.includes(root) || profileDone(data)) return null;
  return data.account || guest ? "onboarding" : "welcome";
}

// Where to go once someone has signed in: finish the profile, or straight in.
export const afterSignIn = (data) => (profileDone(data) ? "home" : "onboarding");

// A sign-in that arrived with the page: an email link, or the way back from a Google
// redirect. onBoot notes it and tidies the address; the Welcome screen finishes it once
// /api/home has loaded, so the guest's session cookie exists before the token exchange.
let pending = null;
export const takePendingSignIn = () => {
  const job = pending;
  pending = null;
  return job;
};

// Runs once, before the first /api/home load.
export function onBoot({ go } = {}) {
  const href = safe(() => location.href) || "";
  if (/[?&#]oobCode=/.test(href) && /mode=signIn/.test(href)) {
    pending = { kind: "email", href };
    history.replaceState(history.state, "", location.pathname + "#welcome");
  } else if (safe(() => sessionStorage.getItem(REDIRECT))) {
    safe(() => sessionStorage.removeItem(REDIRECT));
    pending = { kind: "redirect" };
  }
  if (!pending) return;
  import("./auth.js").then((m) => m.warmUp()).catch(() => {}); // fetch Firebase meanwhile
  go?.("welcome");
}
