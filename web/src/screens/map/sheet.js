// The Map's bottom sheets: where they rest (detents), where a drag lands, and how the camera
// keeps clear of them. Heights are px from the bottom edge of the screen. Pure functions.

export const DETENTS = ["peek", "half", "full"];

// { peek, half, full } for a sheet on a screen `screen` px tall.
//   top:     how far down the screen the sheet may reach at full height (under the layer chips)
//   grab:    its drag strip (handle and header); rest: what else peek shows (the rail)
//   clear:   room it keeps at the bottom (the navbar over it, or the safe area)
//   half:    the middle rest, as a share of the screen
//   content: the sheet's whole height when it should not grow past its content (the place card)
export function sheetDetents({ screen, top, grab, rest = 0, clear = 0, half = 0.5, content = null }) {
  const full = Math.max(0, Math.round(screen - top));
  const peek = Math.min(full, Math.round(grab + rest + clear));
  let mid = Math.round(Math.min(full, Math.max(peek + 120, screen * half)));
  let max = full;
  if (content != null && Number.isFinite(content)) {
    max = Math.min(full, Math.max(peek, Math.round(content)));
    mid = Math.min(mid, max);
  }
  return { peek, half: mid, full: max };
}

// The detents that are really different heights, lowest first (a short card's half and full
// can be the same height).
export function distinct(detents) {
  return DETENTS.filter((name, i) => i === 0 || detents[name] > detents[DETENTS[i - 1]] + 1);
}

// Where a released drag rests. velocity is px/s, positive while the sheet moves down. As on
// iOS the release is projected forward, so a flick carries on to the next detent (or further);
// a sheet that may close closes when flung, or let go well below its peek.
export function snapDetent(height, velocity, detents, { closable = false } = {}) {
  const ahead = height - velocity * 0.2;
  if (closable && (ahead < detents.peek * 0.6 || (height < detents.peek - 24 && velocity > 250))) return "close";
  let best = "peek";
  for (const name of distinct(detents)) {
    if (Math.abs(detents[name] - ahead) < Math.abs(detents[best] - ahead)) best = name;
  }
  return best;
}

// A tap on the handle: one detent up, and from the top back down to peek.
export function nextDetent(snap, detents) {
  const order = distinct(detents);
  const at = order.indexOf(snap);
  const i = at >= 0 ? at : order.findIndex((n) => detents[n] >= detents[snap]);
  return order[(i + 1) % order.length];
}

// The detent a sheet shows as resting at, for a height that may have changed under it.
export const restHeight = (snap, detents) => detents[snap] ?? detents.peek;

// Padding for the camera: the open part of the map is under the search bar and chips (top),
// above the sheet (bottom) and, on a wide screen, right of the side panel (left). A sheet
// pulled up over most of the map counts only up to `min` px short of the top.
export function cameraPad({ screen, top, bottom = 0, left = 28, right = 28, min = 80 }) {
  return { top: Math.round(top), bottom: Math.round(Math.max(0, Math.min(bottom, screen - top - min))), left, right };
}

// A fit's padding: the open part, less room for half a photo pin (and its name, below) at each
// edge, so the outermost places show whole. At least 80 px of map stays open.
const PIN_ROOM = { top: 30, bottom: 46, side: 26 };
export function fitPad(pad, screen) {
  const top = pad.top + PIN_ROOM.top;
  const bottom = Math.max(0, Math.min(pad.bottom + PIN_ROOM.bottom, screen - top - 80));
  return { top, bottom, left: pad.left + PIN_ROOM.side, right: pad.right + PIN_ROOM.side };
}

// The offset for a move to one point, so it lands in the middle of that open part. (A fit takes
// the padding itself; a move takes this offset, because padding given to a move stays on the map.)
export const centreShift = (pad) => [Math.round((pad.left - pad.right) / 2), Math.round((pad.top - pad.bottom) / 2)];
