// Photo carousel maths: which slide is showing, the frame's shape, double taps and the
// heart burst. Pure functions.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The slide nearest the scroll position.
export function slideAt(scrollLeft, width, count) {
  if (!width || count < 1) return 0;
  return clamp(Math.round(scrollLeft / width), 0, count - 1);
}

// The scroll position that shows slide i.
export const slideLeft = (i, width, count) => clamp(i, 0, Math.max(0, count - 1)) * width;

// Width over height for the frame: the first photo's own shape, kept between 4:5 (portrait)
// and 1.91:1 (wide), like the big photo apps. Unknown sizes get 4:5.
export const RATIO = { min: 0.8, max: 1.91, fallback: 0.8 };
export function frameRatio(photos) {
  const first = (photos || []).find((p) => p && p.w > 0 && p.h > 0);
  if (!first) return RATIO.fallback;
  return Math.round(clamp(first.w / first.h, RATIO.min, RATIO.max) * 1000) / 1000;
}

// Two taps within `ms` and `px` of each other.
export function isDoubleTap(prev, next, { ms = 320, px = 32 } = {}) {
  if (!prev || !next) return false;
  return next.t - prev.t <= ms && Math.hypot(next.x - prev.x, next.y - prev.y) <= px;
}

// Sparks for the heart burst: evenly round the heart, alternating near and far.
export function burstSparks(n = 8, radius = 70) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? radius * 0.78 : radius;
    return { x: Math.round(Math.cos(a) * r), y: Math.round(Math.sin(a) * r), size: i % 2 ? 7 : 10 };
  });
}

// "2 / 5" for screen readers and the counter.
export const slideLabel = (i, count) => `Photo ${i + 1} of ${count}`;
