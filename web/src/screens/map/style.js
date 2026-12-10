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

// ---- The Google base map (gmaps.js): the same palettes as JSON map styles ----
// Google's map is painted with a list of { featureType, elementType, stylers } rules. The light
// map takes a warmer land than the MapLibre one; the dark map takes the dark palette as it is.
// Google's own POI icons and business names are hidden: our pins show places. Transit lines
// stay, faintly.
export const GOOGLE_PALETTES = {
  light: {
    ...PALETTE,
    land: "#f1efe9",
    building: "#e9e5dc",
    park: "#d2e6c9",
    wood: "#dbe8d1",
    water: "#c3dbea",
    road: "#ffffff",
    casing: "#e3ddd1",
    motorway: "#ffffff",
    motorwayCasing: "#dcd3c3",
    rail: "#dcd7cd",
    boundary: "#cfc8bb",
    label: "#8f949c",
    roadLabel: "#8f949c",
    labelStrong: "#6b7080", // city and area names, a step darker than the rest
    halo: "#f1efe9",
  },
  dark: { ...DARK, label: DARK.labelSoft, labelStrong: DARK.label },
};
export const googlePaletteFor = (theme) => GOOGLE_PALETTES[theme] || GOOGLE_PALETTES.light;

const rule = (featureType, elementType, stylers) => ({
  ...(featureType ? { featureType } : {}), ...(elementType ? { elementType } : {}), stylers,
});
const color = (c) => [{ color: c }];
const off = [{ visibility: "off" }];

// The style array for a theme ("light" | "dark"), for google.maps.Map's `styles` option.
export function googleStyle(theme = "light") {
  const p = googlePaletteFor(theme);
  return [
    rule(null, "labels.text.fill", color(p.label)),
    rule(null, "labels.text.stroke", [{ color: p.halo }, { weight: 3 }]),
    rule("landscape", "geometry", color(p.land)),
    rule("landscape.man_made", "geometry", color(p.building)),
    rule("landscape.natural", "geometry", color(p.land)),
    rule("landscape.natural.landcover", "geometry", color(p.wood)),
    rule("poi", "geometry", color(p.land)),
    rule("poi", "labels.icon", off),
    rule("poi.business", null, off),
    rule("poi.park", "geometry", color(p.park)),
    rule("poi.park", "labels.text.fill", color(p.label)),
    rule("water", "geometry", color(p.water)),
    rule("water", "labels.text.fill", color(p.waterLabel)),
    rule("road", "geometry.fill", color(p.road)),
    rule("road", "geometry.stroke", color(p.casing)),
    rule("road", "labels.icon", off),
    rule("road", "labels.text.fill", color(p.roadLabel)),
    rule("road.highway", "geometry.fill", color(p.motorway)),
    rule("road.highway", "geometry.stroke", color(p.motorwayCasing)),
    rule("road.local", "geometry.stroke", color(p.casing)),
    rule("transit", "labels.icon", [{ saturation: -60 }, { lightness: theme === "dark" ? -20 : 20 }]),
    rule("transit.line", "geometry", [{ color: p.rail }, { weight: 0.8 }]),
    rule("transit.station", "geometry", color(p.building)),
    rule("administrative", "geometry.stroke", color(p.boundary)),
    rule("administrative", "geometry.fill", off),
    rule("administrative.land_parcel", null, off),
    rule("administrative.locality", "labels.text.fill", color(p.labelStrong)),
    rule("administrative.neighborhood", "labels.text.fill", color(p.label)),
  ];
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
