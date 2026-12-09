import React from "react";
import { SYMBOLS } from "./icon-data.js";

const SPRITE = Object.values(SYMBOLS).join("");

// Mount once near the root; every TTIcon points into it.
export function IconSprite() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: "absolute", overflow: "hidden" }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: SPRITE }}
    />
  );
}

export function TTIcon({ name, size = 20, label, className }) {
  const a11y = label
    ? { role: "img", "aria-label": label }
    : { "aria-hidden": "true", focusable: "false" };
  return (
    <svg width={size} height={size} className={className} {...a11y}>
      <use href={"#tt-" + name} />
    </svg>
  );
}
