// Rich details for a place on the map: photos, rating, hours, contact, from Google Places
// (GET /api/places/details?id=, backend/places.py). Only for a spot Google knows (a googleId, a
// "g:" id, or a Tribe pick the session matched); for anything else, or with Places off, it says
// there are none and the card shows what it has.
//
// usePlaceDetails(spot) -> { status: "idle" | "loading" | "done" | "none" | "error", details }
// details (or null):
//   { source: "google",
//     photos: [{ url, width, height, author: { name, uri } }],   // url loads directly in an <img>
//     rating: 4.4, ratings: 1234,                                  // or null
//     price: 1..4 | null,                                          // ₹ to ₹₹₹₹
//     open: { now: true | false | null, today: "9 am – 11 pm", week: ["Monday: 9 am – 11 pm", ...] } | null,
//     phone, website, mapsUrl, address, summary,                   // strings or null
//     kind, type, priceText, summarySource,                        // strings or null
//     highlights: ["Outdoor seating", ...],
//     reviews: [{ author: { name, uri }, rating, text, when }] }
// Asked afresh each time a card opens: nothing is kept once the card closes or moves on, and a
// newer spot cancels the older request.
import { useEffect, useState } from "react";
import { fallsBack, getJson, placesConfig } from "./fetch.js";
import { pickFor } from "./hooks.js";
import { googleIdOf, personOf, placePhoto } from "./results.js";

const IDLE = { status: "idle", details: null };
const NONE = { status: "none", details: null };
const LOADING = { status: "loading", details: null };

const str = (v) => (typeof v === "string" && v.trim() ? v : null);
const num = (v) => (Number.isFinite(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v : []);

// The server's answer, with every field the card reads present (null or []), and only the
// place's own photos (as the photo endpoint serves them).
export function shapeDetails(d) {
  if (!d || typeof d !== "object") return null;
  const open = d.open && typeof d.open === "object"
    ? { now: typeof d.open.now === "boolean" ? d.open.now : null, today: str(d.open.today), week: list(d.open.week).filter((x) => typeof x === "string") }
    : null;
  return {
    ...d,
    source: "google",
    photos: list(d.photos).map(placePhoto).filter(Boolean),
    rating: num(d.rating), ratings: num(d.ratings),
    price: Number.isInteger(d.price) && d.price >= 1 && d.price <= 4 ? d.price : null,
    open,
    phone: str(d.phone), website: str(d.website), mapsUrl: str(d.mapsUrl), address: str(d.address), summary: str(d.summary),
    kind: str(d.kind), type: str(d.type), priceText: str(d.priceText), summarySource: str(d.summarySource),
    highlights: list(d.highlights).filter((h) => typeof h === "string" && h.trim()),
    reviews: list(d.reviews).filter((r) => r && typeof r.text === "string" && r.text.trim()).map((r) => ({
      author: personOf(r.author), rating: num(r.rating), text: r.text, when: str(r.when),
    })),
  };
}

export function usePlaceDetails(spot) {
  const id = spot ? googleIdOf(spot) || pickFor(spot)?.id || null : null;
  const [state, setState] = useState({ id: null, ...IDLE });
  useEffect(() => {
    setState({ id, ...(id ? LOADING : IDLE) }); // a closed or changed card keeps nothing
    if (!id) return undefined;
    const ctrl = new AbortController();
    placesConfig()
      .then((cfg) => {
        if (ctrl.signal.aborted) return;
        if (!cfg.enabled) return setState({ id, ...NONE });
        return getJson("places/details?id=" + encodeURIComponent(id), ctrl.signal).then((body) => {
          const details = shapeDetails(body);
          setState({ id, status: details ? "done" : "none", details });
        });
      })
      .catch((e) => {
        if (e?.name === "AbortError" || ctrl.signal.aborted) return;
        const off = e?.code === "places_off";
        fallsBack(e); // notes Places being off for the session
        setState({ id, ...(off ? NONE : { status: "error", details: null }) });
      });
    return () => ctrl.abort();
  }, [id]);
  if (!spot) return IDLE;
  if (!id) return NONE;
  return state.id === id ? { status: state.status, details: state.details } : LOADING;
}
