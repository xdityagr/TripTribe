// A steady, different crop of a photo per place, so a row of places that share their
// city's fallback photo doesn't look like the same picture repeated.
export function photoSpot(id = "") {
  const h = [...id].reduce((a, c) => (a * 33 + c.charCodeAt(0)) % 997, 5);
  return `${(h * 37) % 100}% ${30 + ((h * 11) % 50)}%`;
}
