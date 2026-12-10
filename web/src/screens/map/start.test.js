import test from "node:test";
import assert from "node:assert/strict";
import { DELHI, DEVICE_ZOOM, catchUp, cityPoint, nearestCities, openOn, readLocated, tripToday } from "./start.js";

const cities = {
  Jaipur: ["Rajasthan", "Palaces", 26.9239, 75.8267],
  Delhi: ["Delhi", "Tombs", 28.593, 77.223],
};
const homeCities = { Bengaluru: { state: "Karnataka", lat: 12.9716, lon: 77.5946 }, Delhi: { lat: 28.593, lon: 77.223 } };
const today = "2026-12-10";
const base = { cities, homeCities, today, now: 1_000_000 };

test("a trip running today wins", () => {
  const trips = [{ id: "j", city: "Jaipur", date: "2026-12-09", duration: 3 }];
  const s = openOn({ ...base, trips, manual: "Delhi", device: { lat: 28.6, lon: 77.2 }, home: "Bengaluru" });
  assert.equal(s.source, "trip");
  assert.equal(s.trip.id, "j");
  assert.equal(s.city, "Jaipur");
  assert.deepEqual([s.lat, s.lon], [26.9239, 75.8267]);
});

test("an upcoming or finished trip does not decide where the map opens", () => {
  const trips = [{ id: "j", city: "Jaipur", date: "2026-12-25", duration: 3 }, { id: "p", city: "Jaipur", date: "2026-11-01", duration: 2 }];
  const s = openOn({ ...base, trips, device: { lat: 28.61, lon: 77.2 } });
  assert.equal(s.source, "device");
  assert.deepEqual([s.lat, s.lon], [28.61, 77.2]);
});

test("then the city Home shows: picked by hand before located", () => {
  const located = { status: "here", city: "Delhi", at: 1_000_000 - 60_000 };
  assert.equal(openOn({ ...base, manual: "Jaipur", located }).city, "Jaipur");
  assert.equal(openOn({ ...base, manual: "Jaipur", located }).source, "picked");
  const s = openOn({ ...base, located, home: "Bengaluru" });
  assert.equal(s.source, "located");
  assert.equal(s.city, "Delhi");
});

test("a home-city list city works as well as a catalogue city", () => {
  const s = openOn({ ...base, manual: "Bengaluru" });
  assert.deepEqual([s.city, s.lat, s.lon], ["Bengaluru", 12.9716, 77.5946]);
});

test("a stale or unusable located city is skipped", () => {
  const stale = { status: "here", city: "Delhi", at: 1_000_000 - 31 * 60_000 };
  assert.equal(openOn({ ...base, located: stale, home: "Bengaluru" }).source, "home");
  assert.equal(openOn({ ...base, located: { status: "away", city: null, at: 999_999 }, home: "Bengaluru" }).source, "home");
  assert.equal(openOn({ ...base, manual: "Atlantis", home: "Bengaluru" }).source, "home");
});

test("then the device, then the profile home city, then Delhi", () => {
  assert.equal(openOn({ ...base, device: { lat: 19.07, lon: 72.87 }, home: "Bengaluru" }).source, "device");
  const home = openOn({ ...base, home: "Bengaluru" });
  assert.deepEqual([home.source, home.city], ["home", "Bengaluru"]);
  const none = openOn({ ...base });
  assert.deepEqual([none.source, none.city, none.lat, none.lon], ["default", "Delhi", DELHI.lat, DELHI.lon]);
  assert.equal(openOn({ ...base, home: "Nowhere" }).source, "default");
});

test("a device position outside India is not used to open the map", () => {
  assert.equal(openOn({ ...base, device: { lat: 51.5, lon: -0.12 }, home: "Bengaluru" }).source, "home");
});

test("every start has a zoom, closer for the device than for a city", () => {
  const device = openOn({ ...base, device: { lat: 28.61, lon: 77.2 } });
  const city = openOn({ ...base, home: "Bengaluru" });
  assert.ok(device.zoom > city.zoom);
  assert.ok(city.zoom >= 11 && city.zoom <= 13.5);
});

test("trip today: only one whose dates include today", () => {
  const trips = [{ id: "a", date: "2026-12-08", duration: 2 }, { id: "b", date: "2026-12-10", duration: 1 }];
  assert.equal(tripToday(trips, today).id, "b");
  assert.equal(tripToday([{ id: "a", date: "2026-12-08", duration: 2 }], today), null);
  assert.equal(tripToday([{ id: "c" }], today), null);
  assert.equal(tripToday(undefined, today), null);
});

test("city point reads either shape of city entry", () => {
  assert.deepEqual(cityPoint("Jaipur", cities, homeCities), { lat: 26.9239, lon: 75.8267 });
  assert.deepEqual(cityPoint("Bengaluru", cities, homeCities), { lat: 12.9716, lon: 77.5946 });
  assert.equal(cityPoint("Atlantis", cities, homeCities), null);
  assert.equal(cityPoint(null, cities, homeCities), null);
});

test("located city is read from session storage as Home writes it", () => {
  const store = (v) => ({ getItem: () => v });
  assert.deepEqual(readLocated(store(JSON.stringify({ status: "here", city: "Delhi", at: 5 }))), { status: "here", city: "Delhi", at: 5 });
  assert.equal(readLocated(store("not json")), null);
  assert.equal(readLocated(store(null)), null);
  assert.equal(readLocated({ getItem: () => { throw new Error("blocked"); } }), null);
});

test("guide cities nearest first, within reach when asked", () => {
  assert.equal(nearestCities({ lat: 28.61, lon: 77.21 }, cities, 40)[0], "Delhi");
  assert.deepEqual(nearestCities({ lat: 27.5, lon: 76.5 }, cities), ["Jaipur", "Delhi"]);
  assert.deepEqual(nearestCities({ lat: 19.07, lon: 72.87 }, cities, 40), []);
  assert.deepEqual(nearestCities(null, cities), []);
});

test("a location that arrives while the map is being built moves it once it is ready", () => {
  const built = { lat: 26.9239, lon: 75.8267, zoom: 11 };
  const wanted = { lat: 28.61, lon: 77.2, zoom: DEVICE_ZOOM };
  assert.deepEqual(catchUp(built, wanted), wanted);
  assert.equal(catchUp(built, { ...built }), null, "already there: no move");
  assert.equal(catchUp(null, wanted), null);
  assert.equal(catchUp(built, null), null);
});
