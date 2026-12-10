// Start the plan flow with a city already chosen (the plan flow reads and clears this).
export const PREFILL_KEY = "tt.plan.prefill";

export function planIn(go, city) {
  try {
    if (city) sessionStorage.setItem(PREFILL_KEY, JSON.stringify({ city }));
  } catch {}
  go("plan");
}

// Cities worth suggesting this month: those whose best months include it, else every city.
export function goodNow(data, month1) {
  const cities = Object.keys(data?.cities || {});
  const info = data?.city_info || {};
  const good = cities.filter((c) => Array.isArray(info[c]?.best_months) && info[c].best_months.includes(month1));
  return good.length ? good : cities;
}
