// Stop actions: what the toast says, whether Undo is offered, and where a stop can move.

// The older server answers new actions with "Unknown action."; say it plainly instead.
export function friendlyError(e) {
  const msg = e?.message || "";
  if (msg === "Unknown action.") return "That change isn't available yet.";
  return msg || "Something went wrong. Please try again.";
}

// "server": the trip has an undo step (act("undo")). "toggle": run the same op again.
export function undoKind(op, result) {
  if (result?.undo) return "server";
  if (op === "pin" || op === "vote") return "toggle";
  return null;
}

export function actionToast(op, name, { day = 0, pinned = false, voted = true } = {}) {
  const d = `Day ${day + 1}`;
  switch (op) {
    case "visit": return `${name} marked visited`;
    case "skip": return `Skipped ${name}`;
    case "pin": return pinned ? `${name} pinned to its time` : `${name} unpinned`;
    case "vote": return voted ? `Voted for ${name}` : `Vote for ${name} removed`;
    case "move": return `Moved ${name}`;
    case "earlier": return `Moved ${name} earlier`;
    case "remove": return `Removed ${name} from ${d}`;
    case "add": return `Added ${name} to ${d}`;
    case "apply": return `${d} updated`;
    case "base": return "Saved where you're staying";
    case "booking": return `${name} marked booked`;
    case "expense": return `${name} added to expenses`;
    default: return "Trip updated";
  }
}

// Every position a stop could move to within its day. `to` is its index after the move.
// Visited and skipped stops stay where they are (the server's replan keeps them), so a stop
// can only move among the planned stops after them.
export const lockedCount = (stops) => stops.reduce((n, s, k) => (s.status && s.status !== "Planned" ? k + 1 : n), 0);
export function moveTargets(stops, from, nameOf) {
  const locked = lockedCount(stops);
  if (from < locked) return [];
  const others = stops.filter((_, k) => k !== from);
  const out = [];
  for (let to = locked; to < stops.length; to++) {
    if (to === from) continue;
    if (to === 0) out.push({ to, label: "First stop", sub: `Before ${nameOf(others[0])}` });
    else if (to === stops.length - 1) out.push({ to, label: "Last stop", sub: `After ${nameOf(others[to - 1])}` });
    else out.push({ to, label: `Stop ${to + 1}`, sub: `After ${nameOf(others[to - 1])}` });
  }
  return out;
}
