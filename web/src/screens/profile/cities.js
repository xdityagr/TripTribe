// The home-city list for the profile: data.home_cities when the backend sends it,
// otherwise the catalogue cities. Searchable by name, state or airport code.

export function homeCityList(data) {
  const home = data?.home_cities;
  if (home && typeof home === "object" && Object.keys(home).length) {
    return Object.entries(home)
      .map(([name, v]) => ({ name, state: v?.state || "", airport: v?.airport || "" }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  return Object.entries(data?.cities || {})
    .map(([name, v]) => ({ name, state: Array.isArray(v) ? v[0] || "" : "", airport: "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// Name starts-with first, then a word in the name, then state or airport code.
export function searchCities(list, query) {
  const q = fold(query);
  if (!q) return list;
  const rank = (c) => {
    const name = fold(c.name);
    if (name.startsWith(q)) return 0;
    if (name.split(/[\s-]+/).some((w) => w.startsWith(q))) return 1;
    if (fold(c.airport) === q) return 1;
    if (name.includes(q)) return 2;
    if (fold(c.state).split(/\s+/).some((w) => w.startsWith(q))) return 3;
    return -1;
  };
  return list
    .map((c) => [rank(c), c])
    .filter(([r]) => r >= 0)
    .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name))
    .map(([, c]) => c);
}
