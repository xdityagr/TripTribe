// The two machine-readable lines at the foot of the traveller card, passport style:
//   TT<BLR<SHARMA<<AANYA<<<<<<<<<<
//   3TRIPS<7DAYS<3CITIES<<2026<<<<
// Built from real profile numbers; letters only, padded or cut to `width` with "<".

const clean = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .trim();

// `fields` ([[3, "TRIPS"], [12, "TRIBE"]]) replaces the default trips/days/cities on line two.
export function mrzLines({ name, code, trips = 0, days = 0, cities = 0, year, fields }, width = 30) {
  const parts = clean(name).split(/\s+/).filter(Boolean);
  const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0] || "TRAVELLER";
  const given = parts.length > 1 ? parts.slice(0, -1).join("<") : "";
  const pad = (s) => (s + "<".repeat(width)).slice(0, width);
  return [
    pad(`TT<${clean(code).replace(/\s/g, "") || "IND"}<${surname}<<${given}`),
    pad(
      (fields || [[trips, "TRIPS"], [days, "DAYS"], [cities, "CITIES"]]).map(([n, w]) => `${n ?? 0}${w}`).join("<") + `<<${year || ""}`,
    ),
  ];
}
