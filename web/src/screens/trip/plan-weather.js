// The Plan tab's weather line: "24° clear · 5 stops · 9.4 km", plus the rain hint.
export const RAIN_LIKELY = 50; // % chance of rain that suggests swapping in indoor stops

// weather: GET /api/weather/<city>. Returns null when the day is outside the forecast.
export function dayWeather(weather, iso, today) {
  const daily = weather?.daily;
  const i = daily?.time ? daily.time.indexOf(iso) : -1;
  const rain = i >= 0 ? daily.precipitation_probability_max?.[i] ?? null : null;
  const cur = iso === today ? weather?.current : null;
  let temp, words, icon;
  if (cur && Number.isFinite(cur.temp)) {
    temp = Math.round(cur.temp);
    words = String(cur.condition || "").toLowerCase();
    icon = cur.code >= 51 ? "rain" : cur.is_day === false ? "moon" : "sun"; // WMO: 51+ is drizzle, rain or storms
  } else if (i >= 0 && Number.isFinite(daily.temperature_2m_max?.[i])) {
    temp = Math.round(daily.temperature_2m_max[i]);
  } else return null;
  if (!words) {
    words = rain == null ? "" : rain >= RAIN_LIKELY ? "rain likely" : rain >= 20 ? `${rain}% rain` : "dry";
    icon = rain >= RAIN_LIKELY ? "rain" : rain >= 20 ? "umb" : "sun";
  }
  return { temp, rain, label: words ? `${temp}° ${words}` : `${temp}°`, icon, rainy: rain != null && rain >= RAIN_LIKELY };
}

// Offer the rain hint only when there is an outdoor stop still to come.
export function needsRainHint(w, stops, places) {
  return !!w?.rainy && (stops || []).some((s) => s.status === "Planned" && !places[s.id]?.indoor);
}

export function dayStats(stops) {
  const km = (stops || []).reduce((a, s) => a + (s.leg?.km || 0), 0);
  const n = (stops || []).length;
  return { count: `${n} ${n === 1 ? "stop" : "stops"}`, km: `${(Math.round(km * 10) / 10).toLocaleString("en-IN")} km` };
}
