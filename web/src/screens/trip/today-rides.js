// Ride options for the next leg (Walk / Auto / Cab). Mirrors the engine's estimates in
// backend/engine.py so the numbers match the plan: speed in km/h and fare in ₹ per km.
export const MODES = {
  Walk: [4, 0],
  Auto: [16, 16],
  Taxi: [21, 24],
  "Private car": [23, 9],
  "Bus / metro": [14, 5],
};

// The engine's leg(): straight-line distance with a 1.35 road factor, plus 5 minutes to get going.
export function legBetween(a, b, mode) {
  return legFromKm(Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * Math.cos(b[0] * Math.PI / 180)) * 1.35, mode);
}

export const RIDES = [
  { mode: "Walk", engine: "Walk", icon: "walk", travel: "walking" },
  { mode: "Auto", engine: "Auto", icon: "auto", travel: "driving" },
  { mode: "Cab", engine: "Taxi", icon: "car", travel: "driving" },
];

export const WALK_LIMIT_KM = 1; // the engine walks legs under about 1 km; past that, ride

// [{ mode, icon, km, minutes, cost, best }] for a leg from a to b ([lat, lon]).
export function rideOptions(a, b) {
  if (!a || !b) return [];
  const opts = RIDES.map((r) => ({ ...r, ...legBetween(a, b, r.engine) }));
  const best = bestRide(opts);
  return opts.map((o) => ({ ...o, best: o.mode === best }));
}

// The engine's estimate for a leg of `km` road kilometres in `mode`.
export function legFromKm(km, mode) {
  const [speed, rate] = MODES[mode];
  return {
    km: Math.round(km * 10) / 10,
    minutes: Math.ceil((km / speed) * 60) + (km > 0.1 ? 5 : 0),
    cost: Math.ceil(km * rate),
  };
}

// Rides for a planned leg ({ km, minutes, cost, mode }). The leg's own mode keeps the plan's
// numbers and is the best pick; the other rides are estimated from its km. If the trip goes by
// some other mode (private car, bus), the best of walk, auto and cab is picked as usual.
export function ridesForLeg(leg) {
  if (!leg || !Number.isFinite(leg.km)) return [];
  const opts = RIDES.map((r) =>
    r.engine === leg.mode
      ? { ...r, km: leg.km, minutes: leg.minutes, cost: leg.cost }
      : { ...r, ...legFromKm(leg.km, r.engine) },
  );
  const planned = RIDES.find((r) => r.engine === leg.mode)?.mode;
  const best = planned || bestRide(opts);
  return opts.map((o) => ({ ...o, best: o.mode === best }));
}

// Walk is best when it is a sensible distance (it is always the cheapest). Otherwise the cheaper
// motorised ride, unless the other one saves ten minutes or more.
export function bestRide(opts) {
  const walk = opts.find((o) => o.mode === "Walk");
  if (walk && walk.km <= WALK_LIMIT_KM) return "Walk";
  const motor = opts.filter((o) => o.mode !== "Walk").sort((x, y) => x.cost - y.cost);
  if (!motor.length) return walk ? "Walk" : null;
  const [cheap, ...rest] = motor;
  const quick = rest.find((o) => cheap.minutes - o.minutes >= 10);
  return (quick || cheap).mode;
}

export const rideCta = (mode) => (mode === "Walk" ? "Start walking" : mode === "Auto" ? "Go by auto" : "Go by cab");

// "450 m", "1.2 km"
export function distanceLabel(km) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${(Math.round(km * 10) / 10).toLocaleString("en-IN")} km`;
}

// Google Maps directions in the chosen mode. Picking a mode never reschedules the day.
export function directionsUrl(from, to, mode) {
  const travel = RIDES.find((r) => r.mode === mode)?.travel || "driving";
  const q = new URLSearchParams({ api: "1", destination: `${to[0]},${to[1]}`, travelmode: travel });
  if (from) q.set("origin", `${from[0]},${from[1]}`);
  return "https://www.google.com/maps/dir/?" + q.toString();
}
