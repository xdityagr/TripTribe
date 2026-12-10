// Google Places on the map: spots from Google, photo widths, Tribe picks, and the details shape.
import test from "node:test";
import assert from "node:assert/strict";
import { KINDS, PLACE_COLOR } from "./kinds.js";
import {
  PHOTO_WIDTHS, PICKS_MAX, googleIdOf, mergeResults, nearbyCircle, photoAt, pickKey, picksToAsk, placePhoto,
  recordPicks, spotFromGoogle, spotFromOsm, spotFromPlace, spotsFromGoogle, typeLabel, withPick,
} from "./results.js";
import { shapeDetails } from "./details.js";

const photo = { url: "/api/places/photo?name=places/ChIJ1/photos/AbC&w=800", width: 4032, height: 3024,
  author: { name: "Asha R", uri: "https://maps.google.com/maps/contrib/1" } };
const cafe = {
  id: "ChIJ1", name: "Blue Tokai", kind: "cafes", type: "Coffee shop", lat: 28.6, lon: 77.2, rating: 4.5, ratings: 2310,
  price: 2, openNow: true, closesAt: "11 pm", address: "Khan Market, New Delhi", photo,
};

test("a Google place becomes a spot with its own id space and everything the card shows", () => {
  const s = spotFromGoogle(cafe);
  assert.equal(s.id, "g:ChIJ1");
  assert.equal(s.source, "google");
  assert.equal(s.googleId, "ChIJ1");
  assert.deepEqual([s.name, s.lat, s.lon, s.kind], ["Blue Tokai", 28.6, 77.2, "cafes"]);
  assert.deepEqual([s.icon, s.color], [KINDS.cafes.icon, KINDS.cafes.color]);
  assert.equal(s.label, "Coffee shop");
  assert.equal(s.type, "Coffee shop");
  assert.deepEqual([s.rating, s.ratings, s.price, s.openNow, s.closesAt], [4.5, 2310, 2, true, "11 pm"]);
  assert.equal(s.address, "Khan Market, New Delhi");
  assert.deepEqual(s.photo, photo);
  assert.equal(s.notable, true); // a thousand ratings and more
  for (const k of ["area", "city", "state", "hours"]) assert.equal(s[k], null);
});

test("a Google spot's glyph follows its type when there is one, else its kind", () => {
  assert.equal(spotFromGoogle({ ...cafe, kind: "essentials", type: "ATM" }).icon, "cash");
  assert.equal(spotFromGoogle({ ...cafe, kind: "essentials", type: "Pharmacy" }).icon, "pill");
  assert.equal(spotFromGoogle({ ...cafe, kind: "transit", type: "Bus station" }).icon, "bus");
  assert.equal(spotFromGoogle({ ...cafe, kind: "sights", type: "Hindu temple" }).icon, "landmark");
  assert.equal(spotFromGoogle({ ...cafe, kind: "food", type: "Restaurant" }).icon, KINDS.food.icon);
});

test("search's kind 'other' (or none) is a plain place; nearby's asked-for kind fills a gap", () => {
  const other = spotFromGoogle({ ...cafe, kind: "other", type: "Locality" });
  assert.deepEqual([other.kind, other.icon, other.color, other.label], [null, "pin", PLACE_COLOR, "Locality"]);
  const asked = spotFromGoogle({ ...cafe, kind: undefined, type: null }, "food");
  assert.deepEqual([asked.kind, asked.label], ["food", KINDS.food.label]);
});

test("odd answers are cleaned or left out", () => {
  assert.equal(spotFromGoogle({ ...cafe, lat: null }), null);
  assert.equal(spotFromGoogle({ ...cafe, id: "" }), null);
  const s = spotFromGoogle({ ...cafe, price: 7, rating: "4.5", openNow: "yes", photo: { url: "https://evil.example/x.jpg" } });
  assert.deepEqual([s.price, s.rating, s.openNow, s.photo], [null, null, null, null]);
  assert.deepEqual(spotsFromGoogle([cafe, { id: "x" }, null]).map((x) => x.id), ["g:ChIJ1"]);
  assert.deepEqual(spotsFromGoogle(undefined), []);
});

test("type words read as words", () => {
  assert.equal(typeLabel("Coffee shop"), "Coffee shop");
  assert.equal(typeLabel("coffee_shop"), "Coffee shop");
  assert.equal(typeLabel(""), null);
});

test("Google spots pass through the OSM path and merge with ours", () => {
  const g = spotFromGoogle(cafe);
  assert.equal(spotFromOsm(g, "food"), g);
  const lodhi = spotFromPlace({ id: "delhi-4", city: "Delhi", name: "Lodhi Garden", tag: "Nature", lat: 28.593, lon: 77.219 });
  const dupe = spotFromGoogle({ ...cafe, id: "ChIJ2", name: "Lodhi Gardens", lat: 28.5931, lon: 77.2195, kind: "nature" });
  const merged = mergeResults([lodhi], [dupe, g]);
  assert.deepEqual(merged.map((s) => s.id), ["place:delhi-4", "g:ChIJ1"]);
});

test("a photo at the widths the card and list ask for, never another photo", () => {
  assert.deepEqual(PHOTO_WIDTHS, [160, 400, 800, 1200]);
  assert.equal(photoAt(photo, 160), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=160");
  assert.equal(photoAt(photo, 1200), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=1200");
  assert.equal(photoAt(photo, 132), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=160"); // 44 px at 3x
  assert.equal(photoAt(photo, 500), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=800");
  assert.equal(photoAt(photo, 4000), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=1200");
  assert.equal(photoAt(photo.url, 400), "/api/places/photo?name=places/ChIJ1/photos/AbC&w=400");
  assert.equal(photoAt({ url: "/api/places/photo?w=800&name=a" }, 400), "/api/places/photo?w=400&name=a");
  assert.equal(photoAt({ url: "/api/places/photo?name=a" }, 400), "/api/places/photo?name=a&w=400");
  assert.equal(photoAt(null, 400), null);
  assert.equal(photoAt({}, 400), null);
  // Only the server's own photo endpoint counts as a place's photo.
  assert.equal(placePhoto({ url: "https://example.com/a.jpg" }), null);
  assert.deepEqual(placePhoto({ url: photo.url, author: { uri: "https://x.example/u" } }).author, { name: null, uri: "https://x.example/u" });
});

test("a spot's Google id: given, or read back from a saved 'g:' id", () => {
  assert.equal(googleIdOf(spotFromGoogle(cafe)), "ChIJ1");
  assert.equal(googleIdOf({ id: "g:ChIJ9", source: "saved" }), "ChIJ9");
  assert.equal(googleIdOf({ id: "place:delhi-1", googleId: "ChIJ5" }), "ChIJ5");
  assert.equal(googleIdOf({ id: "osm:W1" }), null);
  assert.equal(googleIdOf({ id: "g:" }), null);
  assert.equal(googleIdOf(null), null);
});

test("what's around asks about the circle reaching the box's corners, within 200 m to 5 km", () => {
  const c = nearbyCircle([77.19, 28.6, 77.21, 28.62]);
  assert.deepEqual([c.lat.toFixed(6), c.lon.toFixed(6)], ["28.610000", "77.200000"]);
  assert.ok(c.radius > 1400 && c.radius < 1500, String(c.radius));
  assert.equal(nearbyCircle([77.2, 28.6, 77.2001, 28.6001]).radius, 200);
  assert.equal(nearbyCircle([76.9, 28.4, 77.5, 28.9]).radius, 5000);
});

const place = (id, name, lat = 28.6, lon = 77.2) => spotFromPlace({ id, city: "Delhi", name, tag: "Heritage", lat, lon });

test("picks: one batch of catalogue ids not yet asked, at most twenty", () => {
  const memo = new Map([["delhi-2", null]]);
  const asking = new Set(["delhi-3"]);
  const spots = [place("delhi-1", "Humayun's Tomb"), place("delhi-2", "Qutub Minar"), place("delhi-3", "Red Fort"),
    place("delhi-1", "Humayun's Tomb"), spotFromGoogle(cafe), { id: "osm:W1", name: "x", lat: 1, lon: 2 }];
  assert.deepEqual(picksToAsk(spots, memo, asking), [{ key: "delhi-1", name: "Humayun's Tomb", lat: 28.6, lon: 77.2 }]);
  const many = Array.from({ length: 30 }, (_, i) => place("p" + i, "P" + i));
  assert.equal(PICKS_MAX, 20);
  assert.equal(picksToAsk(many, new Map()).length, 20);
  assert.equal(pickKey(place("delhi-9", "x")), "delhi-9");
  assert.equal(pickKey(spotFromGoogle(cafe)), null);
});

test("picks: every answer is remembered, so the same view never asks again", () => {
  const memo = new Map();
  const items = picksToAsk([place("delhi-1", "Humayun's Tomb"), place("delhi-2", "Qutub Minar"), place("x-1", "Nowhere")], memo);
  recordPicks(memo, items, { "delhi-1": { id: "ChIJh", photo }, "delhi-2": { id: null, photo: null } });
  assert.deepEqual(memo.get("delhi-1"), { id: "ChIJh", photo });
  assert.equal(memo.get("delhi-2"), null);
  assert.equal(memo.get("x-1"), null); // not in the answer: nothing to find
  assert.deepEqual(picksToAsk([place("delhi-1", "a"), place("delhi-2", "b"), place("x-1", "c")], memo), []);
  const s = withPick(place("delhi-1", "Humayun's Tomb"), memo);
  assert.deepEqual([s.id, s.source, s.googleId, s.photo], ["place:delhi-1", "tribe", "ChIJh", photo]);
  const plain = place("delhi-2", "Qutub Minar");
  assert.equal(withPick(plain, memo), plain);
});

test("details: every field the card reads, only the place's own photos", () => {
  const d = shapeDetails({
    source: "google", id: "ChIJ1", rating: 4.4, ratings: 120, price: 2, priceText: "₹200–400",
    photos: [photo, { url: "https://elsewhere.example/p.jpg" }],
    open: { now: false, today: "9 am – 11 pm", week: ["Monday: 9 am – 11 pm", 3] },
    phone: "011 4567 8900", website: "https://bluetokai.com", mapsUrl: "https://maps.google.com/?cid=1", address: "Khan Market",
    summary: "Roastery café.", summarySource: "google", highlights: ["Outdoor seating", ""],
    reviews: [{ author: { name: "Ravi" }, rating: 5, text: "Great pour-over.", when: "a week ago" }, { text: "" }],
  });
  assert.equal(d.source, "google");
  assert.deepEqual(d.photos, [photo]);
  assert.deepEqual(d.open, { now: false, today: "9 am – 11 pm", week: ["Monday: 9 am – 11 pm"] });
  assert.deepEqual(d.highlights, ["Outdoor seating"]);
  assert.deepEqual(d.reviews, [{ author: { name: "Ravi", uri: null }, rating: 5, text: "Great pour-over.", when: "a week ago" }]);
  assert.equal(d.priceText, "₹200–400");
  const bare = shapeDetails({});
  for (const k of ["rating", "ratings", "price", "open", "phone", "website", "mapsUrl", "address", "summary", "kind", "type"]) {
    assert.equal(bare[k], null, k);
  }
  assert.deepEqual([bare.photos, bare.highlights, bare.reviews], [[], [], []]);
  assert.equal(shapeDetails(null), null);
});
