import test from "node:test";
import assert from "node:assert/strict";
import {
  clockMinutes, goRow, hoursRow, kickerOf, mapsLink, metaLine, openStatus, photosOf, placeFacts, ratingsText, sayOf,
  ticketStub, tipOf,
} from "./card.js";

const photo = { url: "https://x.test/a.jpg", width: 800, height: 600, author: { name: "Nizil Shah", uri: "https://x.test/u" } };
const cafe = {
  id: "g:1", source: "google", googleId: "ChIJ1", name: "The Filter House", type: "South Indian café", rating: 4.6, ratings: 1284,
  price: 2, openNow: true, closesAt: "11 pm", address: "Middle Lane, Khan Market", photo, area: "Khan Market", km: 0.35,
};
const humayun = {
  id: "place:delhi-1", source: "tribe", name: "Humayun’s Tomb", label: "Heritage", city: "Delhi",
  place: { id: "delhi-1", city: "Delhi", tag: "Heritage", opens: 8 * 60, closes: 17 * 60, fee: 40, note: "Follow the garden paths." },
};
const at = (h, m = 0) => new Date(2026, 11, 10, h, m);

test("ratings are counted as India counts them", () => {
  assert.equal(ratingsText(540), "540");
  assert.equal(ratingsText(1284), "1,284");
  assert.equal(ratingsText(68000), "68k");
  assert.equal(ratingsText(110000), "1.1 lakh");
  assert.equal(ratingsText(320000), "3.2 lakh");
  assert.equal(ratingsText(0), null);
  assert.equal(ratingsText(null), null);
});

test("clock times read as minutes after midnight", () => {
  assert.equal(clockMinutes("11 pm"), 23 * 60);
  assert.equal(clockMinutes("10:30 pm"), 22 * 60 + 30);
  assert.equal(clockMinutes("7 AM"), 7 * 60);
  assert.equal(clockMinutes("12 pm"), 12 * 60);
  assert.equal(clockMinutes("12 am"), 24 * 60);
  assert.equal(clockMinutes("23:00"), 23 * 60);
  assert.equal(clockMinutes("soon"), null);
  assert.equal(clockMinutes(""), null);
});

test("open status: open until, closes soon in the last hour, closed, and unknown", () => {
  assert.deepEqual(openStatus(cafe, null, at(18)), { tone: "open", text: "Open now · until 11 pm", short: "Open · till 11 pm" });
  assert.deepEqual(openStatus({ ...cafe, closesAt: "9 pm" }, null, at(20, 15)), { tone: "soon", text: "Closes soon · 9 pm", short: "Closes at 9 pm" });
  assert.equal(openStatus({ ...cafe, closesAt: "1 am" }, null, at(23)).tone, "open"); // closes after midnight
  assert.deepEqual(openStatus({ ...cafe, openNow: false }, null, at(18)), { tone: "shut", text: "Closed now", short: "Closed" });
  assert.equal(openStatus({ id: "x" }, null, at(18)), null);
  assert.equal(openStatus({ ...cafe, closesAt: null }, null, at(18)).text, "Open now");
  // the details win over what the spot was listed with
  assert.equal(openStatus(cafe, { open: { now: false } }, at(18)).tone, "shut");
  assert.equal(openStatus(cafe, { open: { now: true, today: "Open 24 hours" } }, at(18)).text, "Open 24 hours");
  // no closing time given: today's hours say when the stretch open now ends
  const park = { id: "p", openNow: true };
  assert.equal(openStatus(park, { open: { now: true, today: "6 am – 7:30 pm" } }, at(18)).text, "Open now · until 7:30 pm");
  assert.equal(openStatus(park, { open: { now: true, today: "9 am – 1 pm, 4 – 10 pm" } }, at(17)).text, "Open now · until 10 pm");
  assert.equal(openStatus(park, { open: { now: true, today: "9 am – 1 pm, 4 – 10 pm" } }, at(11)).text, "Open now · until 1 pm");
  assert.equal(openStatus(park, { open: { now: true, today: "6 pm – 1 am" } }, at(23)).text, "Open now · until 1 am");
});

test("open status from our catalogue's hours", () => {
  assert.equal(openStatus(humayun, null, at(10)).text, "Open now · until 5 pm");
  assert.equal(openStatus(humayun, null, at(16, 30)).tone, "soon");
  assert.equal(openStatus(humayun, null, at(7)).text, "Closed · opens 8 am");
  assert.equal(openStatus(humayun, null, at(19)).text, "Closed · opens 8 am tomorrow");
});

test("the ticket stub: price per person, else ₹ symbols, else closing time, else rating", () => {
  assert.deepEqual(ticketStub(cafe, { priceText: "₹400–600" }), { label: "Per person", value: "₹400–600", long: true });
  assert.deepEqual(ticketStub(cafe, null), { label: "Price", value: "₹₹", long: false });
  assert.deepEqual(ticketStub({ ...cafe, price: null }, null), { label: "Closes", value: "11 pm", long: false });
  assert.deepEqual(ticketStub({ ...cafe, price: null, closesAt: null }, null), { label: "Rating", value: "4.6", long: false });
  assert.equal(ticketStub({ id: "x" }, null), null);
});

test("the ticket stub: our catalogue's entry fee or meal cost comes first; a market's is skipped", () => {
  assert.deepEqual(ticketStub(humayun, { price: 2 }), { label: "Entry", value: "₹40", long: false });
  assert.equal(ticketStub({ ...humayun, place: { ...humayun.place, fee: 0, tag: "Nature" } }, null).value, "Free");
  assert.deepEqual(ticketStub({ ...humayun, place: { ...humayun.place, tag: "Food", fee: 400 } }, null), { label: "Per person", value: "₹400", long: false });
  assert.equal(ticketStub({ ...humayun, place: { ...humayun.place, tag: "Shopping", fee: 0 } }, null), null);
});

test("today's hours for the ticket and the hours row", () => {
  assert.equal(hoursRow(cafe, { open: { today: "7 am – 11 pm" } }), "Open today · 7 am – 11 pm");
  assert.equal(hoursRow(cafe, { open: { today: "Open 24 hours" } }), "Open 24 hours");
  assert.equal(hoursRow(cafe, { open: { today: "Closed" } }), "Closed today");
  assert.equal(hoursRow(humayun, null), "Open today · 8 am – 5 pm");
  assert.equal(hoursRow(cafe, null), "Open today until 11 pm");
  assert.equal(hoursRow({ id: "x" }, null), null);
});

test("getting there: on foot when close, by auto across town, by road further", () => {
  assert.deepEqual(goRow(0.35), { mode: "walk", text: "6 min walk · 350 m" });
  assert.equal(goRow(2.1).mode, "ride");
  assert.match(goRow(2.1).text, /^\d+ min by auto · 2\.1 km$/);
  assert.match(goRow(60).text, /by road · 60 km$/);
  assert.equal(goRow(0.01).text, "You're here");
  assert.equal(goRow(undefined), null);
});

test("the card's meta line and kicker", () => {
  const f = placeFacts(cafe, null);
  assert.equal(metaLine(cafe, f), "4.6 (1,284) · South Indian café · ₹₹ · 350 m");
  assert.equal(metaLine(cafe, f, { price: false }), "4.6 (1,284) · South Indian café · 350 m");
  assert.equal(kickerOf(cafe, f), "South Indian café · Khan Market");
  assert.equal(kickerOf(humayun, placeFacts(humayun, null)), "Heritage · Delhi");
});

test("facts: the details win, and the spot's own fields fill in when they are missing", () => {
  const f = placeFacts(cafe, { rating: 4.5, ratings: 1300, open: { now: true, week: ["Monday: 7 am – 11 pm"] }, phone: "+91 11 1", website: "javascript:alert(1)" });
  assert.equal(f.rating, 4.5);
  assert.equal(f.type, "South Indian café");
  assert.equal(f.address, "Middle Lane, Khan Market");
  assert.equal(f.website, null, "only web links");
  assert.equal(f.mapsUrl, mapsLink(cafe));
  assert.match(f.mapsUrl, /query_place_id=ChIJ1/);
  assert.equal(f.google, true);
  assert.deepEqual(f.week, ["Monday: 7 am – 11 pm"]);
  assert.equal(placeFacts(humayun, null).google, false);
});

test("photos: the one it was listed with first, then the details' own, never twice", () => {
  const more = { url: "https://x.test/b.jpg", width: 600, height: 800, author: null };
  assert.deepEqual(photosOf(cafe, { photos: [photo, more, { url: "javascript:x" }] }).map((p) => p.url), [photo.url, more.url]);
  assert.deepEqual(photosOf(humayun, null), []);
});

test("what people say: the summary with where it came from, else the top review", () => {
  const f = (d) => placeFacts(cafe, d);
  assert.deepEqual(sayOf(f({ summary: "Strong filter coffee.", summarySource: "reviews", ratings: 1284 })),
    { quote: "Strong filter coffee.", source: "Summed up from 1,284 Google reviews", review: null });
  assert.equal(sayOf(f({ summary: "A café.", summarySource: "google" })).source, "From Google");
  const reviews = [{ author: { name: "Asha", uri: null }, rating: 4, text: "Good dosa.", when: "a week ago" }, { author: { name: "B" }, rating: 5, text: "Best." }];
  assert.equal(sayOf(f({ reviews })).review.author.name, "Asha");
  assert.equal(sayOf(f({})), null);
});

test("the tip card: a person's tip, else our guide's note", () => {
  assert.deepEqual(tipOf({ tip: { text: "Come at 5 pm.", by: { name: "Rohan Mehta" } } }), { text: "Come at 5 pm.", by: "Rohan Mehta" });
  assert.deepEqual(tipOf(humayun), { text: "Follow the garden paths.", by: null });
  assert.equal(tipOf(cafe), null);
});
