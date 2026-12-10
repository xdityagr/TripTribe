// How pins look: one family of icon discs. Pure functions, no React.

// A group of pins is drawn as the disc its most common kind would get, with the count as a
// badge. On a tie the kind seen first wins (groups list their leaders first: gems, notable
// places). Spots with no layer (cities, addresses) count as one kind of their own.
export function groupLook(members) {
  const tally = new Map();
  for (const m of members || []) {
    const key = m.kind || "";
    const t = tally.get(key);
    if (t) t.n += 1;
    else tally.set(key, { n: 1, first: m });
  }
  let best = null;
  for (const t of tally.values()) if (!best || t.n > best.n) best = t;
  if (!best) return { kind: null, icon: "pin", color: null };
  const { kind = null, icon = "pin", color = null } = best.first;
  return { kind: kind || null, icon, color };
}

// The badge on a group: "12", and "99+" past that.
export const countLabel = (n) => (n > 99 ? "99+" : String(Math.max(0, n | 0)));

// A green "open now" dot: on cafés and food places Google says are open right now, nowhere else.
const OPEN_KINDS = new Set(["cafes", "food"]);
export const opensNow = (spot) => !!spot && OPEN_KINDS.has(spot.kind) && spot.openNow === true;
