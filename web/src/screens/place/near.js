// Distances between catalogue places. Pure functions, no React.

const R = 6371; // km
const rad = (d) => (d * Math.PI) / 180;

// Great-circle distance in km between two { lat, lon } points.
export function haversineKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Streets are not straight lines: allow 30% extra, at an easy 4.8 km/h.
export function walkMinutes(km) {
  return Math.max(1, Math.round(((km * 1.3) / 4.8) * 60));
}

// Places in the same city within maxKm of `place`, closest first.
export function nearby(place, places, { maxKm = 1.2, limit = 6 } = {}) {
  if (!place) return [];
  return Object.values(places || {})
    .filter((p) => p.id !== place.id && p.city === place.city)
    .map((p) => {
      const km = haversineKm(place, p);
      return { place: p, km, minutes: walkMinutes(km) };
    })
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, limit);
}

// "450 m" under a kilometre, "4.2 km" above.
export function distanceLabel(km) {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}
