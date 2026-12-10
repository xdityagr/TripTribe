import test from "node:test";
import assert from "node:assert/strict";
import { ownCityPhoto, ownPhoto } from "./photo.js";
import { spotFromCity, spotFromOsm, spotFromPlace } from "./results.js";

const lodhiArt = { id: "delhi-5", city: "Delhi", name: "Lodhi Art District", tag: "Craft", lat: 28.581, lon: 77.221, gem: true };

test("a place never shows its city's photo: Lodhi Art District is not Humayun's Tomb", () => {
  assert.equal(ownPhoto(spotFromPlace(lodhiArt)), null);
  assert.equal(ownPhoto(spotFromOsm({ id: "n1", name: "Blue Tokai", lat: 28.6, lon: 77.2, tag: "amenity=cafe" })), null);
  assert.equal(ownPhoto({ id: "saved:1", source: "saved", name: "Somewhere", lat: 1, lon: 1 }), null);
  assert.equal(ownPhoto(null), null);
});

test("a city shows its own photo, and only its own", () => {
  const delhi = ownPhoto(spotFromCity("Delhi", ["Delhi", "", 28.6, 77.2], true));
  assert.equal(delhi.src, "/photos/delhi.webp");
  assert.equal(delhi.caption, "Humayun's Tomb");
  assert.equal(ownPhoto(spotFromCity("Shillong", { state: "Meghalaya", lat: 25.57, lon: 91.88 }, false)), null);
  assert.equal(ownCityPhoto("Jaipur").src, "/photos/jaipur.webp");
  assert.equal(ownCityPhoto("Shillong"), null);
});

test("on the map a guide place's photo comes from its Google pick, which knows it has one, not the place link", async () => {
  const { setPlacePhotos } = await import("../../app/photos.js");
  setPlacePhotos(true);
  try {
    assert.equal(ownPhoto(spotFromPlace(lodhiArt)), null); // its pick (spot.photo) shows it, or its icon tile does
  } finally {
    setPlacePhotos(false);
  }
});
