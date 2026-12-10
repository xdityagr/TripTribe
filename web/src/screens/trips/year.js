// The year ribbon: a year month by month, with the trips taken and planned,
// and the totals underneath (trips, days, places, rupees spent).
import { daysBetween } from "../../app/format.js";

export const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const valid = (t) => t && /^\d{4}-\d{2}-\d{2}$/.test(t.date || "");
const yearOf = (iso) => +iso.slice(0, 4);

// Days of a trip that have happened by `today` (all of them once it is over).
export function daysTaken(t, today) {
  const length = Math.max(1, t.duration || 1);
  if (t.date > today) return 0;
  return Math.min(length, daysBetween(t.date, today) + 1);
}

// The year to show: this year if it has any trips, else the latest year with trips.
export function ribbonYear(trips = [], today) {
  const years = [...new Set(trips.filter(valid).map((t) => yearOf(t.date)))].sort((a, b) => b - a);
  if (!years.length) return null;
  const now = yearOf(today);
  if (years.includes(now)) return now;
  return years.find((y) => y < now) ?? years[years.length - 1];
}

const sumOrNull = (list, key) => {
  const nums = list.map((t) => t[key]).filter((v) => typeof v === "number" && isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) : null;
};

// { year, months: [{ index, letter, name, state: "taken" | "planned" | null, trips, now }],
//   totals: { trips, days, places, spent } }  or null when there are no trips at all.
// A trip belongs to the month it starts in. "taken" (started by today) wins over "planned".
export function yearRibbon(trips = [], today, year = ribbonYear(trips, today)) {
  if (year == null) return null;
  const inYear = trips.filter((t) => valid(t) && yearOf(t.date) === year).sort((a, b) => a.date.localeCompare(b.date));
  const thisYear = yearOf(today) === year;
  const months = MONTH_LETTERS.map((letter, index) => {
    const list = inYear.filter((t) => +t.date.slice(5, 7) - 1 === index);
    const taken = list.filter((t) => t.date <= today);
    return {
      index,
      letter,
      name: MONTH_NAMES[index],
      state: taken.length ? "taken" : list.length ? "planned" : null,
      trips: taken.length ? taken : list,
      now: thisYear && +today.slice(5, 7) - 1 === index,
    };
  });
  const taken = inYear.filter((t) => t.date <= today);
  return {
    year,
    months,
    totals: {
      trips: taken.length,
      days: taken.reduce((sum, t) => sum + daysTaken(t, today), 0),
      places: sumOrNull(taken, "stops"),
      spent: sumOrNull(taken, "spent"),
    },
  };
}

// Rupees, short: ₹850, ₹4.2k, ₹38k, ₹1.2L, ₹12L.
export function compactInr(rupees) {
  const n = Math.max(0, Math.round(rupees || 0));
  const trim = (x) => String(Math.round(x * 10) / 10).replace(/\.0$/, "");
  if (n < 1000) return "₹" + n;
  if (n < 10000) return "₹" + trim(n / 1000) + "k";
  if (n < 100000) return "₹" + Math.round(n / 1000) + "k";
  if (n < 1000000) return "₹" + trim(n / 100000) + "L";
  return "₹" + Math.round(n / 100000) + "L";
}
