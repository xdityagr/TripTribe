// Destinations: which cities are good this month, airport codes, travel time from home, search.

const CODES = {
  Udaipur: "UDR", Jaipur: "JAI", Kochi: "COK", Panaji: "GOI", Mysuru: "MYQ", Delhi: "DEL",
  Bengaluru: "BLR", Mumbai: "BOM", Chennai: "MAA", Hyderabad: "HYD", Kolkata: "CCU", Pune: "PNQ", Ahmedabad: "AMD",
};

export const cityNames = (data) => Object.keys(data?.cities || {});

// Cities whose best months include `month` (1-12); every city when city_info is missing.
export function goodIn(data, month) {
  const all = cityNames(data);
  const info = data?.city_info;
  if (!info) return all;
  const good = all.filter((c) => info[c]?.best_months?.includes(month));
  return good.length ? good : all;
}

export function cityCode(name, homeCities) {
  if (!name) return "";
  return homeCities?.[name]?.airport || CODES[name] || name.slice(0, 3).toUpperCase();
}

export function coordsOf(data, city) {
  const h = data?.home_cities?.[city];
  if (h && typeof h.lat === "number") return [h.lat, h.lon];
  const c = data?.cities?.[city];
  if (c && typeof c[2] === "number") return [c[2], c[3]];
  return null;
}

function km([lat1, lon1], [lat2, lon2]) {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
const round5 = (m) => Math.max(5, Math.round(m / 5) * 5);

// An estimate, so screens show it with "about". Roads run ~1.3x the straight line:
// under about 450 km of road it is a drive at ~55 km/h, beyond that a flight with
// 30 minutes of taxi and climb at ~850 km/h.
export function travelEstimate(data, from, to) {
  const a = coordsOf(data, from), b = coordsOf(data, to);
  if (!a || !b) return null;
  const d = km(a, b);
  const road = d * 1.3;
  if (d < 30) return { mode: "here", minutes: 0 };
  if (road < 450) return { mode: "road", minutes: round5((road / 55) * 60) };
  return { mode: "flight", minutes: round5(30 + (d / 850) * 60) };
}

export function searchPlaces(data, query, limit = 6) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hit = (s) => String(s || "").toLowerCase().includes(q);
  const cities = cityNames(data)
    .filter((c) => hit(c) || hit(data.cities[c][0]) || hit(data.cities[c][1]))
    .map((c) => ({ kind: "city", key: "c:" + c, city: c, title: c, sub: data.cities[c][0] }));
  const places = Object.values(data?.places || {})
    .filter((p) => hit(p.name))
    .map((p) => ({ kind: "place", key: "p:" + p.id, city: p.city, id: p.id, title: p.name, sub: `${p.tag} · ${p.city}` }));
  return [...cities, ...places].slice(0, limit);
}
