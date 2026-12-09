// Calendar date logic. Dates are ISO "YYYY-MM-DD" strings; arithmetic is in UTC
// so the user's time zone never shifts a day.

const DAY = 86400000;
const toMs = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const toIso = (ms) => new Date(ms).toISOString().slice(0, 10);
// Monday = 0 … Sunday = 6
const weekday = (iso) => (new Date(toMs(iso)).getUTCDay() + 6) % 7;

export function addDays(iso, n) {
  return toIso(toMs(iso) + n * DAY);
}

export function nightsBetween(a, b) {
  return Math.round((toMs(b) - toMs(a)) / DAY);
}

export function monthGrid(year, month0) {
  const first = toIso(Date.UTC(year, month0, 1));
  const days = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  const cells = Array(weekday(first)).fill(null);
  for (let d = 0; d < days; d++) cells.push(addDays(first, d));
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function nextRange({ start, end }, iso, maxDays = 7) {
  if (!start || end || iso < start) return { start: iso, end: null };
  if (nightsBetween(start, iso) + 1 > maxDays) return { start, end: addDays(start, maxDays - 1) };
  return { start, end: iso };
}

const MOVES = {
  ArrowLeft: (iso) => addDays(iso, -1),
  ArrowRight: (iso) => addDays(iso, 1),
  ArrowUp: (iso) => addDays(iso, -7),
  ArrowDown: (iso) => addDays(iso, 7),
  Home: (iso) => addDays(iso, -weekday(iso)),
  End: (iso) => addDays(iso, 6 - weekday(iso)),
};

export function moveFocus(iso, key) {
  return MOVES[key] ? MOVES[key](iso) : iso;
}
