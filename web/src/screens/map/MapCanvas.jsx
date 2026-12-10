import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { placesConfig } from "./fetch.js";
import { CORAL, ROUTE_INK } from "./camera.js";
import { MAX_BOUNDS, canWebGL } from "./geom.js";
import { googleRefused, loadGoogle, loadMapLib, loadStyle, onGoogleRefusal, setEngine } from "./load.js";
import { paintsFor, paletteFor } from "./style.js";
import { currentTheme, onThemeChange } from "../../app/theme.js";

// { map, lib } for everything drawn on the map. Only provided once the map has loaded.
// map is a MapLibre map, or Google's dressed as one (gmaps.js); lib.Marker draws a pin on either.
export const MapCtx = createContext(null);
export const useMap = () => useContext(MapCtx);

const ROUTE = "tt-route";
const EMPTY = { type: "FeatureCollection", features: [] };
const MIN_ZOOM = 3.5;
const MAX_ZOOM = 18.5;
const CONFIG_WAIT = 4000; // ms to hear whether Google is on before opening the free map
const GOOGLE_DRAW_WAIT = 15000; // ms from building Google's map to its first draw

const viewOf = (map) => {
  const b = map.getBounds(), c = map.getCenter();
  return { zoom: map.getZoom(), box: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], center: { lat: c.lat, lon: c.lng } };
};

// The trip route, as on Google's map (camera.js routeLook): coral on an edge of the map's colour,
// over a soft shadow; walked legs solid, ridden legs dashed (still here: MapLibre's dashes don't
// flow). Widths in px from zoom 10 to 16, as routeWidths.
const width = (from, to) => ["interpolate", ["linear"], ["zoom"], 10, from, 16, to];
function routeLayers(theme) {
  const t = ROUTE_INK[theme === "dark" ? "dark" : "light"];
  const round = { "line-cap": "round", "line-join": "round" };
  return [
    { id: "tt-route-shadow", type: "line", source: ROUTE, layout: round,
      paint: { "line-color": t.shadow, "line-width": width(6 + t.spread, 10 + t.spread), "line-opacity": t.shade, "line-blur": 2 } },
    { id: "tt-route-casing", type: "line", source: ROUTE, layout: round,
      paint: { "line-color": t.casing, "line-width": width(6, 10) } },
    { id: "tt-route-walk", type: "line", source: ROUTE, layout: round, filter: ["==", ["get", "walk"], true],
      paint: { "line-color": CORAL, "line-width": width(3, 5) } },
    { id: "tt-route-ride", type: "line", source: ROUTE, layout: round, filter: ["==", ["get", "walk"], false],
      paint: { "line-color": CORAL, "line-width": width(3, 5), "line-dasharray": [1, 2.4] } }, // round ends add a width: 2 on, 1.4 off
  ];
}
function addRoute(map, theme) {
  map.addSource(ROUTE, { type: "geojson", data: EMPTY });
  for (const layer of routeLayers(theme)) map.addLayer(layer);
}

// The theme changed while the map is open: repaint the base map's colours in place. Only paint
// properties change, so the sources, the route and the pins stay as they are.
function repaint(map, palette, theme) {
  try {
    for (const layer of map.getStyle().layers) {
      if (layer.id.startsWith("tt-")) continue;
      for (const [prop, colour] of paintsFor(layer, palette)) map.setPaintProperty(layer.id, prop, colour);
    }
    for (const layer of routeLayers(theme)) {
      if (!map.getLayer(layer.id)) continue;
      for (const prop of ["line-color", "line-opacity", "line-width"]) if (layer.paint[prop] !== undefined) map.setPaintProperty(layer.id, prop, layer.paint[prop]);
    }
  } catch {} // a map being torn down; the next one opens in the right theme anyway
}

// What covers Google's map: the search bar and chips at the top, a sheet at the bottom (at its
// rest, or wherever a drag holds it). Told to the map, which keeps Google's logo and credits in
// sight above the sheet. -> stop watching
function watchChrome(canvas, map) {
  const root = canvas.closest(".tt-map") || canvas.parentElement;
  if (!root || typeof ResizeObserver === "undefined") return () => {};
  const measure = () => {
    const top = root.querySelector(":scope > .tt-map-top");
    let bottom = 0;
    for (const sheet of root.querySelectorAll(":scope > .tt-map-sheet")) bottom = Math.max(bottom, sheet.offsetHeight);
    map.setInsets({ top: top ? top.offsetTop + top.offsetHeight : 0, bottom });
  };
  const sizes = new ResizeObserver(measure);
  const watched = new Set();
  const scan = () => {
    for (const el of root.querySelectorAll(":scope > .tt-map-sheet, :scope > .tt-map-top")) {
      if (!watched.has(el)) sizes.observe(el);
      watched.add(el);
    }
    for (const el of watched) {
      if (el.isConnected) continue;
      sizes.unobserve(el);
      watched.delete(el);
    }
    measure();
  };
  const children = new MutationObserver(scan);
  children.observe(root, { childList: true });
  sizes.observe(root);
  scan();
  return () => {
    children.disconnect();
    sizes.disconnect();
  };
}

// The map. Google's when the server has Places on with a browser key; MapLibre's otherwise, and
// whenever Google doesn't load, is slow or refuses the key (then quietly, in its place).
// Calls onReady(map, built) once it has drawn (built: the start it opened on), or onFail(reason)
// when it can't: "webgl" (this browser can't draw maps) or "offline" (the map's code or style
// didn't arrive).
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
    let undo = []; // what to stop when this map goes
    let theme = currentTheme();
    const waitStart = beforeStart?.();
    const teardown = () => {
      for (const fn of undo) fn();
      undo = [];
      const m = map;
      map = null;
      m?.remove();
    };

    // Both engines: the view, taps and gestures, then onReady once it has drawn (and `loaded`).
    const wire = (m, lib, start, loaded) => {
      const view = () => cb.current.onView?.(viewOf(m));
      let bucket = Math.floor(m.getZoom() * 2);
      m.on("load", () => {
        if (dead || map !== m) return;
        loaded();
        setCtx({ map: m, lib });
        cb.current.onReady?.(m, start);
        view();
      });
      m.on("moveend", view);
      m.on("zoom", () => {
        const b = Math.floor(m.getZoom() * 2);
        if (b !== bucket) {
          bucket = b;
          view();
        }
      });
      // A tap on the map itself, not on a pin. The map hears the click after React has handled
      // it, so a pin the tap just replaced (the picked one is drawn anew) is already detached.
      m.on("click", (e) => {
        const target = e.originalEvent?.target;
        if (target && (!target.isConnected || target.closest?.(".maplibregl-marker, .tt-gm-pin"))) return;
        cb.current.onTap?.();
      });
      for (const type of ["dragstart", "zoomstart", "rotatestart"]) {
        m.on(type, (e) => e.originalEvent && cb.current.onGesture?.());
      }
    };

    const openMapLibre = () => {
      setEngine("maplibre");
      if (!canWebGL()) {
        cb.current.onFail("webgl");
        return;
      }
      Promise.all([loadMapLib(), loadStyle(theme), waitStart])
        .then(([lib, style]) => {
          if (dead) return;
          const start = startRef.current;
          let m;
          try {
            m = new lib.Map({
              container: el.current, style, center: [start.lon, start.lat], zoom: start.zoom,
              attributionControl: false, maxBounds: MAX_BOUNDS, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM,
              pitchWithRotate: false, touchPitch: false, fadeDuration: 160,
            });
          } catch {
            cb.current.onFail("webgl");
            return;
          }
          map = m;
          m.touchZoomRotate.enableRotation();
          wire(m, lib, start, () => {
            addRoute(m, theme);
            let showing = theme;
            undo.push(onThemeChange((next) => {
              if (next === showing) return;
              showing = next;
              repaint(m, paletteFor(next), next);
            }));
          });
        })
        .catch(() => !dead && cb.current.onFail("offline"));
    };

    // Close the map, keeping where it was, so the next one opens there.
    const close = () => {
      const m = map;
      if (m?.loaded()) {
        const c = m.getCenter();
        startRef.current = { ...startRef.current, lat: c.lat, lon: c.lng, zoom: m.getZoom() };
      }
      teardown();
      setCtx(null);
    };
    // Google turned the map away after all (the key, or no first draw): the free map, from where
    // Google's was.
    const instead = () => {
      if (dead) return;
      close();
      openMapLibre();
    };

    const openGoogle = (key, mapId) => {
      setEngine("google");
      Promise.all([loadGoogle(key), waitStart])
        .then(([{ createGoogleMap, Marker }]) => {
          if (dead) return;
          const host = document.createElement("div");
          host.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
          el.current.appendChild(host);
          const start = startRef.current;
          const m = createGoogleMap(host, {
            center: [start.lon, start.lat], zoom: start.zoom, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, maxBounds: MAX_BOUNDS, theme, mapId,
          });
          map = m;
          const late = setTimeout(() => !m.loaded() && instead(), GOOGLE_DRAW_WAIT);
          undo.push(() => clearTimeout(late), onGoogleRefusal(instead), () => host.remove());
          wire(m, { Marker }, start, () => {
            clearTimeout(late);
            let showing = theme;
            undo.push(onThemeChange((next) => {
              if (next === showing || dead) return;
              if (!m.fixedTheme) return m.setTheme((showing = next));
              // A Map ID map keeps its colour scheme: open a new one in the new theme, here.
              theme = next;
              close();
              openGoogle(key, mapId);
            }));
            undo.push(watchChrome(el.current, m));
          });
          if (googleRefused()) instead();
        })
        .catch(() => !dead && openMapLibre());
    };

    const unsure = new Promise((resolve) => setTimeout(() => resolve({ enabled: false, mapsKey: null }), CONFIG_WAIT));
    Promise.race([placesConfig(), unsure]).then((cfg) => {
      if (dead) return;
      if (cfg.enabled && cfg.mapsKey) openGoogle(cfg.mapsKey, cfg.mapId);
      else openMapLibre();
    });
    return () => {
      dead = true;
      teardown();
    };
  }, []);

  return (
    <>
      <div ref={el} className="tt-map-canvas" role="region" aria-label={label} />
      {ctx && <MapCtx.Provider value={ctx}>{children}</MapCtx.Provider>}
    </>
  );
}

// Something drawn at a place on the map: children render into a marker (MapLibre's, or the
// Google map's own, with the same anchors).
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
