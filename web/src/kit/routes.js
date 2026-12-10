// Hash-route helpers shared by the navbar and screen transitions.

export const TAB_ROOTS = ["home", "saved", "trips", "map", "community"];

const TAB_OF = {
  home: "home",
  saved: "home",
  guide: "home",
  trips: "trips",
  trip: "trips",
  map: "map",
  community: "tribe",
};

export function rootOf(route) {
  return (route || "").split("/")[0] || "home";
}

export function activeTab(route) {
  return TAB_OF[rootOf(route)] ?? null;
}

// Decide how a navigation should animate, and the stack that results.
export function navDirection(stack, next) {
  if (!stack.length) return { dir: "none", stack: [next] };
  if (stack.length >= 2 && stack[stack.length - 2] === next)
    return { dir: "pop", stack: stack.slice(0, -1) };
  if (stack[stack.length - 1] === next) return { dir: "none", stack };
  if (TAB_ROOTS.includes(rootOf(next))) return { dir: "switch", stack: [next] };
  return { dir: "push", stack: [...stack, next] };
}
