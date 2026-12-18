// Small color helpers for "#rrggbb" strings.

export const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// f < 0 darkens toward black, f > 0 lightens toward white.
export function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex).map((v) =>
    Math.round(clamp255(f < 0 ? v * (1 + f) : v + (255 - v) * f)),
  );
  return `rgb(${r},${g},${b})`;
}
