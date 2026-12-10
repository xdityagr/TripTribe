// A QR code as two SVG paths: round dots for the data, and the three corner markers as square
// rings around a rounded centre. Scanners find codes by those rings, so their outer corners stay
// square (rounding them made OpenCV's detector miss the code); the dots are free to be round.
import { encode } from "uqr";

const n = (v) => Math.round(v * 1000) / 1000;

// A rounded rectangle as path data (clockwise).
export function roundRect(x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  if (k <= 0) return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
  return (
    `M${n(x + k)} ${n(y)}h${n(w - 2 * k)}a${n(k)} ${n(k)} 0 0 1 ${n(k)} ${n(k)}v${n(h - 2 * k)}` +
    `a${n(k)} ${n(k)} 0 0 1 ${n(-k)} ${n(k)}h${n(-(w - 2 * k))}a${n(k)} ${n(k)} 0 0 1 ${n(-k)} ${n(-k)}` +
    `v${n(-(h - 2 * k))}a${n(k)} ${n(k)} 0 0 1 ${n(k)} ${n(-k)}z`
  );
}

// The three finder markers' top-left corners for a code `size` modules wide.
export const finderCorners = (size) => [[0, 0], [size - 7, 0], [0, size - 7]];
const inFinder = (x, y, size) => finderCorners(size).some(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);

// From a module matrix (true = dark): { size, dots, markers } with path data in module units.
export function qrPaths(matrix, { dot = 0.86 } = {}) {
  const size = matrix.length;
  const r = dot / 2;
  let dots = "";
  let count = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      if (!matrix[y][x] || inFinder(x, y, size)) continue;
      dots += `M${n(x + 0.5 - r)} ${n(y + 0.5)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;
      count++;
    }
  const markers = finderCorners(size)
    .map(([x, y]) => roundRect(x, y, 7, 7, 0) + roundRect(x + 1, y + 1, 5, 5, 0) + roundRect(x + 2, y + 2, 3, 3, 1))
    .join("");
  return { size, dots, markers, count };
}

// Text (a profile link) -> the paths. Medium error correction survives a scuffed screen.
export function qrFor(text) {
  const { data } = encode(String(text || ""), { ecc: "M", border: 0 });
  return qrPaths(data);
}
