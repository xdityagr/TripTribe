// The Google base map, dressed as a MapLibre map, so MapScreen, the pins and the controls drive
// it the same way. Loaded only when the server has Places on (load.js loadGoogle).
//
// What it answers, in MapLibre's words and MapLibre's zoom numbers (camera.js):
//   getZoom getCenter getBounds project unproject getBearing (0) getPitch isMoving loaded
//   jumpTo easeTo flyTo fitBounds panTo zoomTo zoomIn zoomOut (center, zoom, offset, padding,
//   duration, speed, curve, maxZoom, linear, essential, pitch; a move stops for a person's gesture)
//   getPadding setPadding resetNorth stop resize remove getContainer getCanvas
//   on off once: load move movestart moveend zoom zoomstart dragstart drag dragend click
//     (rotate and rotatestart never fire: the map doesn't turn, so the compass never shows)
//   getSource("tt-route").setData(geojson): the trip route as polylines
// and, for Google alone:
//   setTheme("light" | "dark"): repaints the map's styles and the route's edge and shadow
//   canTilt(): whether moves may tilt (pitch): only Google's vector map (a Map ID) can
//   flowing(): whether the route's clock runs (while a route is shown, unless motion is reduced)
//   setInsets({ top, bottom }): px the screen's own chrome covers at the top (search, chips) and
//     the bottom (the sheet at its rest). Google's logo and credits are lifted above `bottom`,
//     unaltered, never higher than just under `top`.
// Pins are lib.Marker as MapLibre has it ({ element, anchor }, setLngLat, addTo, remove), all
// drawn by one OverlayView with the same anchors.
import {
  DRAW, anchorOf, centreFor, drawnOf, ease, easePath, fitCamera, flyPath, fromGoogleZoom, liftFor, padOf, partOf, pathLength,
  project, routeDraw, routeFlow, routeLook, toGoogleZoom, unproject, visibleBounds,
} from "./camera.js";
import { googlePaletteFor, googleStyle } from "./style.js";

export const ROUTE = "tt-route";
// MapLibre's marker anchors, as a translate after the point.
const ANCHORS = {
  center: "translate(-50%,-50%)", top: "translate(-50%,0)", bottom: "translate(-50%,-100%)",
  left: "translate(0,-50%)", right: "translate(-100%,-50%)", "top-left": "translate(0,0)",
  "top-right": "translate(-100%,0)", "bottom-left": "translate(0,-100%)", "bottom-right": "translate(-100%,-100%)",
};
const USER = { originalEvent: { type: "gesture" } }; // what a person did, as MapLibre marks it
const GESTURES = ["pointerdown", "wheel", "touchstart", "dblclick"]; // heard on the map's box, first
const reducedMotion = () => !!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
// The route draws itself in only with frames to draw on and without reduced motion.
const moves = () => !reducedMotion() && typeof globalThis.requestAnimationFrame === "function";
const REST_WAIT = 1500; // ms a new route waits for the map to settle before drawing in anyway
const SETTLE = 200; // ms a new route waits first, in case the map is about to fly to it

// [lon, lat], { lng, lat } or { lon, lat } -> { lat, lon }
export function toPoint(c) {
  if (Array.isArray(c)) return { lat: +c[1], lon: +c[0] };
  return { lat: +c.lat, lon: +(c.lng ?? c.lon) };
}
const lngLat = (p) => ({ lng: p.lon, lat: p.lat, toArray: () => [p.lon, p.lat] });
// [[w, s], [e, n]], [w, s, e, n] or a bounds object -> [[w, s], [e, n]]
export function toBounds(b) {
  if (Array.isArray(b) && b.length === 4) return [[+b[0], +b[1]], [+b[2], +b[3]]];
  const [sw, ne] = Array.isArray(b) ? b : [b.getSouthWest?.() ?? b._sw, b.getNorthEast?.() ?? b._ne];
  const a = toPoint(sw), z = toPoint(ne);
  return [[a.lon, a.lat], [z.lon, z.lat]];
}

// Everything the map needs from a loaded google.maps: the map class and lib.Marker.
export function googleEngine(g) {
  // Every pin on one overlay, in the pane that takes taps, placed by Google's own projection.
  class PinLayer extends g.OverlayView {
    constructor() {
      super();
      this.items = new Set();
      this.box = document.createElement("div");
      this.box.style.cssText = "position:absolute;left:0;top:0";
    }
    onAdd() {
      this.getPanes().overlayMouseTarget.appendChild(this.box);
    }
    onRemove() {
      this.box.remove();
    }
    draw() {
      const proj = this.getProjection();
      if (proj) for (const m of this.items) this.place(m, proj);
    }
    place(m, proj = this.getProjection()) {
      if (!proj || !m._at) return;
      const p = proj.fromLatLngToDivPixel(m._at);
      if (p) m._el.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px) ${ANCHORS[m._anchor] || ANCHORS.center}`;
    }
    add(m) {
      this.items.add(m);
      this.box.appendChild(m._el);
      this.place(m);
    }
    drop(m) {
      this.items.delete(m);
      m._el.remove();
    }
  }

  class Marker {
    constructor({ element, anchor = "center" } = {}) {
      this._el = element || document.createElement("div");
      this._el.classList.add("tt-gm-pin");
      Object.assign(this._el.style, { position: "absolute", left: "0", top: "0", willChange: "transform" });
      this._anchor = anchor;
      this._at = null;
      this._map = null;
    }
    setLngLat(c) {
      const p = toPoint(c);
      this._at = new g.LatLng(p.lat, p.lon);
      this._map?._pins.place(this);
      return this;
    }
    getLngLat() {
      return this._at ? lngLat({ lat: this._at.lat(), lon: this._at.lng() }) : null;
    }
    getElement() {
      return this._el;
    }
    addTo(map) {
      this.remove();
      this._map = map;
      map._pins.add(this);
      return this;
    }
    remove() {
      this._map?._pins.drop(this);
      this._map = null;
      return this;
    }
  }

  class GoogleMap {
    // opts: { center: [lon, lat], zoom, minZoom, maxZoom, maxBounds: [[w, s], [e, n]], theme }
    constructor(container, opts) {
      this.engine = "google";
      this._el = container;
      this._events = new Map();
      this._minZoom = opts.minZoom ?? 0;
      this._maxZoom = opts.maxZoom ?? 22;
      this._padding = padOf(0);
      this._insets = { top: 0, bottom: 0 };
      this._theme = opts.theme === "dark" ? "dark" : "light";
      this._anim = null;
      this._busy = true;
      this._dragging = false;
      this._loaded = false;
      this._lastEnd = "";
      this._route = [];
      this._legs = [];
      this._routeKey = "";
      this._routeWidth = "";
      this._flow = null;
      this._look = null;
      this._routeClock = 0;
      this._tilt = 0;
      // With a Map ID Google draws its vector map, styled in Cloud Console; its colour scheme is
      // fixed when the map is made, so a change of theme makes a new map (MapCanvas does that).
      const mapId = opts.mapId || null;
      this.fixedTheme = !!mapId;
      const look = mapId
        ? {
          mapId, colorScheme: this._theme === "dark" ? (g.ColorScheme?.DARK ?? "DARK") : (g.ColorScheme?.LIGHT ?? "LIGHT"),
          renderingType: g.RenderingType?.VECTOR ?? "VECTOR", headingInteractionEnabled: false, tiltInteractionEnabled: false,
        }
        : { styles: googleStyle(this._theme) };
      const start = toPoint(opts.center);
      const [[w, s], [e, n]] = opts.maxBounds;
      this._gm = new g.Map(container, {
        center: { lat: start.lat, lng: start.lon }, zoom: toGoogleZoom(opts.zoom),
        minZoom: toGoogleZoom(this._minZoom), maxZoom: toGoogleZoom(this._maxZoom),
        restriction: { latLngBounds: { west: w, south: s, east: e, north: n }, strictBounds: true },
        ...look, backgroundColor: googlePaletteFor(this._theme).land,
        disableDefaultUI: true, gestureHandling: "greedy", clickableIcons: false, keyboardShortcuts: false,
        isFractionalZoomEnabled: true, tilt: 0, heading: 0,
      });
      this._pins = new PinLayer();
      this._pins.setMap(this._gm);

      const gm = this._gm;
      this._listeners = [
        gm.addListener("bounds_changed", () => {
          this._busy = true;
          this._fire("move");
        }),
        gm.addListener("zoom_changed", () => {
          this._fire("zoom");
          this._styleRoute();
        }),
        gm.addListener("idle", () => this._idle()),
        gm.addListener("tilesloaded", () => this._liftControls()),
        gm.addListener("dragstart", () => {
          this._dragging = true;
          this.stop();
          this._fire("movestart", USER);
          this._fire("dragstart", USER);
        }),
        gm.addListener("drag", () => this._fire("drag", USER)),
        gm.addListener("dragend", () => {
          this._dragging = false;
          this._fire("dragend", USER);
        }),
        // Google hears a tap on a pin too, and its event may carry no target: the target is then
        // what the press landed on, so a tap on a pin can be told from a tap on the map.
        gm.addListener("click", (e) => {
          const at = e.latLng ? { lat: e.latLng.lat(), lon: e.latLng.lng() } : null;
          const dom = e.domEvent;
          const originalEvent = dom?.target ? dom : { type: "click", target: this._pressed, domEvent: dom };
          this._fire("click", { lngLat: at && lngLat(at), point: at && this.project([at.lon, at.lat]), originalEvent });
        }),
      ];
      // What each press lands on (for the tap above); and a pinch, a wheel or a double tap is
      // the person zooming (Google has no "zoomstart").
      this._pressed = null;
      this._gesture = (e) => {
        if (e.type === "pointerdown") return void (this._pressed = e.target);
        if (e.type === "touchstart" && e.touches.length < 2) return;
        this.stop();
        this._fire("zoomstart", { originalEvent: e });
      };
      for (const type of GESTURES) container.addEventListener(type, this._gesture, { passive: true, capture: true });
    }

    // ---- events ----
    on(type, fn) {
      if (!this._events.has(type)) this._events.set(type, new Set());
      this._events.get(type).add(fn);
      return this;
    }
    off(type, fn) {
      this._events.get(type)?.delete(fn);
      return this;
    }
    once(type, fn) {
      const one = (e) => {
        this.off(type, one);
        fn(e);
      };
      return this.on(type, one);
    }
    _fire(type, data = {}) {
      const set = this._events.get(type);
      if (!set) return;
      const e = { type, target: this, ...data };
      for (const fn of [...set]) fn(e);
    }
    _idle() {
      this._busy = false;
      this._liftControls();
      if (!this._loaded) {
        this._loaded = true;
        this._lastEnd = this._camKey();
        this._fire("load");
        return;
      }
      if (!this._anim) this._moveEnd();
    }
    // One moveend per resting place: the end of our own move and Google's idle after it agree.
    _moveEnd() {
      const key = this._camKey();
      if (key === this._lastEnd) return;
      this._lastEnd = key;
      this._fire("moveend");
    }
    _camKey() {
      const c = this._gm.getCenter();
      return c ? `${c.lat().toFixed(7)},${c.lng().toFixed(7)},${this._gm.getZoom()},${this._el.clientWidth}x${this._el.clientHeight}` : "";
    }

    // ---- the camera ----
    _size() {
      return { w: this._el.clientWidth || 1, h: this._el.clientHeight || 1 };
    }
    _centre() {
      const c = this._gm.getCenter();
      return { lat: c.lat(), lon: c.lng() };
    }
    _from() {
      return { centre: this._centre(), zoom: this.getZoom() };
    }
    _clampZoom(z) {
      return Math.max(this._minZoom, Math.min(this._maxZoom, z));
    }
    _set({ centre, zoom }, tilt) {
      const cam = { center: { lat: centre.lat, lng: centre.lon }, zoom: toGoogleZoom(this._clampZoom(zoom)) };
      if (Number.isFinite(tilt)) {
        cam.tilt = tilt;
        this._tilt = tilt;
      }
      this._gm.moveCamera(cam);
    }
    // The tilt a move ends on (o.pitch, in degrees, kept between 0 and 45), or null to keep it.
    _pitchFor(o) {
      if (!Number.isFinite(o.pitch) || !this.canTilt()) return null;
      return Math.max(0, Math.min(45, o.pitch));
    }
    // Where a move ends: { centre, zoom }. Padding given to a move stays on the map, as MapLibre
    // keeps it; an offset is for this move alone.
    _target(o) {
      if (o.padding !== undefined) this._padding = padOf(o.padding);
      const zoom = this._clampZoom(Number.isFinite(o.zoom) ? o.zoom : this.getZoom());
      const point = o.center ? toPoint(o.center) : this._paddedCentre();
      return { centre: centreFor(point, zoom, anchorOf(this._padding, o.offset)), zoom };
    }
    _paddedCentre() {
      const [x, y] = anchorOf(this._padding);
      const size = this._size();
      return unproject({ x: size.w / 2 + x, y: size.h / 2 + y }, this._centre(), this.getZoom(), size);
    }
    _run(path, duration, o = {}) {
      this.stop();
      this._fire("movestart");
      const pitch = this._pitchFor(o);
      const from = this._tilt;
      const tiltAt = (k) => (pitch === null ? undefined : from + (pitch - from) * k);
      if (!(duration > 0) || (reducedMotion() && !o.essential)) {
        this._set(path.at(1), tiltAt(1));
        this._moveEnd();
        return this;
      }
      const easing = typeof o.easing === "function" ? o.easing : ease;
      const run = { raf: 0 };
      const t0 = performance.now();
      const tick = (now) => {
        if (this._anim !== run) return;
        const t = Math.min(1, (now - t0) / duration);
        const k = t >= 1 ? 1 : easing(t);
        this._set(path.at(k), tiltAt(k));
        if (t < 1) run.raf = requestAnimationFrame(tick);
        else {
          this._anim = null;
          this._moveEnd();
        }
      };
      this._anim = run;
      run.raf = requestAnimationFrame(tick);
      return this;
    }
    stop() {
      if (this._anim) cancelAnimationFrame(this._anim.raf);
      this._anim = null;
      return this;
    }
    jumpTo(o = {}) {
      this.stop();
      const to = this._target(o);
      this._fire("movestart");
      this._set(to);
      this._moveEnd();
      return this;
    }
    easeTo(o = {}) {
      const from = this._from();
      return this._run(easePath(from, this._target(o)), o.duration ?? 500, o);
    }
    flyTo(o = {}) {
      const from = this._from();
      const path = flyPath(from, this._target(o), this._size(), { speed: o.speed ?? 1.2, curve: o.curve ?? 1.42 });
      let duration = o.duration ?? path.duration;
      if (Number.isFinite(o.maxDuration) && duration > o.maxDuration) duration = 0;
      return this._run(path, duration, o);
    }
    // As MapLibre: the bounds inside the map's padding plus this padding, flown to (eased when linear).
    fitBounds(bounds, o = {}) {
      const extra = padOf(o.padding ?? 0), p = this._padding;
      const padding = { top: p.top + extra.top, bottom: p.bottom + extra.bottom, left: p.left + extra.left, right: p.right + extra.right };
      const maxZoom = Math.min(Number.isFinite(o.maxZoom) ? o.maxZoom : this._maxZoom, this._maxZoom);
      const cam = fitCamera(toBounds(bounds), this._size(), { padding, offset: o.offset, maxZoom, minZoom: this._minZoom });
      const from = this._from();
      if (o.linear) return this._run(easePath(from, cam), o.duration ?? 500, o);
      const path = flyPath(from, cam, this._size(), { speed: o.speed ?? 1.2, curve: o.curve ?? 1.42 });
      return this._run(path, o.duration ?? path.duration, o);
    }
    panTo(center, o = {}) {
      return this.easeTo({ ...o, center });
    }
    zoomTo(zoom, o = {}) {
      return this.easeTo({ ...o, zoom });
    }
    zoomIn(o = {}) {
      return this.zoomTo(this.getZoom() + 1, o);
    }
    zoomOut(o = {}) {
      return this.zoomTo(this.getZoom() - 1, o);
    }
    getZoom() {
      return fromGoogleZoom(this._gm.getZoom());
    }
    getMinZoom() {
      return this._minZoom;
    }
    getMaxZoom() {
      return this._maxZoom;
    }
    // The middle of the padded part of the map, as MapLibre's getCenter.
    getCenter() {
      return lngLat(this._paddedCentre());
    }
    getBounds() {
      const [w, s, e, n] = visibleBounds(this._centre(), this.getZoom(), this._size());
      return { getWest: () => w, getSouth: () => s, getEast: () => e, getNorth: () => n, toArray: () => [[w, s], [e, n]] };
    }
    project(c) {
      return project(toPoint(c), this._centre(), this.getZoom(), this._size());
    }
    unproject(pt) {
      const [x, y] = Array.isArray(pt) ? pt : [pt.x, pt.y];
      return lngLat(unproject({ x, y }, this._centre(), this.getZoom(), this._size()));
    }
    getPadding() {
      return { ...this._padding };
    }
    setPadding(p) {
      this._padding = padOf(p);
      return this;
    }
    getBearing() {
      return 0;
    }
    getPitch() {
      return this._tilt;
    }
    canTilt() {
      return this.fixedTheme && this._gm.getRenderingType?.() === "VECTOR";
    }
    resetNorth() {
      return this;
    }
    resetNorthPitch() {
      return this;
    }
    isMoving() {
      return !!this._anim || this._busy;
    }
    loaded() {
      return this._loaded;
    }
    resize() {
      return this; // Google follows its box's size by itself
    }
    getContainer() {
      return this._el;
    }
    getCanvas() {
      return this._el;
    }

    // ---- the trip route ----
    getSource(id) {
      return id === ROUTE ? { setData: (data) => this.setRoute(data) } : undefined;
    }
    // GeoJSON lines (trip.js routeLines), one per leg, each drawn as camera.js routeLook has it:
    // a soft shadow, an edge of the map's colour and the coral line, dashed when ridden. A new
    // route draws itself in from the first stop, then flows; the same route again changes nothing.
    setRoute(data) {
      const legs = [];
      for (const f of data?.features || []) {
        const path = (f.geometry?.coordinates || []).map(([lon, lat]) => ({ lat, lng: lon }));
        if (path.length >= 2) legs.push({ path, walk: f.properties?.walk === true });
      }
      const key = JSON.stringify(legs);
      if (legs.length && key === this._routeKey) return this;
      this._routeKey = key;
      for (const line of this._route) line.setMap(null);
      if (this._flow) globalThis.cancelAnimationFrame?.(this._flow.raf);
      this._flow = null;
      this._route = [];
      this._legs = [];
      this._routeWidth = "";
      this._routeClock = 0;
      this._drawn = !moves();
      for (const leg of legs) {
        const lines = ["shadow", "casing", "line"].map((role) => {
          const line = new g.Polyline({
            map: this._gm, path: this._drawn ? leg.path : partOf(leg.path, 0), clickable: false, visible: this._drawn,
          });
          line.ttLeg = leg.walk ? "walk" : "ride";
          line.ttRole = role;
          line.ttShown = this._drawn;
          this._route.push(line);
          return line;
        });
        this._legs.push({ path: leg.path, length: pathLength(leg.path), lines });
      }
      this._styleRoute(true);
      this._flowRoute();
      return this;
    }
    _styleRoute(force = false) {
      if (!this._route.length) return;
      const look = routeLook(this.getZoom(), this._theme);
      const key = `${this._theme}|${look.ride.line.strokeWeight}|${look.ride.casing.strokeWeight}`;
      if (!force && key === this._routeWidth) return;
      this._routeWidth = key;
      this._look = look;
      const moving = routeFlow(look, this._routeClock);
      for (const line of this._route) {
        const role = look[line.ttLeg][line.ttRole];
        line.setOptions(line.ttRole === "line" ? { ...role, ...moving[line.ttLeg] } : role);
      }
    }
    // The route's own clock, which runs only while the map rests and the page is seen. A new
    // route draws itself in over DRAW ms once the map settles (a beat first, in case it is about
    // to fly to the route; REST_WAIT ms at the latest), then flows the way you'll go (routeFlow), its icons repainted about 30
    // times a second. Panning (a finger on the map), zooming or a flight pauses it, leaving those frames to the map, and
    // it carries on from where it stopped. Never for reduced motion, nor without frames to draw on.
    _flowRoute() {
      if (!this._route.length || !moves()) {
        if (this._flow) globalThis.cancelAnimationFrame?.(this._flow.raf);
        this._flow = null;
        return;
      }
      if (this._flow) return;
      const born = performance.now();
      const flow = { raf: 0, last: born, painted: -Infinity };
      const tick = (now) => {
        if (this._flow !== flow) return;
        const dt = Math.max(0, now - flow.last);
        flow.last = now;
        const late = !this._drawn && now - born >= REST_WAIT;
        const resting = !this._busy && !this._dragging && (this._drawn || now - born >= SETTLE);
        if (!globalThis.document?.hidden && (resting || late)) {
          this._routeClock += dt;
          if (!this._drawn) this._drawRoute(this._routeClock);
          if (now - flow.painted >= 33 && this._look) {
            flow.painted = now;
            const moving = routeFlow(this._look, this._routeClock);
            for (const line of this._route) if (line.ttRole === "line") line.setOptions(moving[line.ttLeg]);
          }
        }
        flow.raf = requestAnimationFrame(tick);
      };
      this._flow = flow;
      flow.raf = requestAnimationFrame(tick);
    }
    _drawRoute(ms) {
      const drawn = drawnOf(this._legs.map((leg) => leg.length), routeDraw(ms));
      this._legs.forEach((leg, i) => {
        const part = partOf(leg.path, drawn[i]);
        for (const line of leg.lines) {
          line.setPath(part);
          if (line.ttShown !== drawn[i] > 0) line.setOptions({ visible: (line.ttShown = drawn[i] > 0) });
        }
      });
      this._drawn = ms >= DRAW;
    }
    flowing() {
      return !!this._flow;
    }

    // ---- theme and the screen's chrome ----
    setTheme(theme) {
      const next = theme === "dark" ? "dark" : "light";
      if (next === this._theme) return this;
      this._theme = next;
      if (!this.fixedTheme) this._gm.setOptions({ styles: googleStyle(next) });
      this._styleRoute(true);
      return this;
    }
    setInsets({ top, bottom } = {}) {
      if (Number.isFinite(top)) this._insets.top = top;
      if (Number.isFinite(bottom)) this._insets.bottom = bottom;
      this._liftControls();
      return this;
    }
    // Google's logo (bottom left) and its credits and links (bottom right): their own boxes,
    // moved up as they are. Found afresh each time, and again whenever Google adds or redraws
    // them (only its control layers are watched, never the map's tiles).
    _liftControls() {
      const y = liftFor(this._insets, this._el.clientHeight);
      const transform = y > 0 ? `translateY(${-y}px)` : "";
      for (const el of this._bottomControls()) if (el.style.transform !== transform) el.style.transform = transform;
    }
    _watchControls(root) {
      if (this._controlsWatch || typeof MutationObserver === "undefined") return;
      const watch = (this._controlsWatch = new MutationObserver(() => {
        for (const wrap of root.children) if (wrap !== root.firstElementChild && !wrap.ttWatched) look(wrap);
        this._liftControls();
      }));
      const look = (wrap) => {
        wrap.ttWatched = true;
        watch.observe(wrap, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
      };
      watch.observe(root, { childList: true });
      for (const wrap of root.children) if (wrap !== root.firstElementChild) look(wrap);
    }
    _bottomControls() {
      const root = this._el.querySelector(".gm-style");
      if (!root) return [];
      this._watchControls(root);
      const out = [];
      const pinned = (el) => el.style?.position === "absolute" && el.style.bottom !== "" && el.style.top === "";
      for (const wrap of root.children) {
        if (wrap === root.firstElementChild) continue; // the map itself
        if (pinned(wrap)) out.push(wrap);
        else for (const el of wrap.children) if (pinned(el)) out.push(el);
      }
      return out;
    }

    remove() {
      this.stop();
      this._controlsWatch?.disconnect();
      for (const l of this._listeners) l.remove();
      for (const type of GESTURES) this._el.removeEventListener(type, this._gesture, { capture: true });
      this._pressed = null;
      this.setRoute(null);
      this._pins.setMap(null);
      g.event.clearInstanceListeners(this._gm);
      this._events.clear();
      this._el.replaceChildren();
    }
  }

  return {
    Marker,
    createGoogleMap: (container, opts) => new GoogleMap(container, opts),
  };
}
