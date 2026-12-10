import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAX_BOUNDS, canWebGL } from "./geom.js";
import { loadMapLib, loadStyle } from "./load.js";
import { paintsFor, paletteFor } from "./style.js";
import { currentTheme, onThemeChange } from "../../app/theme.js";

// { map, lib } for everything drawn on the map. Only provided once the map has loaded.
export const MapCtx = createContext(null);
export const useMap = () => useContext(MapCtx);

const ROUTE = "tt-route";
const EMPTY = { type: "FeatureCollection", features: [] };
const CORAL = "#ff6a3d";

const viewOf = (map) => {
  const b = map.getBounds(), c = map.getCenter();
  return { zoom: map.getZoom(), box: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], center: { lat: c.lat, lon: c.lng } };
};

// The trip route: walked legs solid, ridden legs dashed, both coral on a casing of the map's
// halo colour (white, or near-black on the dark map).
function addRoute(map, palette) {
  const round = { "line-cap": "round", "line-join": "round" };
  map.addSource(ROUTE, { type: "geojson", data: EMPTY });
  map.addLayer({ id: "tt-route-casing", type: "line", source: ROUTE, layout: round,
    paint: { "line-color": palette.routeCasing, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 16, 10], "line-opacity": 0.95 } });
  map.addLayer({ id: "tt-route-walk", type: "line", source: ROUTE, layout: round, filter: ["==", ["get", "walk"], true],
    paint: { "line-color": CORAL, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3, 16, 5] } });
  map.addLayer({ id: "tt-route-ride", type: "line", source: ROUTE, layout: { "line-join": "round" }, filter: ["==", ["get", "walk"], false],
    paint: { "line-color": CORAL, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3, 16, 5], "line-dasharray": [2, 1.4] } });
}

// The theme changed while the map is open: repaint the base map's colours in place. Only paint
// properties change, so the sources, the route and the pins stay as they are.
function repaint(map, palette) {
  try {
    for (const layer of map.getStyle().layers) {
      if (layer.id.startsWith("tt-")) continue;
      for (const [prop, colour] of paintsFor(layer, palette)) map.setPaintProperty(layer.id, prop, colour);
    }
    if (map.getLayer("tt-route-casing")) map.setPaintProperty("tt-route-casing", "line-color", palette.routeCasing);
  } catch {} // a map being torn down; the next one opens in the right theme anyway
}

// The MapLibre map. Calls onReady(map, built) once it has drawn (built: the start it opened on), or onFail(reason) when it can't:
// "webgl" (this browser can't draw maps) or "offline" (the map's code or style didn't arrive).
//   startRef.current { lat, lon, zoom }: where it opens, read once the code and style are here
//   beforeStart(): an optional promise to wait for as well (a quick location check)
//   onView({ zoom, box, center }) after a move and when the zoom crosses a half level
//   onTap() on the map itself (not a pin); onGesture() when the person pans, zooms or turns it
export function MapCanvas({ startRef, beforeStart, label, onReady, onFail, onView, onTap, onGesture, children }) {
  const el = useRef(null);
  const [ctx, setCtx] = useState(null);
  const cb = useRef(null);
  cb.current = { onReady, onFail, onView, onTap, onGesture };

  useEffect(() => {
    let dead = false;
    let map = null;
    let unwatch = null;
    const theme = currentTheme();
    if (!canWebGL()) {
      cb.current.onFail("webgl");
      return undefined;
    }
    Promise.all([loadMapLib(), loadStyle(theme), beforeStart?.()])
      .then(([lib, style]) => {
        if (dead) return;
        const start = startRef.current;
        try {
          map = new lib.Map({
            container: el.current, style, center: [start.lon, start.lat], zoom: start.zoom,
            attributionControl: false, maxBounds: MAX_BOUNDS, minZoom: 3.5, maxZoom: 18.5,
            pitchWithRotate: false, touchPitch: false, fadeDuration: 160,
          });
        } catch {
          cb.current.onFail("webgl");
          return;
        }
        map.touchZoomRotate.enableRotation();
        const view = () => cb.current.onView?.(viewOf(map));
        let bucket = Math.floor(map.getZoom() * 2);
        map.on("load", () => {
          if (dead) return;
          addRoute(map, paletteFor(theme));
          let showing = theme;
          unwatch = onThemeChange((next) => {
            if (next !== showing) repaint(map, paletteFor((showing = next)));
          });
          setCtx({ map, lib });
          cb.current.onReady?.(map, start);
          view();
        });
        map.on("moveend", view);
        map.on("zoom", () => {
          const b = Math.floor(map.getZoom() * 2);
          if (b !== bucket) {
            bucket = b;
            view();
          }
        });
        // A tap on the map itself, not on a pin. MapLibre hears the click after React has handled
        // it, so a pin the tap just replaced (the picked one is drawn anew) is already detached.
        map.on("click", (e) => {
          const target = e.originalEvent?.target;
          if (target && (!target.isConnected || target.closest?.(".maplibregl-marker"))) return;
          cb.current.onTap?.();
        });
        for (const type of ["dragstart", "zoomstart", "rotatestart"]) {
          map.on(type, (e) => e.originalEvent && cb.current.onGesture?.());
        }
      })
      .catch(() => !dead && cb.current.onFail("offline"));
    return () => {
      dead = true;
      unwatch?.();
      map?.remove();
    };
  }, []);

  return (
    <>
      <div ref={el} className="tt-map-canvas" role="region" aria-label={label} />
      {ctx && <MapCtx.Provider value={ctx}>{children}</MapCtx.Provider>}
    </>
  );
}

// Something drawn at a place on the map: children render into a MapLibre marker.
export function Pin({ lat, lon, anchor = "center", z = 1, children }) {
  const { map, lib } = useMap();
  const [el] = useState(() => document.createElement("div"));
  const marker = useRef(null);
  useLayoutEffect(() => {
    const m = new lib.Marker({ element: el, anchor }).setLngLat([lon, lat]).addTo(map);
    marker.current = m;
    return () => m.remove();
  }, [map, lib, anchor]);
  useLayoutEffect(() => {
    marker.current?.setLngLat([lon, lat]);
  }, [lat, lon]);
  useLayoutEffect(() => {
    el.style.zIndex = String(z);
  }, [z]);
  return createPortal(children, el);
}

// The trip route as GeoJSON lines (see trip.js routeLines).
export function RouteLayer({ data }) {
  const { map } = useMap();
  useEffect(() => {
    try {
      map.getSource(ROUTE)?.setData(data || EMPTY);
    } catch {}
  }, [map, data]);
  useEffect(() => () => {
    try {
      map.getSource(ROUTE)?.setData(EMPTY);
    } catch {}
  }, [map]);
  return null;
}
