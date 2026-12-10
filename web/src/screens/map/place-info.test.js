import test from "node:test";
import assert from "node:assert/strict";
import { cardPhotos, countText, hostOf, openLine, priceText, ratingText, safeUrl, starShare, telHref, tileWidth, weekRows } from "./place-info.js";

test("rating: one decimal, and the share of five stars to fill", () => {
  assert.equal(ratingText(4.36), "4.4");
  assert.equal(ratingText(4), "4.0");
  assert.equal(ratingText(null), null);
  assert.equal(ratingText(0), null);
  assert.equal(starShare(4.4), 0.88);
  assert.equal(starShare(7), 1);
  assert.equal(starShare(undefined), 0);
});

test("how many ratings, short", () => {
  assert.equal(countText(845), "845");
  assert.equal(countText(1234), "1,234");
  assert.equal(countText(23456), "23k");
  assert.equal(countText(0), null);
  assert.equal(countText(null), null);
});

test("price level as rupee signs, with words for screen readers", () => {
  assert.deepEqual(priceText(2), { text: "₹₹", words: "Moderately priced" });
  assert.equal(priceText(4).text, "₹₹₹₹");
  assert.equal(priceText(0), null);
  assert.equal(priceText(5), null);
  assert.equal(priceText(null), null);
});

test("links: only web addresses open, shown by their host", () => {
  assert.equal(safeUrl("https://cafe.in/menu"), "https://cafe.in/menu");
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl(""), null);
  assert.equal(hostOf("https://www.cafe.in/menu"), "cafe.in");
  assert.equal(hostOf("ftp://x"), null);
  assert.equal(hostOf(null), null);
});

test("phone numbers become tel: links", () => {
  assert.equal(telHref("+91 11 4567-8900"), "tel:+911145678900");
  assert.equal(telHref("(011) 2345 6789"), "tel:01123456789");
  assert.equal(telHref("call us"), null);
  assert.equal(telHref(null), null);
});

test("open now, closed now, or just today's hours", () => {
  assert.deepEqual(openLine({ now: true, today: "9 am – 11 pm" }), { state: "open", label: "Open now", hours: "9 am – 11 pm" });
  assert.deepEqual(openLine({ now: false, today: "Closed" }), { state: "shut", label: "Closed now", hours: "Closed" });
  assert.deepEqual(openLine({ now: null, today: "9 am – 5 pm" }), { state: null, label: "Hours", hours: "9 am – 5 pm" });
  assert.equal(openLine({ now: null, today: null }), null);
  assert.equal(openLine(null), null);
});

test("the week, with today marked", () => {
  const thursday = new Date(2026, 11, 10); // 10 Dec 2026
  const rows = weekRows(["Monday: 9 am – 11 pm", "Thursday: 9 am – 12 am", "Sunday: Closed", "", 4], thursday);
  assert.deepEqual(rows, [
    { day: "Monday", hours: "9 am – 11 pm", today: false },
    { day: "Thursday", hours: "9 am – 12 am", today: true },
    { day: "Sunday", hours: "Closed", today: false },
  ]);
  assert.deepEqual(weekRows(null), []);
});

test("photos: loadable ones only, ten at most, with their author", () => {
  const photo = (i, extra = {}) => ({ url: `https://img.example/${i}.jpg`, width: 800, height: 600, author: { name: "Ana", uri: "https://example.com/ana" }, ...extra });
  const out = cardPhotos({ photos: [photo(1), photo(2, { url: "data:x" }), photo(3, { author: { name: "Bo", uri: "javascript:x" } }), photo(4, { author: null, width: 0 })] });
  assert.equal(out.length, 3);
  assert.deepEqual(out[0], { url: "https://img.example/1.jpg", ratio: 800 / 600, author: { name: "Ana", uri: "https://example.com/ana" } });
  assert.deepEqual(out[1].author, { name: "Bo", uri: null });
  assert.equal(out[2].author, null);
  assert.equal(out[2].ratio, 4 / 3);
  assert.equal(cardPhotos({ photos: Array.from({ length: 14 }, (_, i) => photo(i)) }).length, 10);
  assert.deepEqual(cardPhotos(null), []);
});

test("a photo tile keeps the photo's shape, within limits", () => {
  assert.equal(tileWidth(4 / 3, 150), 200);
  assert.equal(tileWidth(0.5, 150), 113);
  assert.equal(tileWidth(3, 150), 240);
});
