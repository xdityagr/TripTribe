import test from "node:test";
import assert from "node:assert/strict";
import { dayStats, dayWeather, needsRainHint } from "./plan-weather.js";

const weather = {
  daily: {
    time: ["2026-12-25", "2026-12-26", "2026-12-27"],
    temperature_2m_max: [24.4, 22.1, 21],
    precipitation_probability_max: [0, 35, 80],
  },
  current: { temp: 23.6, code: 0, condition: "Clear", is_day: true },
};

test("forecast days read as dry, a chance, or rain likely", () => {
  assert.deepEqual(dayWeather(weather, "2026-12-25", "2026-12-01"), { temp: 24, rain: 0, label: "24° dry", icon: "sun", rainy: false });
  assert.equal(dayWeather(weather, "2026-12-26", null).label, "22° 35% rain");
  const wet = dayWeather(weather, "2026-12-27", null);
  assert.equal(wet.label, "21° rain likely");
  assert.equal(wet.rainy, true);
  assert.equal(wet.icon, "rain");
});

test("today uses the current conditions", () => {
  const now = dayWeather(weather, "2026-12-25", "2026-12-25");
  assert.equal(now.label, "24° clear");
  assert.equal(now.icon, "sun");
  // A clear sky now gets the sun even when the day's forecast says rain later.
  const later = { ...weather, daily: { ...weather.daily, precipitation_probability_max: [80, 0, 0] } };
  assert.equal(dayWeather(later, "2026-12-25", "2026-12-25").icon, "sun");
  assert.equal(dayWeather(later, "2026-12-25", "2026-12-25").rainy, true);
  const wet = { ...weather, current: { temp: 20, code: 61, condition: "Rain", is_day: true } };
  assert.equal(dayWeather(wet, "2026-12-25", "2026-12-25").icon, "rain");
});

test("outside the forecast there is no weather", () => {
  assert.equal(dayWeather(weather, "2027-01-30", null), null);
  assert.equal(dayWeather({ daily: null }, "2026-12-25", null), null);
  assert.equal(dayWeather(null, "2026-12-25", null), null);
});

test("rain hint needs an outdoor stop still to come", () => {
  const places = { a: { indoor: true }, b: { indoor: false } };
  const wet = { rainy: true };
  assert.ok(needsRainHint(wet, [{ id: "a", status: "Planned" }, { id: "b", status: "Planned" }], places));
  assert.ok(!needsRainHint(wet, [{ id: "a", status: "Planned" }, { id: "b", status: "Visited" }], places));
  assert.ok(!needsRainHint({ rainy: false }, [{ id: "b", status: "Planned" }], places));
});

test("day stats", () => {
  assert.deepEqual(dayStats([{ leg: { km: 0.6 } }, { leg: { km: 6.6 } }, { leg: { km: 2.2 } }]), { count: "3 stops", km: "9.4 km" });
  assert.deepEqual(dayStats([]), { count: "0 stops", km: "0 km" });
});
