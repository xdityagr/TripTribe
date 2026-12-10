// Boarding-pass details: airport codes, the barcode and the code under it.

// The airport for a city from data.home_cities, or a 3-letter code from its name.
export function cityCode(city, homeCities) {
  const airport = homeCities?.[city]?.airport;
  if (typeof airport === "string" && /^[A-Za-z]{3}$/.test(airport)) return airport.toUpperCase();
  const letters = String(city || "").replace(/[^A-Za-z]/g, "");
  return letters ? letters.slice(0, 3).toUpperCase().padEnd(3, "X") : "---";
}

// FNV-1a, then a small PRNG, so a trip always gets the same barcode.
function seeded(seed) {
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BAR = [1, 1, 1.5, 2, 2.5, 3];
const GAP = [1, 1, 1.5, 2, 2.5];

// Bars [{ x, w }] filling `width` units, starting and ending on a bar.
export function barcode(seed, width = 88) {
  const rnd = seeded(seed);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const bars = [];
  let x = 0;
  while (width - x >= 1) {
    const w = Math.min(pick(BAR), width - x);
    bars.push({ x, w });
    x += w + pick(GAP);
  }
  return bars;
}

// "TT·GOI·1312": destination code and the start date as DDMM.
export function ticketCode(trip, homeCities) {
  const d = String(trip?.date || "");
  const ddmm = d.length >= 10 ? d.slice(8, 10) + d.slice(5, 7) : "0000";
  return `TT·${cityCode(trip?.city, homeCities)}·${ddmm}`;
}
