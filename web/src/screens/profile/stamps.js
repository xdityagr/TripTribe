// Passport stamps: one per city travelled to (a trip that has started), newest first,
// with the postmark of the latest visit and how many trips went there.

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const valid = (t) => t && t.city && /^\d{4}-\d{2}-\d{2}$/.test(t.date || "");

export function passportStamps(trips = [], today) {
  const taken = trips.filter((t) => valid(t) && t.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const byCity = new Map();
  for (const t of taken) {
    const s = byCity.get(t.city);
    if (s) s.count += 1;
    else
      byCity.set(t.city, {
        city: t.city,
        trip: t,
        count: 1,
        month: MONTHS[+t.date.slice(5, 7) - 1],
        year: t.date.slice(0, 4),
      });
  }
  return [...byCity.values()];
}

// The next trip, shown as an empty stamp slot waiting to be filled.
export function nextStampSlot(trips = [], today) {
  const next = trips.filter((t) => valid(t) && t.date > today).sort((a, b) => a.date.localeCompare(b.date))[0];
  return next || null;
}

// A small, steady tilt per stamp so the page looks hand-stuck, not gridded.
export const tilt = (i) => [-5, 3, -2, 4, -4, 2, -3, 5][i % 8];
