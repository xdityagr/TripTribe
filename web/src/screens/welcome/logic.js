// Pure pieces of the welcome screen (tested in logic.test.js).

// The photos the welcome drifts through, with where to centre each in a tall phone frame.
export const SLIDES = [
  { city: "Jaipur", x: "47%" },
  { city: "Udaipur", x: "30%" },
  { city: "Kochi", x: "63%" },
  { city: "Delhi", x: "45%" },
  { city: "Panaji", x: "50%" },
];

export const SLIDE_MS = 6500;
export const RESEND_S = 30;

export const nextSlide = (i, n = SLIDES.length) => (i + 1) % n;

// Seconds left before another link (or code) may be sent; 0 when it may.
export function waitLeft(sentAt, now, wait = RESEND_S) {
  if (!sentAt) return 0;
  return Math.max(0, Math.ceil(wait - (now - sentAt) / 1000));
}

// "0:07"
export const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

const FIRST_RUN = ["welcome", "onboarding"];

// Where to return after signing in from a welcome opened on purpose: the last screen
// in the navigation stack that isn't part of the first run.
export function returnRoute(stack) {
  const list = Array.isArray(stack) ? stack : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const r = String(list[i] || "");
    if (r && !FIRST_RUN.includes(r.split("/")[0])) return r;
  }
  return "home";
}

// The toast after signing in.
export function signedInNote({ first, merged, returning }) {
  const who = first ? `, ${first}` : "";
  if (returning && merged) return `Welcome back${who}. Trips from this phone are in your account now.`;
  if (returning) return `Welcome back${who}.`;
  return null; // new accounts go on to onboarding, which says hello itself
}
