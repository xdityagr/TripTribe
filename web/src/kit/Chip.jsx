import React from "react";
import { Pressable } from "./Pressable";
import { TTIcon } from "./icons";

export function Chip({ selected = false, onPhoto = false, icon, onToggle, children, className = "" }) {
  const cls = ["tt-chip", onPhoto && "tt-chip-photo", selected && "is-on", className].filter(Boolean).join(" ");
  return (
    <Pressable className={cls} aria-pressed={selected} onClick={onToggle}>
      {icon && <TTIcon name={icon} size={17} />}
      <span>{children}</span>
    </Pressable>
  );
}
