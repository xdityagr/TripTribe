import React, { useMemo } from "react";
import { qrFor } from "./qr.js";

// A QR code drawn as SVG: round dots and rounded corner markers, ink on white, with a quiet zone.
export function QrCode({ value, size = 220, label, className = "" }) {
  const qr = useMemo(() => qrFor(value), [value]);
  const pad = 2;
  const box = qr.size + pad * 2;
  return (
    <svg className={"tt-account-qr " + className} width={size} height={size} viewBox={`${-pad} ${-pad} ${box} ${box}`}
      role="img" aria-label={label || "QR code"} shapeRendering="geometricPrecision">
      <rect x={-pad} y={-pad} width={box} height={box} rx={pad * 1.4} fill="#fff" />
      <path d={qr.markers} fillRule="evenodd" fill="currentColor" />
      <path d={qr.dots} fill="currentColor" />
    </svg>
  );
}
