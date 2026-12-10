// Which way the phone faces, in degrees clockwise from north, from a deviceorientation event:
// iOS gives webkitCompassHeading; Android gives an absolute alpha, counted anticlockwise. The
// screen's own turn (landscape) is added. null when the event has no north to go by.
export function headingFrom(e, screenAngle = 0) {
  let h = null;
  if (Number.isFinite(e?.webkitCompassHeading)) h = e.webkitCompassHeading;
  else if (e?.absolute === true && Number.isFinite(e.alpha)) h = 360 - e.alpha;
  if (h === null) return null;
  return (((h + (screenAngle || 0)) % 360) + 360) % 360;
}

// The cone's next rotation: `next` (0-360) reached from `prev` (any turn count) the short way
// round, so it never spins through north.
export function turnTo(prev, next) {
  if (!Number.isFinite(prev)) return next;
  let delta = ((((next - prev) % 360) + 540) % 360) - 180;
  if (delta === -180) delta = 180; // straight behind: either way is as short; turn clockwise
  return prev + delta;
}
