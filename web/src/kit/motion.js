// Motion values from spec section 6. Tune on a real phone, here only.

export const springs = {
  press: { type: "spring", stiffness: 500, damping: 30 },
  lens: { type: "spring", stiffness: 380, damping: 32 },
  sheet: { type: "spring", stiffness: 420, damping: 40 },
};

export const push = { duration: 0.42, ease: [0.32, 0.72, 0, 1], behindOffset: "-30%" };

const STEP = 0.03;
const MAX_STAGGERED = 6;

export function stagger(i) {
  return Math.round(Math.min(i, MAX_STAGGERED - 1) * STEP * 100) / 100;
}

export function shouldDismissSheet(offsetY, velocityY, height) {
  return offsetY > height * 0.3 || velocityY > 800;
}

export function shouldSwipeBack(dx, vx, width) {
  return dx > width * 0.35 || vx > 600;
}
