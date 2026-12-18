// Photo filters. Each `px` maps one pixel's (r, g, b) to new values.
// applyFilter works on raw ImageData bytes, so it runs (and is tested)
// without a browser.
import { clamp255 } from "../core/color.js";

export const FILTERS = {
  none:  { name: "None" },
  warm:  { name: "Cozy", px: (r, g, b) => [r * 1.06 + 12, g * 1.01 + 4, b * 0.86] },
  film:  { name: "Film", grain: 16, vignette: 0.38,
           px: (r, g, b) => [26 + r * 0.86, 18 + g * 0.84, 22 + b * 0.78] },
  frost: { name: "Frosty", px: (r, g, b) => [r * 0.9 + 8, g * 0.98 + 14, b * 1.05 + 26] },
  cocoa: { name: "Cocoa", vignette: 0.25,
           px: (r, g, b) => [
             r * 0.393 + g * 0.769 + b * 0.189,
             r * 0.349 + g * 0.686 + b * 0.168,
             r * 0.272 + g * 0.534 + b * 0.131,
           ] },
  bw:    { name: "B&W", px: (r, g, b) => { const l = (0.3 * r + 0.59 * g + 0.11 * b - 128) * 1.15 + 128; return [l, l, l]; } },
  glow:  { name: "Glow", px: (r, g, b) => [r * 0.92 + 30, g * 0.92 + 24, b * 0.92 + 26] },
};

// Changes `data` (RGBA bytes) in place and returns it. Alpha is untouched.
// `rand` feeds film grain; pass a seeded one for repeatable output.
export function applyFilter(data, key, rand = Math.random) {
  const f = FILTERS[key];
  if (!f) throw new Error(`Unknown filter: ${key}`);
  if (!f.px) return data;
  const grain = f.grain || 0;
  for (let p = 0; p < data.length; p += 4) {
    let [r, g, b] = f.px(data[p], data[p + 1], data[p + 2]);
    if (grain) {
      const n = (rand() - 0.5) * grain;
      r += n; g += n; b += n;
    }
    data[p] = clamp255(r);
    data[p + 1] = clamp255(g);
    data[p + 2] = clamp255(b);
  }
  return data;
}
