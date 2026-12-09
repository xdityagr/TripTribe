import { useState } from "react";

const read = (k) => {
  try {
    const v = JSON.parse(localStorage.getItem(k) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
// Saved cities (legacy key, kept) and saved places, in this browser.
export function useSaved() {
  const [cities, setCities] = useState(() => read("triptribe.saved"));
  const [places, setPlaces] = useState(() => read("tt.saved.places"));
  const flip = (list, set, key) => (x) => {
    const next = list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    return next.includes(x);
  };
  return {
    cities, places,
    toggleCity: flip(cities, setCities, "triptribe.saved"),
    togglePlace: flip(places, setPlaces, "tt.saved.places"),
  };
}
