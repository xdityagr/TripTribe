// The eased fade used by the photo melt: 16 stops along an ease-in-out curve,
// so the photo dissolves into white with no visible band.
export const EASE = [
  [0, 0], [0.081, 0.013], [0.155, 0.049], [0.225, 0.104], [0.29, 0.175], [0.353, 0.259],
  [0.412, 0.352], [0.471, 0.45], [0.529, 0.55], [0.588, 0.648], [0.647, 0.741], [0.71, 0.825],
  [0.775, 0.896], [0.845, 0.951], [0.919, 0.987], [1, 1],
];

export function rampGradient(rgb, startPx, endPx) {
  const stops = EASE.map(([x, y]) => {
    const px = Math.round((startPx + x * (endPx - startPx)) * 10) / 10;
    return `rgba(${rgb},${y}) ${px}px`;
  });
  return `linear-gradient(180deg, ${stops.join(", ")})`;
}
