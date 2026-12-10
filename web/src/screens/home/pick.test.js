import test from "node:test";
import assert from "node:assert/strict";
import {
  gemList, headerFocus, insteadOfHere, joinDays, moodTiles, nextTrip, pastTrips, readiness, seasonPicks, spreadByCity,
  styleStamps, tripInCity, tripKicker, tripWhen, upcomingTrips, weatherLine,
} from "./pick.js";

const TODAY = "2026-12-10";
const TRIPS = [
  { id: "u", city: "Udaipur", date: "2026-12-25", duration: 3, title: "Udaipur with friends" },
  { id: "g", city: "Panaji", date: "2026-12-14", duration: 3, title: "Goa with the gang" },
  { id: "j", city: "Jaipur", date: "2026-10-10", duration: 3, title: "Jaipur" },
  { id: "d", city: "Delhi", date: "2026-08-01", duration: 2, title: "Delhi" },
  { id: "x", city: "Kochi", title: "no date" },
];

test("upcoming and past trips", () => {
  assert.deepEqual(upcomingTrips(TRIPS, TODAY).map((t) => t.id), ["g", "u"]);
  assert.equal(nextTrip(TRIPS, TODAY).id, "g");
  assert.deepEqual(pastTrips(TRIPS, TODAY).map((t) => t.id), ["j", "d"]);
  assert.equal(nextTrip([], TODAY), null);
  assert.equal(nextTrip(undefined, TODAY), null);
  // a trip that is on today still counts as next
  assert.equal(nextTrip([{ id: "on", city: "Kochi", date: "2026-12-09", duration: 3 }], TODAY).id, "on");
});

test("tripWhen and the kicker", () => {
  assert.equal(tripWhen({ date: "2026-12-14", duration: 3 }, TODAY), "in 4 days");
  assert.equal(tripWhen({ date: "2026-12-11", duration: 3 }, TODAY), "tomorrow");
  assert.equal(tripWhen({ date: "2026-12-10", duration: 3 }, TODAY), "today");
  assert.equal(tripWhen({ date: "2026-12-09", duration: 3 }, TODAY), "day 2 of 3");
  assert.equal(tripKicker({ date: "2026-12-14", duration: 3 }, TODAY), "IN 4 DAYS · 14–16 DEC");
});

test("readiness: days with stops, dates, named people, budget", () => {
  const full = { date: "2026-12-14", duration: 3, planned_days: 3, members: ["Aanya", "Rohan"], budget: 20000 };
  assert.equal(readiness(full), 100);
  assert.equal(readiness({ ...full, planned_days: 0 }), 45);
  assert.equal(readiness({ ...full, members: ["Aanya", "Friend 2"] }), 93);
  assert.equal(readiness({ ...full, budget: 0 }), 85);
  // older payloads without the new fields still give a number
  const n = readiness({ date: "2026-12-14", duration: 3 });
  assert.ok(n > 0 && n < 100);
});

test("season picks follow best_months, else every city", () => {
  const catalogue = { Jaipur: [], Udaipur: [], Kochi: [], Delhi: [] };
  const info = { Jaipur: { best_months: [10, 11, 12, 1, 2] }, Kochi: { best_months: [12, 1] }, Delhi: { best_months: [10, 11] } };
  assert.deepEqual(seasonPicks(info, catalogue, 12), ["Jaipur", "Kochi"]);
  assert.deepEqual(seasonPicks(info, catalogue, 12, ["Jaipur"]), ["Kochi", "Jaipur"]);
  assert.deepEqual(seasonPicks(undefined, catalogue, 12), ["Jaipur", "Udaipur", "Kochi", "Delhi"]);
  assert.deepEqual(seasonPicks(info, catalogue, 6), ["Jaipur", "Udaipur", "Kochi", "Delhi"]); // nothing in season
});

test("header focus: here, else next trip, else season", () => {
  assert.deepEqual(headerFocus({ here: "Jaipur", trips: TRIPS, seasonCity: "Kochi", today: TODAY }), { mode: "here", city: "Jaipur" });
  const trip = headerFocus({ here: null, trips: TRIPS, seasonCity: "Kochi", today: TODAY });
  assert.equal(trip.mode, "trip");
  assert.equal(trip.city, "Panaji");
  assert.deepEqual(headerFocus({ here: null, trips: [], seasonCity: "Kochi", today: TODAY }), { mode: "season", city: "Kochi" });
});

test("header focus: the home city from the profile beats the season's pick, but not where you are or a trip", () => {
  assert.deepEqual(headerFocus({ here: null, home: "Delhi", trips: [], seasonCity: "Kochi", today: TODAY }),
    { mode: "home", city: "Delhi" });
  assert.equal(headerFocus({ here: "Jaipur", home: "Delhi", trips: [], seasonCity: "Kochi", today: TODAY }).city, "Jaipur");
  assert.equal(headerFocus({ here: null, home: "Delhi", trips: TRIPS, seasonCity: "Kochi", today: TODAY }).mode, "trip");
});

const P = (id, city, tag, gem = false) => ({ id, city, tag, gem, name: id });
const PLACES = Object.fromEntries(
  [
    P("j1", "Jaipur", "Heritage"), P("j2", "Jaipur", "History"), P("j3", "Jaipur", "Nature"), P("j4", "Jaipur", "Craft", true),
    P("j5", "Jaipur", "Food"), P("j6", "Jaipur", "History", true),
    P("p1", "Panaji", "Nature", true), P("p2", "Panaji", "Nature"), P("p3", "Panaji", "Food"),
    P("u1", "Udaipur", "Food", true), P("k1", "Kochi", "Craft", true), P("k2", "Kochi", "Shopping"),
  ].map((p) => [p.id, p]),
);
const ORDER = ["Jaipur", "Udaipur", "Kochi", "Panaji"];

test("mood tiles count places and spread across cities", () => {
  const tiles = moodTiles(PLACES, ORDER);
  assert.deepEqual(tiles.map((t) => t.label), ["Palaces & heritage", "Nature & gardens", "Food trails", "Crafts & markets"]);
  assert.deepEqual(tiles.map((t) => t.count), [3, 3, 3, 3]);
  assert.deepEqual(tiles.map((t) => t.city), ["Jaipur", "Panaji", "Udaipur", "Kochi"]);
  // no places at all: still four tiles, pointing at the first city
  assert.equal(moodTiles({}, ORDER)[0].city, "Jaipur");
});

test("gems: your cities first, then catalogue order, spread by city", () => {
  const gems = gemList(PLACES, ["Kochi"], ORDER);
  assert.equal(gems[0].id, "k1");
  assert.deepEqual(gems.map((g) => g.city), ["Kochi", "Jaipur", "Jaipur", "Udaipur", "Panaji"]);
  assert.deepEqual(spreadByCity(gems, 3).map((g) => g.id), ["k1", "j4", "u1"]);
  assert.deepEqual(spreadByCity(gems, 6).length, 5);
});

test("join days: only upcoming Join a day posts, soonest first", () => {
  const posts = [
    { id: 1, kind: "Join a day", date: "2026-12-13" },
    { id: 2, kind: "Buddy", date: "2026-12-12" },
    { id: 3, kind: "Join a day", date: "2026-12-12" },
    { id: 4, kind: "Join a day", date: "2026-12-01" },
  ];
  assert.deepEqual(joinDays(posts, TODAY).map((p) => p.id), [3, 1]);
  assert.deepEqual(joinDays(undefined, TODAY), []);
});

test("tripInCity finds your next trip there", () => {
  assert.equal(tripInCity(TRIPS, "Udaipur", TODAY).id, "u");
  assert.equal(tripInCity(TRIPS, "Jaipur", TODAY), null); // only a past trip
});

test("style stamps: places you have been, the next trip as the empty stamp", () => {
  const s = styleStamps(TRIPS, TODAY);
  assert.deepEqual(s.stamps.map((x) => x.city), ["Jaipur", "Delhi"]); // only places you have been
  assert.equal(s.next.city, "Panaji");
  assert.equal(s.postmark, "2026-10-10");
  assert.deepEqual(styleStamps([], TODAY), { stamps: [], next: null, postmark: null });
});

test("weather line", () => {
  assert.deepEqual(weatherLine({ temp: 23.6, code: 0, condition: "Clear", is_day: true }), { icon: "sun", text: "24° Clear", temp: 24, condition: "Clear" });
  assert.equal(weatherLine({ temp: 20, code: 0, condition: "Clear", is_day: false }).icon, "moon");
  assert.equal(weatherLine({ temp: 20, code: 61, condition: "Rain", is_day: true }).icon, "rain");
  assert.equal(weatherLine(null), null);
  assert.equal(weatherLine({ temp: null }), null);
});

test("when we can't show where you are, the note names what Home shows instead", () => {
  const today = "2026-12-10";
  const trips = [{ id: "t", city: "Jaipur", date: "2026-12-20", duration: 2 }];
  assert.equal(insteadOfHere(headerFocus({ here: null, home: "Pune", trips, seasonCity: "Goa", today })), "your next trip");
  assert.equal(insteadOfHere(headerFocus({ here: null, home: "Pune", trips: [], seasonCity: "Goa", today })), "your home city");
  assert.equal(insteadOfHere(headerFocus({ here: null, home: null, trips: [], seasonCity: "Goa", today })), "the season's pick");
});
