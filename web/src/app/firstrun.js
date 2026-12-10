// Owned by the first-run builder. main.jsx asks this module which first-run screen,
// if any, to show instead of the route, and calls onBoot once when the app starts.

// Routes that open straight away even on a first visit (shared links).
const OPEN = ["join", "story", "post", "user", "welcome", "onboarding"];

// "welcome" | "onboarding" | null (show the route).
export function firstRunView(data, root) {
  if (OPEN.includes(root)) return null;
  if (!data.home) return "onboarding";
  return null;
}

// Runs once before the first /api/home load (e.g. finishing an email sign-in link).
export function onBoot() {}
