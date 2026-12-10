import React from "react";
import { initials } from "./format.js";
import { useApp } from "./context.js";
import { IconButton } from "../kit/Button";

// Six soft tones (--tt-tone-0…5 in tokens.css), picked by name so a face keeps its colour.
const TONES = 6;
const toneOf = (name = "") => `var(--tt-tone-${[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES})`;

// Serif-initial monogram (the avatar until a photo exists).
export function Monogram({ name, size = 40, you = false, className = "" }) {
  return (
    <span className={"tt-mono " + className} style={{ width: size, height: size, fontSize: size * 0.46, background: toneOf(name) }}
      title={name} aria-label={you ? `${name} (you)` : name} role="img">
      {initials(name)}
    </span>
  );
}
// A person's photo, or their monogram until they add one. Use for every account face.
export function Avatar({ name, src, size = 40, you = false, className = "" }) {
  if (!src) return <Monogram name={name} size={size} you={you} className={className} />;
  return (
    <img className={"tt-mono tt-avatar " + className} src={src} width={size} height={size} alt={you ? `${name} (you)` : name}
      loading="lazy" decoding="async" style={{ width: size, height: size, objectFit: "cover" }} />
  );
}
// Overlapping faces, "+3" after max.
export function Faces({ names = [], max = 4, size = 30, className = "" }) {
  const shown = names.slice(0, max), rest = names.length - shown.length;
  return (
    <span className={"tt-faces " + className} aria-label={names.join(", ")}>
      {shown.map((n) => <Monogram key={n} name={n} size={size} />)}
      {rest > 0 && <span className="tt-mono tt-mono-more" style={{ width: size, height: size, fontSize: size * 0.36 }}>+{rest}</span>}
    </span>
  );
}
// Back button. onPhoto = glass button for use over a photo.
export function BackButton({ fallback = "home", onPhoto = false, label = "Back" }) {
  const { back } = useApp();
  return <IconButton icon="chevl" label={label} variant={onPhoto ? "glass-photo" : "soft"} onClick={() => back(fallback)} />;
}
