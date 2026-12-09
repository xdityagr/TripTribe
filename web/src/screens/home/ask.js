// The Home ask bar: turn "Plan 2 days in Kochi, slow, lots of food" into a plan-flow prefill.
// The plan flow reads sessionStorage[PREFILL_KEY] as JSON:
//   { city?, days?, date?, interests?, pace?, group?, count? }  (+ budget?, read if the flow supports it)
// Pace uses the API's words (Relaxed | Balanced | Packed); interests are the API's six.
import { addDays } from "../../app/format.js";

export const PREFILL_KEY = "tt.plan.prefill";

const WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
};
const NUM = "(\\d{1,2}|a|an|" + Object.keys(WORDS).join("|") + ")";
const COUNT = "(\\d{1,2}|" + Object.keys(WORDS).join("|") + ")"; // no "a"/"an": "for a family" is not a count
const toNum = (s) => (/^\d+$/.test(s) ? +s : s === "a" || s === "an" ? 1 : WORDS[s]);
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH_RE = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_RE = "(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?"; // "on sat" or "saturday"
const FULL_DAY_RE = "(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)"; // bare "sun" is not Sunday
const IN_DAYS = new RegExp("\\bin\\s+" + NUM + "\\s+days?\\b");

const ALIASES = {
  goa: "Panaji", panjim: "Panaji", mysore: "Mysuru", cochin: "Kochi", "fort kochi": "Kochi",
  "new delhi": "Delhi", "pink city": "Jaipur", "city of lakes": "Udaipur",
};

const INTERESTS = [
  ["Food", "food|foodie|eat|eating|cuisine|tiffin|cafes?|cafés?|lunch|dinner|breakfast|dosa|biryani|kitchens?|restaurants?|street food"],
  ["History", "history|historic|historical|museums?|ruins"],
  ["Heritage", "heritage|palaces?|forts?|temples?|monuments?|architecture|tombs?"],
  ["Craft", "crafts?|arts?|artisans?|workshops?|handicrafts?|weav(?:ing|ers?)|textiles?|murals?|galler(?:y|ies)|pottery|block print(?:ing)?"],
  ["Shopping", "shopping|shops?|markets?|bazaars?|souvenirs?"],
  ["Nature", "nature|gardens?|lakes?|beach(?:es)?|parks?|outdoors?|hik(?:e|ing)|sunrise|sunset|waterfront|backwaters|birds?"],
];
const PACES = [
  ["Relaxed", "relaxed|relax(?:ing)?|slow|easy|chill(?:ed)?|laid[ -]back|lazy|unhurried|leisurely|gentle"],
  ["Packed", "packed|busy|full|fast|intense|hectic|action[ -]packed|see it all|everything"],
  ["Balanced", "balanced|moderate|medium"],
];

const word = (pattern) => new RegExp("(?:^|[^a-z])(?:" + pattern + ")(?![a-z])");

// Day of week for an ISO date, 0 = Sunday.
const weekday = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay();
const iso = (y, m0, d) => `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const validDay = (y, m0, d) => d >= 1 && d <= new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

// The weekend people mean by "this weekend": today if it is Saturday or Sunday, else the coming Saturday.
export function thisWeekend(today) {
  const wd = weekday(today);
  return wd === 6 || wd === 0 ? today : addDays(today, 6 - wd);
}
export function nextLongWeekend(longWeekends = [], today) {
  return [...(longWeekends || [])].filter((w) => w && w.start >= today).sort((a, b) => (a.start < b.start ? -1 : 1))[0] || null;
}
// The next date with this weekday, strictly after today.
function nextWeekday(today, wd) {
  const gap = (wd - weekday(today) + 7) % 7 || 7;
  return addDays(today, gap);
}
// "25 Dec": this year, or next year once it has passed.
function dayOfMonth(today, m0, d) {
  const y = +today.slice(0, 4);
  for (const year of [y, y + 1]) if (validDay(year, m0, d) && iso(year, m0, d) >= today) return iso(year, m0, d);
  return null;
}
// "in January": the first Saturday of that month that is still ahead.
function monthStart(today, m0) {
  const y = +today.slice(0, 4);
  for (const year of [y, y + 1]) {
    for (let d = 1; d <= 7; d++) {
      const day = iso(year, m0, d);
      if (weekday(day) !== 6) continue;
      if (day >= today) return day;
      // this month's first Saturday has passed: take the next Saturday still in the month
      const later = thisWeekend(today);
      if (later.slice(0, 7) === day.slice(0, 7)) return later;
    }
  }
  return null;
}
const monthIndex = (name) => MONTHS.indexOf(name.slice(0, 3));

function findDate(t, today, opts) {
  let m;
  if ((m = t.match(new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?" + MONTH_RE + "\\b"))))
    return { date: dayOfMonth(today, monthIndex(m[2]), +m[1]) };
  if ((m = t.match(new RegExp("\\b" + MONTH_RE + "\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b"))))
    return { date: dayOfMonth(today, monthIndex(m[1]), +m[2]) };
  for (const h of upcomingHolidays(opts.holidays, today)) if (word(h.pattern).test(t)) return { date: h.date };
  if ((m = t.match(IN_DAYS))) return { date: addDays(today, toNum(m[1])) };
  if (/\bday after tomorrow\b/.test(t)) return { date: addDays(today, 2) };
  if (/\btomorrow\b/.test(t)) return { date: addDays(today, 1) };
  if (/\b(today|tonight)\b/.test(t)) return { date: today };
  if (/\blong weekend\b/.test(t)) {
    const lw = nextLongWeekend(opts.longWeekends, today);
    return lw ? { date: lw.start, days: lw.days } : { days: 3 };
  }
  if (/\bnext weekend\b/.test(t)) return { date: addDays(thisWeekend(today), weekday(today) === 0 ? 6 : 7), days: 2 };
  if (/\bweekend\b/.test(t)) return { date: thisWeekend(today), days: weekday(today) === 0 ? 1 : 2 };
  if ((m = t.match(new RegExp("\\b(?:on|this|next|coming)\\s+" + DAY_RE + "\\b"))) || (m = t.match(new RegExp("\\b" + FULL_DAY_RE + "\\b"))))
    return { date: nextWeekday(today, DAYS.indexOf(m[1])) };
  if ((m = t.match(new RegExp("\\b(?:in|during|this|next|early|mid|late|for)\\s+" + MONTH_RE + "\\b"))))
    return { date: monthStart(today, monthIndex(m[1])) };
  return {};
}

// Holidays ahead, each with a pattern: its full name, or its first word when that word is unique.
function upcomingHolidays(holidays = [], today) {
  const list = (holidays || []).filter((h) => h && h.date >= today && h.name).sort((a, b) => (a.date < b.date ? -1 : 1));
  const firsts = list.map((h) => h.name.toLowerCase().split(/[^a-z]+/)[0]);
  return list.map((h, i) => {
    const name = h.name.toLowerCase().replace(/[^a-z ]+/g, " ").trim().replace(/\s+/g, " ");
    const first = firsts[i];
    const unique = first.length >= 4 && firsts.filter((f, j) => f === first && list[j].name !== h.name).length === 0;
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return { date: h.date, pattern: unique && first !== name ? esc(name) + "|" + esc(first) : esc(name) };
  });
}

function findDays(t) {
  let m;
  if (/\bcouple of days\b/.test(t)) return 2;
  if (/\bfew days\b/.test(t)) return 3;
  if ((m = t.match(new RegExp("\\b" + NUM + "[\\s-]*nights?\\b")))) return toNum(m[1]) + 1;
  if ((m = t.match(new RegExp("\\b" + NUM + "[\\s-]*(?:days?|d)\\b")))) return toNum(m[1]);
  if (new RegExp("\\b" + NUM + "[\\s-]*weeks?\\b").test(t) || /\bweek[\s-]?long\b/.test(t)) return 7;
  if (/\bday (?:trip|out)\b/.test(t)) return 1;
  if (/\bovernight\b/.test(t)) return 2;
  return null;
}

function findCity(t, cities) {
  const known = new Map(cities.map((c) => [c.toLowerCase(), c]));
  let best = null;
  const consider = (key, city) => {
    if (!known.has(city.toLowerCase())) return;
    const m = word(key.replace(/ /g, "\\s+")).exec(t);
    if (m && (!best || m.index < best.index)) best = { index: m.index, city: known.get(city.toLowerCase()) };
  };
  for (const c of cities) consider(c.toLowerCase(), c);
  for (const [alias, city] of Object.entries(ALIASES)) consider(alias, city);
  return best?.city || null;
}

function findGroup(t) {
  let group = null, count = null, m;
  if (/\b(solo|alone|by myself|on my own|just me)\b/.test(t)) (group = "Solo"), (count = 1);
  else if (/\b(couple(?! of)|partner|wife|husband|girlfriend|boyfriend|fianc[eé]e?|honeymoon|anniversary|two of us)\b/.test(t))
    (group = "Couple"), (count = 2);
  else if (/\b(family|kids?|children|parents|mom|mum|dad|in-laws|grandparents)\b/.test(t)) group = "Family";
  else if (/\b(friends|gang|mates|buddies|squad|colleagues|team)\b/.test(t)) group = "Friends";

  if ((m = t.match(new RegExp("\\bwith\\s+" + COUNT + "\\s+(?:friends|others|mates|buddies|colleagues)\\b"))))
    count = toNum(m[1]) + 1;
  else if ((m = t.match(new RegExp("\\b(?:family|group|party|gang) of\\s+" + COUNT + "\\b")))) count = toNum(m[1]);
  else if ((m = t.match(new RegExp("\\b" + COUNT + "\\s+(?:of us|people|persons|pax|adults|travell?ers|friends)\\b"))))
    count = toNum(m[1]);
  else if ((m = t.match(new RegExp("\\b(?:we are|we're|for)\\s+" + COUNT + "\\b(?![\\s-]*(?:days?|nights?|weeks?|d|k|thousand|lakh)\\b)"))))
    count = toNum(m[1]);
  if (count != null) count = clamp(count, 1, 15);
  if (!group && count === 1) group = "Solo";
  return { group, count };
}

function findBudget(t) {
  const m =
    t.match(/\b(?:under|below|within|less than|max|upto|up to|budget(?: of| is)?)\s*(?:rs\.?\s*|₹\s*|inr\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lakhs?)?\b/) ||
    t.match(/(?:₹|\brs\.?\s*|\binr\s*)(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|l|lakhs?)?\b/);
  if (!m) return null;
  let n = parseFloat(m[1].replace(/,/g, ""));
  if (m[2] && /^(k|thousand)$/.test(m[2])) n *= 1000;
  if (m[2] && /^l/.test(m[2])) n *= 100000;
  n = Math.round(n);
  return n >= 100 ? clamp(n, 100, 10000000) : null;
}

function findAll(t, table) {
  return table
    .map(([value, pattern]) => ({ value, at: t.search(word(pattern)) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.value);
}

// Parse free text into a prefill. Only keys it actually found are present.
//   opts: { cities: [names], today: "YYYY-MM-DD", holidays: [{date,name}], longWeekends: [{start,end,days}] }
export function parseAsk(text, opts = {}) {
  const t = " " + String(text || "").toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim() + " ";
  const today = opts.today;
  const out = {};
  const city = findCity(t, opts.cities || []);
  if (city) out.city = city;
  const when = today ? findDate(t, today, opts) : {};
  if (when.date) out.date = when.date;
  const days = findDays(t.replace(IN_DAYS, " ")) ?? when.days ?? null;
  if (days != null) out.days = clamp(days, 1, 7);
  const interests = findAll(t, INTERESTS);
  if (interests.length) out.interests = interests;
  const pace = findAll(t, PACES)[0];
  if (pace) out.pace = pace;
  const { group, count } = findGroup(t);
  if (group) out.group = group;
  if (count != null) out.count = count;
  const budget = findBudget(t);
  if (budget != null) out.budget = budget;
  return out;
}

// The quick chips under the ask bar. Each returns a prefill, or null when it has nothing to offer.
export const QUICK = [
  { key: "weekend", label: "This weekend", icon: "cal" },
  { key: "friends", label: "With friends", icon: "duo" },
  { key: "budget", label: "Under ₹10k", icon: "wallet" },
  { key: "long", label: "Long weekend", icon: "sunset" },
];
export function chipPrefill(key, { today, longWeekends } = {}) {
  if (key === "weekend") return { date: thisWeekend(today), days: weekday(today) === 0 ? 1 : 2 };
  if (key === "friends") return { group: "Friends" };
  if (key === "budget") return { budget: 10000 };
  if (key === "long") {
    const lw = nextLongWeekend(longWeekends, today);
    return lw ? { date: lw.start, days: clamp(lw.days || 3, 1, 7) } : null;
  }
  return null;
}

// Later parts win, except interests, which add up.
export function mergePrefill(...parts) {
  const out = {};
  for (const p of parts) {
    if (!p) continue;
    for (const [k, v] of Object.entries(p)) {
      if (v == null) continue;
      if (k === "interests") out.interests = [...new Set([...(out.interests || []), ...v])];
      else out[k] = v;
    }
  }
  return out;
}
