import React from "react";
import { m } from "motion/react";
import { Pressable } from "./Pressable";
import { TTIcon } from "./icons";
import { activeTab } from "./routes.js";
import { springs } from "./motion.js";

const TABS = [
  { route: "home", tab: "home", icon: "home", label: "Home" },
  { route: "trips", tab: "trips", icon: "trips", label: "Trips" },
  { route: "map", tab: "map", icon: "map", label: "Map" },
  { route: "community", tab: "tribe", icon: "tribe", label: "Tribe" },
];

// Liquid-glass navbar. The current tab is a brighter lens of glass with its label;
// the lens slides between tabs. + starts the plan flow.
export function GlassNav({ route, go, onPlan }) {
  const active = activeTab(route);
  return (
    // layoutScroll makes Motion measure the fixed bar in its own space, so page scroll
    // between two tabs (Screen resets it on a switch) never moves the lens.
    <m.nav layoutRoot layoutScroll className="tt tt-nav" aria-label="Main">
      {TABS.map(({ route: r, tab, icon, label }) => {
        const on = active === tab;
        return (
          <Pressable
            key={r}
            layout
            className={"tt-nav-tab" + (on ? " is-on" : "")}
            aria-label={label}
            aria-current={on ? "page" : undefined}
            onClick={() => go(r)}
          >
            {on && <m.span layoutId="tt-nav-lens" className="tt-nav-lens" transition={springs.lens} />}
            <TTIcon name={icon} size={24} />
            {on && <span className="tt-nav-label">{label}</span>}
          </Pressable>
        );
      })}
      <Pressable className="tt-nav-tab tt-nav-add" aria-label="Plan a new trip" onClick={onPlan}>
        <TTIcon name="plus" size={26} />
      </Pressable>
    </m.nav>
  );
}
