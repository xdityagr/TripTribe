import React, { Component, useCallback, useRef } from "react";
import { Pressable } from "./Pressable";
import { TTIcon } from "./icons";
import { activeTab } from "./routes.js";
import { NAV_SLIDE, lensFrames, slideFrom, springEasing } from "./slide.js";

const TABS = [
  { route: "home", tab: "home", icon: "home", label: "Home" },
  { route: "trips", tab: "trips", icon: "trips", label: "Trips" },
  { route: "map", tab: "map", icon: "map", label: "Map" },
  { route: "community", tab: "tribe", icon: "tribe", label: "Tribe" },
];

const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const tabCurve = () =>
  CSS.supports?.("animation-timing-function", "linear(0, 1)")
    ? springEasing(NAV_SLIDE.tabs)
    : { duration: 420, easing: "cubic-bezier(0.25, 1, 0.5, 1)" }; // browsers without CSS linear()

// Measures the navbar just before React changes it and slides it once it has: the order Motion's
// layout animations use.
class BeforeChange extends Component {
  getSnapshotBeforeUpdate(prev) {
    return prev.active !== this.props.active ? this.props.measure() : null;
  }
  componentDidUpdate(prev, state, before) {
    if (before) this.props.slide(before);
  }
  render() {
    return null;
  }
}

// Liquid-glass navbar. The current tab is a brighter lens of glass with its label; the lens slides
// between tabs and the tabs make room, on springs. The slide is CSS animations of translate and
// scale, so it runs on the compositor and keeps moving while the next screen is built; the springs
// are the ones the navbar had under Motion, measured. + starts the plan flow.
export function GlassNav({ route, go, onPlan }) {
  const active = activeTab(route);
  const bar = useRef(null);
  const running = useRef([]);

  const tabs = () => [...(bar.current?.querySelectorAll(".tt-nav-tab[data-tab]") || [])];
  const lensOf = () => bar.current?.querySelector(".tt-nav-lens");
  // Boxes relative to the bar: as seen now (mid-slide and mid-press included), or as laid out.
  const seen = (el, origin) => {
    const r = el.getBoundingClientRect();
    return { left: r.left - origin, width: r.width };
  };
  const laidOut = (el, origin) => {
    const pressed = el.style.transform;
    el.style.transform = "none"; // the press scale is not part of the layout
    const box = seen(el, origin);
    el.style.transform = pressed;
    return box;
  };
  const originOf = () => bar.current.getBoundingClientRect().left + bar.current.clientLeft;

  const measure = useCallback(() => {
    if (!bar.current) return null;
    const origin = originOf();
    const lens = lensOf();
    return { tabs: tabs().map((t) => seen(t, origin)), lens: lens ? seen(lens, origin) : null };
  }, []);

  const slide = useCallback((before) => {
    running.current.forEach((a) => a.cancel());
    running.current = [];
    if (reduced()) return;
    const origin = originOf();
    const curve = tabCurve();
    const after = tabs().map((t) => laidOut(t, origin));
    tabs().forEach((el, i) => {
      const from = slideFrom(before.tabs[i], after[i]);
      if (from) running.current.push(el.animate([from, { translate: "0px 0px", scale: "1 1" }], curve));
    });
    const lens = lensOf();
    const i = tabs().findIndex((t) => t.contains(lens));
    if (lens && before.lens && i >= 0) {
      const { duration, keyframes } = lensFrames(before.lens, { from: before.tabs[i], to: after[i] });
      running.current.push(lens.animate(keyframes, { duration }));
    }
  }, []);

  return (
    <nav ref={bar} className="tt tt-nav" aria-label="Main">
      {TABS.map(({ route: r, tab, icon, label }) => {
        const on = active === tab;
        return (
          <Pressable
            key={r}
            data-tab={tab}
            className={"tt-nav-tab" + (on ? " is-on" : "")}
            aria-label={label}
            aria-current={on ? "page" : undefined}
            onClick={() => go(r)}
          >
            {on && <span className="tt-nav-lens" />}
            <TTIcon name={icon} size={24} />
            {on && <span className="tt-nav-label">{label}</span>}
          </Pressable>
        );
      })}
      <Pressable className="tt-nav-tab tt-nav-add" aria-label="Plan a new trip" onClick={onPlan}>
        <TTIcon name="plus" size={26} />
      </Pressable>
      <BeforeChange active={active} measure={measure} slide={slide} />
    </nav>
  );
}
