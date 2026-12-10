// Motion's springs as CSS easings, so a slide runs on the compositor: it keeps moving while the
// main thread is busy building the next screen. The curve is the same spring Motion solves.

// The navbar as it moved under Motion, measured frame by frame and fitted: Motion moved the lens
// inside its tab, which slid on the press spring, so on screen the springs combined into these.
export const NAV_SLIDE = {
  lensMove: { stiffness: 220, damping: 23 },
  lensSize: { stiffness: 320, damping: 29 },
  tabs: { stiffness: 420, damping: 28 },
};

const SETTLED = 0.001; // the spring is done once it can't stray further than this from the end
const POINTS = 60;

function solve({ stiffness, damping, mass = 1 }) {
  const w = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w * Math.sqrt(1 - zeta * zeta);
    const k = (zeta * w) / wd;
    return {
      at: (t) => 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + k * Math.sin(wd * t)),
      bound: (t) => Math.exp(-zeta * w * t) * Math.sqrt(1 + k * k),
    };
  }
  if (zeta === 1) {
    const at = (t) => 1 - Math.exp(-w * t) * (1 + w * t);
    return { at, bound: (t) => 1 - at(t) };
  }
  const r = w * Math.sqrt(zeta * zeta - 1);
  const a = (-zeta * w + r) / (2 * r), b = (zeta * w + r) / (2 * r);
  const at = (t) => 1 - b * Math.exp((-zeta * w + r) * t) + a * Math.exp((-zeta * w - r) * t);
  return { at, bound: (t) => 1 - at(t) };
}

// {duration (ms), points: positions 0..1 at even steps}: a unit step from rest.
export function springCurve(spring) {
  const { at, bound } = solve(spring);
  let ms = 1;
  while (bound(ms / 1000) >= SETTLED && ms < 3000) ms += 1;
  const points = [];
  for (let i = 0; i < POINTS; i += 1) points.push(i === 0 ? 0 : at(((i / (POINTS - 1)) * ms) / 1000));
  points[POINTS - 1] = 1;
  return { duration: ms, points };
}

const cache = new Map();

// {duration, easing}: the spring as a CSS linear() easing.
export function springEasing(spring) {
  const key = `${spring.stiffness}/${spring.damping}/${spring.mass ?? 1}`;
  if (!cache.has(key)) {
    const { duration, points } = springCurve(spring);
    const easing = `linear(${points.map((v) => +v.toFixed(4)).join(", ")})`;
    cache.set(key, { duration, easing });
  }
  return cache.get(key);
}

// Where a box has to start to look like it is still where it was (from) after moving to `to`:
// a translate and a width scale about its centre. null when it hardly moved.
export function slideFrom(from, to) {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const sx = from.width / to.width;
  if (Math.abs(dx) < 0.1 && Math.abs(from.width - to.width) < 0.1) return null;
  return { translate: `${dx.toFixed(2)}px 0px`, scale: `${sx.toFixed(6)} 1` };
}

// The spring's position at t seconds: 0 before it starts, 1 once it has settled.
export function springAt(spring) {
  const { at } = solve(spring);
  const { duration } = springCurve(spring);
  return (t) => (t <= 0 ? 0 : t * 1000 >= duration ? 1 : at(t));
}

const FRAMES = 40;

// Keyframes for the lens inside its tab while the tab itself slides (from -> to, on NAV_SLIDE.tabs):
// on screen the lens moves from lensFrom to the tab's box on its own springs, as it did under Motion.
// Each frame undoes the tab's slide at that moment, so the whole thing runs on the compositor.
export function lensFrames(lensFrom, tab) {
  const springsUsed = [NAV_SLIDE.tabs, NAV_SLIDE.lensMove, NAV_SLIDE.lensSize];
  const duration = Math.max(...springsUsed.map((s) => springCurve(s).duration));
  const [eT, eM, eS] = springsUsed.map(springAt);
  const cTo = tab.to.left + tab.to.width / 2;
  const cTabFrom = tab.from.left + tab.from.width / 2;
  const cLensFrom = lensFrom.left + lensFrom.width / 2;
  const s0 = tab.from.width / tab.to.width;
  const keyframes = [];
  for (let i = 0; i < FRAMES; i += 1) {
    const offset = i / (FRAMES - 1);
    const t = (offset * duration) / 1000;
    const kT = s0 + (1 - s0) * eT(t);
    const tabShift = (cTabFrom - cTo) * (1 - eT(t));
    const centre = cLensFrom + (cTo - cLensFrom) * eM(t);
    const width = lensFrom.width + (tab.to.width - lensFrom.width) * eS(t);
    const last = i === FRAMES - 1;
    keyframes.push({
      offset,
      translate: last ? "0px 0px" : `${((centre - cTo - tabShift) / kT).toFixed(2)}px 0px`,
      scale: last ? "1 1" : `${(width / (tab.to.width * kT)).toFixed(6)} 1`,
      easing: "linear",
    });
  }
  return { duration, keyframes };
}
