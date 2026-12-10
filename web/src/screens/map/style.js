// The base map: OpenFreeMap's light "positron" style, fetched at runtime and repainted in
// TripTribe's palette (light or dark, to match the app's theme), with English labels.
// Pure functions, no React and no MapLibre.

export const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

// OpenFreeMap asks for this credit wherever its tiles are shown.
export const ATTRIBUTION = [
  { label: "OpenFreeMap", href: "https://openfreemap.org" },
  { label: "© OpenMapTiles", href: "https://www.openmaptiles.org/" },
  { label: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" },
];

// English where OpenStreetMap has it, else the local name.
export const ENGLISH = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name:latin"], ["get", "name"]];

// Light and airy: cool white land, soft sky water, pale green parks, white streets.
export const PALETTE = {
  land: "#f4f5f3",
  residential: "#eff0ee",
  park: "#dbeee2",
  wood: "#d3e9da",
  water: "#cbe2ee",
  waterway: "#b5d5e6",
  building: "#e7e8eb",
  buildingLine: "#dcdee3",
  road: "#ffffff",
  path: "#e4e6ea",
  casing: "#e0e2e7",
  motorway: "#fde4d4",
  motorwayCasing: "#f1cbb4",
  rail: "#d7dae0",
  railDash: "#ffffff", // the light dashes drawn along a railway
  aeroway: "#e9ebef", // runways, taxiways and apron areas
  aerowayCasing: "#dfe1e6",
  ice: "#f7f9fa",
  boundary: "#c3c7cf",
  label: "#2b2e36",
  labelSoft: "#6b7080",
  roadLabel: "#7a7f8c",
  waterLabel: "#4f7a96",
  halo: "#ffffff",
  routeCasing: "#ffffff", // under the coral trip route (MapCanvas)
};

// Dark: warm near-black land a step above the app's page, muted roads, deep teal water,
// light labels on a dark halo.
export const DARK = {
  land: "#1b1a18",
  residential: "#1f1e1b",
  park: "#1d2a21",
  wood: "#1b281f",
  water: "#132129",
  waterway: "#1d3340",
  building: "#252320",
  buildingLine: "#2d2b28",
  road: "#36332f",
  path: "#2a2825",
  casing: "#24221f",
  motorway: "#563f30",
  motorwayCasing: "#3b2c22",
  rail: "#38352f",
  railDash: "#24221f",
  aeroway: "#2c2a26",
  aerowayCasing: "#24221f",
  ice: "#22211e",
  boundary: "#5a564f",
  label: "#e8e5df",
  labelSoft: "#aaa59d",
  roadLabel: "#99948c",
  waterLabel: "#80a7bf",
  halo: "#161513",
  routeCasing: "#161513",
};

export const PALETTES = { light: PALETTE, dark: DARK };
export const paletteFor = (theme) => PALETTES[theme] || PALETTE;

// Every layer of the base style that paints a colour, and the palette colour it takes, so
// nothing keeps positron's light grey or white on the dark map (style.test.js checks this
// against style-layers.json, a saved list of the base style's layers).
const PAINT = {
  background: { "background-color": "land" },
  park: { "fill-color": "park" },
  water: { "fill-color": "water" },
  landuse_residential: { "fill-color": "residential" },
  landcover_wood: { "fill-color": "wood" },
  landcover_ice_shelf: { "fill-color": "ice" },
  landcover_glacier: { "fill-color": "ice" },
  waterway: { "line-color": "waterway" },
  building: { "fill-color": "building", "fill-outline-color": "buildingLine" },
  road_area_pier: { "fill-color": "land" },
  road_pier: { "line-color": "land" },
  highway_path: { "line-color": "path" },
  highway_minor: { "line-color": "road" },
  highway_major_casing: { "line-color": "casing" },
  highway_major_inner: { "line-color": "road" },
  highway_major_subtle: { "line-color": "casing" },
  tunnel_motorway_casing: { "line-color": "motorwayCasing" },
  tunnel_motorway_inner: { "line-color": "motorway" },
  "aeroway-taxiway": { "line-color": "aeroway" },
  "aeroway-runway-casing": { "line-color": "aerowayCasing" },
  "aeroway-area": { "fill-color": "aeroway" },
  "aeroway-runway": { "line-color": "aeroway" },
  highway_motorway_casing: { "line-color": "motorwayCasing" },
  highway_motorway_inner: { "line-color": "motorway" },
  highway_motorway_subtle: { "line-color": "motorwayCasing" },
  highway_motorway_bridge_casing: { "line-color": "motorwayCasing" },
  highway_motorway_bridge_inner: { "line-color": "motorway" },
  railway: { "line-color": "rail" },
  railway_transit: { "line-color": "rail" },
  railway_service: { "line-color": "rail" },
  railway_dashline: { "line-color": "railDash" },
  railway_transit_dashline: { "line-color": "railDash" },
  railway_service_dashline: { "line-color": "railDash" },
  boundary_3: { "line-color": "boundary" },
  label_city: { "text-color": "label" },
  label_city_capital: { "text-color": "label" },
  label_town: { "text-color": "label" },
  label_village: { "text-color": "labelSoft" },
  label_other: { "text-color": "labelSoft" },
  label_state: { "text-color": "labelSoft" },
  label_country_1: { "text-color": "label" },
  label_country_2: { "text-color": "label" },
  label_country_3: { "text-color": "label" },
  airport: { "text-color": "labelSoft" },
  "highway-name-path": { "text-color": "roadLabel" },
  "highway-name-minor": { "text-color": "roadLabel" },
  "highway-name-major": { "text-color": "roadLabel" },
  waterway_line_label: { "text-color": "waterLabel" },
  water_name_point_label: { "text-color": "waterLabel" },
  water_name_line_label: { "text-color": "waterLabel" },
};
// International and disputed boundary lines are left out: the app is about travel inside India,
// and the lines OpenStreetMap draws there are not the ones Indian maps must show.
export const HIDDEN_IDS = new Set(["boundary_2", "boundary_disputed"]);

const mentionsName = (field) => JSON.stringify(field).includes('"name');

// The colours to paint on a layer: [property, colour] pairs. Only colours, so a drawn map can
// switch palettes with setPaintProperty and keep its sources and our own layers.
export function paintsFor(layer, palette = PALETTE) {
  const out = [];
  if (layer.type === "symbol" && layer.layout?.["text-field"]) out.push(["text-halo-color", palette.halo]);
  for (const [prop, key] of Object.entries(PAINT[layer.id] || {})) out.push([prop, palette[key]]);
  return out;
}

// ---- The Google base map: our own palettes, as JSON map styles and as cloud styles ----
// One palette per theme paints Google's map both ways: as JSON styles (gmaps.js, without a Map
// ID) and as the cloud styles imported into Cloud Console for the Map ID map (docs/map-styles).
// Pastel, never warm or orange. Light: a cool off-white base, white streets, soft lavender
// highways, mint parks, sky water, cool grey labels. Dark: neutral charcoal (neither navy nor
// brown) with lively pastel accents: streets that read, green parks, deep blue water, lavender
// highways. Google's own place icons, business names, bus stops and
// road shields are hidden (our pins show places); lane names are a quiet grey.
export const GOOGLE_PALETTES = {
  // Peach pastel, from the owner's Airbnb reference: cream land, light peach blocks, white streets,
  // pastel green parks and aqua water, warm grey labels, soft tints on the city's areas. Never orange.
  light: {
    ...PALETTE,
    land: "#fcfaf7",
    urban: "#fdf5ef",
    building: "#fdefe7",
    buildingLine: "#f6e3d9",
    park: "#d6f0d1",
    parkLabel: "#5b9a63",
    wood: "#e2f4dc",
    water: "#b5e2f6",
    waterLabel: "#4b93b9",
    road: "#ffffff",
    casing: "#f2e8e0",
    arterial: "#ffffff",
    arterialCasing: "#ecdfd4",
    motorway: "#ffffff",
    motorwayCasing: "#e6d6cb",
    rail: "#eee5de",
    boundary: "#e0d3c9",
    label: "#9b8f87",
    roadLabel: "#a69a92",
    localLabel: "#bcb1a9",
    labelStrong: "#5b514b",
    halo: "#fcfaf7",
    areas: { medical: "#fde6e9", school: "#fdf4d8", sports: "#dcf1d6", worship: "#ebecfc", attraction: "#f2eafc", shopping: "#fdebe2" },
  },
  // Near-black, from the owner's dark reference: neutral blacks, streets clearly lighter, a little
  // colour that isn't muddy: sage parks, slate water, faint tints on the city's areas.
  dark: {
    ...DARK,
    land: "#141415",
    urban: "#171718",
    building: "#1e1e20",
    buildingLine: "#262628",
    park: "#1f302c",
    parkLabel: "#93cdb6",
    wood: "#1c2b28",
    water: "#131d2b",
    waterLabel: "#86a7c8",
    road: "#38383b",
    casing: "#1a1a1c",
    arterial: "#444448",
    arterialCasing: "#202022",
    motorway: "#4d4d52",
    motorwayCasing: "#28282b",
    rail: "#2c2c30",
    boundary: "#3d3d43",
    label: "#a9a9b0",
    roadLabel: "#9a9aa1",
    localLabel: "#808087",
    labelStrong: "#ededf0",
    halo: "#141415",
    areas: { medical: "#2a2024", school: "#29281f", sports: "#1f302c", worship: "#20232d", attraction: "#272332", shopping: "#1f2827" },
  },
};
export const googlePaletteFor = (theme) => GOOGLE_PALETTES[theme] || GOOGLE_PALETTES.light;

const rule = (featureType, elementType, stylers) => ({
  ...(featureType ? { featureType } : {}), ...(elementType ? { elementType } : {}), stylers,
});
const color = (c) => [{ color: c }];
const off = [{ visibility: "off" }];

// The style array for a theme ("light" | "dark"), for google.maps.Map's `styles` option.
// Later rules win over earlier ones, so the general rules come first.
// `p`: a palette other than the theme's (a preview); its optional `areas` tint hospitals, schools,
// sports grounds, places of worship, sights and shopping.
export function googleStyle(theme = "light", p = googlePaletteFor(theme)) {
  const a = p.areas;
  return [
    rule(null, "labels.text.fill", color(p.label)),
    rule(null, "labels.text.stroke", [{ color: p.halo }, { weight: 3 }]),
    rule("landscape", "geometry", color(p.land)),
    rule("landscape.man_made", "geometry", color(p.building)),
    rule("landscape.natural", "geometry", color(p.land)),
    rule("landscape.natural.landcover", "geometry", color(p.wood)),
    rule("poi", "geometry", color(p.land)),
    rule("poi", "labels", off),
    rule("poi.business", null, off),
    rule("poi.park", "geometry", color(p.park)),
    rule("poi.park", "labels.text", [{ visibility: "on" }]),
    rule("poi.park", "labels.text.fill", color(p.label)),
    rule("water", "geometry", color(p.water)),
    rule("water", "labels.text.fill", color(p.waterLabel)),
    rule("road", "geometry.fill", color(p.road)),
    rule("road", "geometry.stroke", color(p.casing)),
    rule("road", "labels.icon", off),
    rule("road", "labels.text.fill", color(p.roadLabel)),
    rule("road.arterial", "geometry.fill", color(p.arterial)),
    rule("road.arterial", "geometry.stroke", color(p.arterialCasing)),
    rule("road.highway", "geometry.fill", color(p.motorway)),
    rule("road.highway", "geometry.stroke", color(p.motorwayCasing)),
    rule("road.local", "labels.text.fill", color(p.localLabel)),
    rule("transit", "labels.icon", [{ saturation: -100 }, { lightness: theme === "dark" ? -35 : 35 }]),
    rule("transit.station.bus", null, off),
    rule("transit.line", "geometry", [{ color: p.rail }, { weight: 0.8 }]),
    rule("transit.station", "geometry", color(p.building)),
    rule("administrative", "geometry.stroke", color(p.boundary)),
    rule("administrative", "geometry.fill", off),
    rule("administrative.land_parcel", null, off),
    rule("administrative.locality", "labels.text.fill", color(p.labelStrong)),
    rule("administrative.neighborhood", "labels.text.fill", color(p.label)),
    ...(a ? [
      rule("poi.medical", "geometry", color(a.medical)),
      rule("poi.school", "geometry", color(a.school)),
      rule("poi.sports_complex", "geometry", color(a.sports)),
      rule("poi.place_of_worship", "geometry", color(a.worship)),
      rule("poi.attraction", "geometry", color(a.attraction)),
      rule("poi.business", "geometry", [{ visibility: "on" }, { color: a.shopping }]), // hidden above, shown again
      rule("poi.business", "labels", off),
    ] : []),
  ];
}

// The cloud style for a theme: Google's cloud JSON (variant, backgroundColor, styles of { id,
// geometry, label }), as Cloud Console's Map Styles imports it, using only what its editor accepts
// without a warning. npm run map-styles writes both to docs/map-styles; a test keeps those files
// equal to this.
export function cloudStyle(theme = "light", p = googlePaletteFor(theme)) {
  const dark = theme === "dark";
  const a = p.areas;
  const area = (id, c) => ({ id, geometry: { fillColor: c } });
  const text = (c) => ({ textFillColor: c, textStrokeColor: p.halo });
  return {
    variant: dark ? "dark" : "light",
    backgroundColor: p.land,
    styles: [
      { id: "natural.land", geometry: { fillColor: p.land } },
      { id: "natural.land.landCover.forest", geometry: { fillColor: p.wood } },
      { id: "natural.land.landCover.shrub", geometry: { fillColor: p.wood } },
      { id: "infrastructure.urbanArea", geometry: { fillColor: p.urban } },
      { id: "infrastructure.building", geometry: { fillColor: p.building, strokeColor: p.buildingLine } },
      { id: "natural.water", geometry: { fillColor: p.water }, label: text(p.waterLabel) },
      { id: "pointOfInterest", geometry: { fillColor: p.urban }, label: { visible: false } },
      { id: "pointOfInterest.recreation.park", geometry: { fillColor: p.park }, label: { visible: true, ...text(p.parkLabel) } },
      { id: "infrastructure.roadNetwork.road", geometry: { fillColor: p.road, strokeColor: p.casing }, label: text(p.roadLabel) },
      { id: "infrastructure.roadNetwork.road.local", label: text(p.localLabel) },
      { id: "infrastructure.roadNetwork.road.arterial", geometry: { fillColor: p.arterial, strokeColor: p.arterialCasing } },
      { id: "infrastructure.roadNetwork.road.highway", geometry: { fillColor: p.motorway, strokeColor: p.motorwayCasing } },
      { id: "infrastructure.roadNetwork.roadShield", label: { visible: false } },
      { id: "infrastructure.railwayTrack", geometry: { fillColor: p.rail } },
      { id: "infrastructure.transitStation", label: text(p.label) },
      { id: "infrastructure.transitStation.busStation", label: { visible: false } },
      { id: "political.landParcel", geometry: { visible: false } },
      { id: "political.city", label: text(p.labelStrong) },
      { id: "political.sublocality", label: text(p.label) },
      { id: "political.neighborhood", label: text(p.label) },
      ...(a ? [
        area("pointOfInterest.emergency.hospital", a.medical),
        area("pointOfInterest.other.school", a.school),
        area("pointOfInterest.recreation.sportsComplex", a.sports),
        area("pointOfInterest.other.placeOfWorship", a.worship),
        area("pointOfInterest.entertainment.touristAttraction", a.attraction),
        area("pointOfInterest.entertainment.historic", a.attraction),
        area("pointOfInterest.retail.shopping", a.shopping),
      ] : []),
    ],
  };
}

export function restyle(style, palette = PALETTE) {
  const out = JSON.parse(JSON.stringify(style));
  out.layers = out.layers.map((layer) => {
    if (HIDDEN_IDS.has(layer.id)) layer.layout = { ...layer.layout, visibility: "none" };
    const field = layer.layout?.["text-field"];
    if (field && mentionsName(field)) layer.layout["text-field"] = ENGLISH;
    for (const [prop, colour] of paintsFor(layer, palette)) layer.paint = { ...layer.paint, [prop]: colour };
    return layer;
  });
  return out;
}
