import test from "node:test";
import assert from "node:assert/strict";
import { chipPrefill, mergePrefill, nextLongWeekend, parseAsk, thisWeekend } from "./ask.js";

const CITIES = ["Jaipur", "Udaipur", "Kochi", "Panaji", "Mysuru", "Delhi"];
const TODAY = "2026-12-10"; // a Thursday
const opts = {
  cities: CITIES,
  today: TODAY,
  holidays: [
    { date: "2026-12-25", name: "Christmas" },
    { date: "2027-01-26", name: "Republic Day" },
    { date: "2027-03-22", name: "Holi" },
    { date: "2026-10-02", name: "Gandhi Jayanti" },
  ],
  longWeekends: [
    { start: "2026-10-02", end: "2026-10-04", days: 3, holiday: "Gandhi Jayanti" },
    { start: "2027-01-23", end: "2027-01-26", days: 4, holiday: "Republic Day" },
    { start: "2026-12-25", end: "2026-12-27", days: 3, holiday: "Christmas" },
  ],
};
const ask = (text) => parseAsk(text, opts);

test("the placeholder example parses", () => {
  assert.deepEqual(ask("Plan 2 days in Kochi"), { city: "Kochi", days: 2 });
});

test("cities, case-insensitive, with common aliases", () => {
  assert.equal(ask("weekend in JAIPUR").city, "Jaipur");
  assert.equal(ask("beaches in goa").city, "Panaji");
  assert.equal(ask("mysore palace").city, "Mysuru");
  assert.equal(ask("cochin backwaters").city, "Kochi");
  assert.equal(ask("new delhi food").city, "Delhi");
  assert.equal(ask("somewhere quiet").city, undefined);
  // the first city mentioned wins
  assert.equal(ask("udaipur or jaipur").city, "Udaipur");
  // aliases only map to cities that exist
  assert.equal(parseAsk("goa", { cities: ["Jaipur"] }).city, undefined);
});

test("days: numbers, words, nights, weeks, day trips", () => {
  assert.equal(ask("3 days").days, 3);
  assert.equal(ask("three days in udaipur").days, 3);
  assert.equal(ask("a 4-day trip").days, 4);
  assert.equal(ask("2 nights").days, 3);
  assert.equal(ask("a couple of days").days, 2);
  assert.equal(ask("a week in kerala").days, 7);
  assert.equal(ask("10 days").days, 7); // the planner tops out at 7
  assert.equal(ask("day trip to jaipur").days, 1);
  assert.equal(ask("just jaipur").days, undefined);
});

test("dates: weekends, tomorrow, weekdays, explicit dates, holidays", () => {
  assert.deepEqual(ask("this weekend"), { date: "2026-12-12", days: 2 });
  assert.equal(ask("next weekend").date, "2026-12-19");
  assert.equal(ask("tomorrow").date, "2026-12-11");
  assert.equal(ask("day after tomorrow").date, "2026-12-12");
  assert.equal(ask("on friday").date, "2026-12-11");
  assert.equal(ask("next monday").date, "2026-12-14");
  assert.equal(ask("25th december").date, "2026-12-25");
  assert.equal(ask("dec 31").date, "2026-12-31");
  assert.equal(ask("5 jan").date, "2027-01-05");
  assert.equal(ask("1 december").date, "2027-12-01"); // passed this year
  assert.equal(ask("christmas in kochi").date, "2026-12-25");
  assert.equal(ask("for holi").date, "2027-03-22");
  assert.equal(ask("in january").date, "2027-01-02"); // first Saturday
  assert.equal(ask("in 15 days").date, "2026-12-25");
  assert.equal(ask("in 15 days").days, undefined);
  assert.equal(ask("sun and sand").date, undefined); // bare "sun" is not Sunday
});

test("long weekend picks the next one ahead", () => {
  assert.deepEqual(ask("long weekend in jaipur"), { city: "Jaipur", date: "2026-12-25", days: 3 });
  assert.deepEqual(nextLongWeekend(opts.longWeekends, TODAY).holiday, "Christmas");
  assert.equal(nextLongWeekend([], TODAY), null);
  assert.equal(parseAsk("long weekend", { today: TODAY }).days, 3);
});

test("interests in the order they were mentioned, no false hits", () => {
  assert.deepEqual(ask("food and forts").interests, ["Food", "Heritage"]);
  assert.deepEqual(ask("museums, street food, gardens").interests, ["History", "Food", "Nature"]);
  assert.deepEqual(ask("craft workshops and markets").interests, ["Craft", "Shopping"]);
  assert.equal(ask("start early, comfortable, great breakfast").interests.join(), "Food");
});

test("pace words map to the API's three paces", () => {
  assert.equal(ask("slow and easy").pace, "Relaxed");
  assert.equal(ask("laid-back days").pace, "Relaxed");
  assert.equal(ask("packed itinerary").pace, "Packed");
  assert.equal(ask("see it all").pace, "Packed");
  assert.equal(ask("balanced").pace, "Balanced");
  assert.equal(ask("jaipur").pace, undefined);
});

test("who is going", () => {
  assert.deepEqual(ask("solo trip"), { group: "Solo", count: 1 });
  assert.deepEqual(ask("with my wife"), { group: "Couple", count: 2 });
  assert.equal(ask("a couple of days").group, undefined);
  assert.deepEqual(ask("with 3 friends"), { group: "Friends", count: 4 });
  assert.deepEqual(ask("family of four"), { group: "Family", count: 4 });
  assert.equal(ask("for 5 people").count, 5);
  assert.equal(ask("we are 6").count, 6);
  assert.equal(ask("for 2 days").count, undefined);
  assert.equal(ask("with friends").group, "Friends");
  assert.equal(ask("for 40 people").count, 15);
});

test("budget, an extra key the plan flow can read", () => {
  assert.equal(ask("under ₹10k").budget, 10000);
  assert.equal(ask("budget 15,000").budget, 15000);
  assert.equal(ask("rs 8000 total").budget, 8000);
  assert.equal(ask("under 1.5 lakh").budget, 150000);
  assert.equal(ask("under 2 days").budget, undefined);
});

test("a full sentence", () => {
  assert.deepEqual(ask("Relaxed 3 days in Udaipur with my family this weekend, lakes and food"), {
    city: "Udaipur", date: "2026-12-12", days: 3, interests: ["Nature", "Food"], pace: "Relaxed", group: "Family",
  });
});

test("empty input gives an empty prefill", () => {
  assert.deepEqual(parseAsk("", opts), {});
  assert.deepEqual(parseAsk(null, opts), {});
});

test("thisWeekend", () => {
  assert.equal(thisWeekend("2026-12-10"), "2026-12-12"); // Thu -> Sat
  assert.equal(thisWeekend("2026-12-12"), "2026-12-12"); // Sat
  assert.equal(thisWeekend("2026-12-13"), "2026-12-13"); // Sun
  assert.equal(thisWeekend("2026-12-14"), "2026-12-19"); // Mon
});

test("quick chips", () => {
  assert.deepEqual(chipPrefill("weekend", { today: TODAY }), { date: "2026-12-12", days: 2 });
  assert.deepEqual(chipPrefill("weekend", { today: "2026-12-13" }), { date: "2026-12-13", days: 1 });
  assert.deepEqual(chipPrefill("friends", {}), { group: "Friends" });
  assert.deepEqual(chipPrefill("budget", {}), { budget: 10000 });
  assert.deepEqual(chipPrefill("long", opts), { date: "2026-12-25", days: 3 });
  assert.equal(chipPrefill("long", { today: TODAY }), null);
});

test("mergePrefill: later wins, interests add up", () => {
  assert.deepEqual(mergePrefill({ city: "Kochi", interests: ["Food"] }, null, { city: "Jaipur", interests: ["Food", "Craft"], pace: undefined }), {
    city: "Jaipur", interests: ["Food", "Craft"],
  });
});
