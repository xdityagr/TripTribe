// Rich details for a place on the map: photos, rating, hours, contact. The lead wires this to
// GET /api/places/details; until then it says there are none, and the card shows what it has.
//
// usePlaceDetails(spot) -> { status: "idle" | "loading" | "done" | "none" | "error", details }
// details (or null):
//   { source: "google",
//     photos: [{ url, width, height, author: { name, uri } }],   // url loads directly in an <img>
//     rating: 4.4, ratings: 1234,                                  // or null
//     price: 1..4 | null,                                          // ₹ to ₹₹₹₹
//     open: { now: true | false | null, today: "9 am – 11 pm", week: ["Monday: 9 am – 11 pm", ...] } | null,
//     phone, website, mapsUrl, address, summary }                  // strings or null
export function usePlaceDetails(spot) {
  return { status: spot ? "none" : "idle", details: null };
}
