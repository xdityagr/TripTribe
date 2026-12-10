import React from "react";
import { rampGradient } from "./melt.js";

const BASE_H = 572; // the spec recipe is drawn for a 572px-tall header

// Photo header that blurs and eases into the white page: a sharp photo, a blurred
// copy masked in by an eased ramp, a dark scrim for legible top text, and an eased wash of the page colour.
export function PhotoMelt({ src, position = "58% 30%", height = BASE_H, className = "", children }) {
  const k = height / BASE_H;
  const soft = rampGradient("0,0,0", 169 * k, 429 * k);
  // The wash eases into the page colour, so the photo melts into white, or into the dark page.
  const wash = rampGradient("var(--tt-surface-rgb)", 208 * k, 514 * k);
  const photo = { backgroundImage: `url(${src})`, backgroundPosition: position };
  return (
    <div className={`tt-melt ${className}`.trim()} style={{ "--tt-melt-h": height + "px" }}>
      <div className="tt-melt-bg" aria-hidden="true">
        <i className="tt-melt-photo" style={photo} />
        <i className="tt-melt-photo tt-melt-soft" style={{ ...photo, WebkitMaskImage: soft, maskImage: soft }} />
        <b className="tt-melt-scrim" />
        <b className="tt-melt-wash" style={{ background: wash }} />
      </div>
      <div className="tt-melt-content">{children}</div>
    </div>
  );
}
