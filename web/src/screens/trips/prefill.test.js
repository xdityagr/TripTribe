import test from "node:test";
import assert from "node:assert/strict";
import { goodNow } from "./prefill.js";

const data = {
  cities: { Jaipur: [], Udaipur: [], Kochi: [] },
  city_info: { Jaipur: { best_months: [11, 12, 1, 2] }, Udaipur: { best_months: [9, 10, 11, 12] }, Kochi: { best_months: [6, 7] } },
};

test("cities good this month, in catalogue order", () => {
  assert.deepEqual(goodNow(data, 12), ["Jaipur", "Udaipur"]);
  assert.deepEqual(goodNow(data, 7), ["Kochi"]);
});

test("every city when nothing fits or there is no city info yet", () => {
  assert.deepEqual(goodNow(data, 4), ["Jaipur", "Udaipur", "Kochi"]);
  assert.deepEqual(goodNow({ cities: data.cities }, 12), ["Jaipur", "Udaipur", "Kochi"]);
  assert.deepEqual(goodNow(null, 12), []);
});
