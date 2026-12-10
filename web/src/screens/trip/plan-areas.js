// "Where you're staying": the neighbourhoods of each city (moved from the old areas.jsx)
// and the day window that goes with your base.

// Area name and the catalogue numbers of its places (city-N ids), first one is the anchor.
const AREAS = {
  Udaipur: [["Lakefront", [2, 3, 1]], ["Old city", [5, 6]], ["Shilpgram", [4]]],
  Kochi: [["Fort Kochi", [1, 6]], ["Burgher Street", [4, 5]], ["Mattancherry", [2, 3]]],
  Jaipur: [["Pink City", [1, 2, 3, 8]], ["Amer", [4, 6, 10, 5]], ["Ram Niwas", [7, 9, 12]], ["Jawahar Circle", [11]]],
  Panaji: [["Fontainhas", [1, 6]], ["Mandovi", [2, 3, 4]], ["Campal", [5]]],
  Mysuru: [["Palace quarter", [1, 3, 6]], ["Market district", [2, 5]], ["Karanji Lake", [4]]],
  Delhi: [["Nizamuddin", [1, 2]], ["Lodhi district", [4, 5, 6]], ["Pragati Maidan", [3]]],
};

// [{ name, anchor, places }] with the places that exist in the catalogue.
export function areasFor(city, places) {
  return (AREAS[city] || [])
    .map(([name, nums]) => {
      const list = nums.map((n) => places[`${String(city).toLowerCase()}-${n}`]).filter(Boolean);
      return { name, anchor: list[0]?.id || null, places: list };
    })
    .filter((a) => a.anchor);
}

export function areaOf(originId, city, places) {
  if (!originId) return null;
  return areasFor(city, places).find((a) => a.places.some((p) => p.id === originId)) || null;
}

// "Lakefront · near Gangaur Ghat", "Old city", or the city centre default.
export function baseLabel(trip, places) {
  const id = trip?.origin_id;
  if (!id || !places[id]) return null;
  const area = areaOf(id, trip.city, places);
  if (!area) return `Near ${places[id].name}`;
  return area.anchor === id ? area.name : `${area.name} · near ${places[id].name}`;
}

// The day window: head out between 6 am and 6 pm; back at least an hour later, by 11 pm.
export const WINDOW = { first: 360, last: 1080, latest: 1380, step: 30, gap: 60 };

export function stepStart(start, end, delta) {
  const s = clamp(start + delta * WINDOW.step, WINDOW.first, WINDOW.last);
  return { start: s, end: Math.max(end, s + WINDOW.gap) };
}
export function stepEnd(start, end, delta) {
  return { start, end: clamp(end + delta * WINDOW.step, start + WINDOW.gap, WINDOW.latest) };
}
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
