// Strip geometry. All numbers are canvas pixels, which is also the size
// of the exported PNG.
import { rng } from "./random.js";

export const PAD = 36;   // outer margin
export const PW = 528;   // photo width
export const PH = 396;   // photo height (4:3)
export const GAP = 18;   // space between photos
export const FOOT = 170; // caption area at the bottom

export const LAYOUTS = {
  strip4: { name: "Strip of 4", shots: 4, cols: 1 },
  strip3: { name: "Strip of 3", shots: 3, cols: 1 },
  grid: { name: "2 x 2 grid", shots: 4, cols: 2 },
};

export function makeLayout(key) {
  const def = LAYOUTS[key];
  if (!def) throw new Error(`Unknown layout: ${key}`);
  const rows = Math.ceil(def.shots / def.cols);
  const W = PAD * 2 + PW * def.cols + GAP * (def.cols - 1);
  const H = PAD + PH * rows + GAP * (rows - 1) + FOOT;
  const rects = [];
  for (let i = 0; i < def.shots; i++) {
    const c = i % def.cols;
    const r = Math.floor(i / def.cols);
    rects.push({ x: PAD + c * (PW + GAP), y: PAD + r * (PH + GAP), w: PW, h: PH });
  }
  return { key, shots: def.shots, W, H, rects };
}

export function inPhoto(L, x, y, margin = 0) {
  return L.rects.some(
    (r) => x > r.x - margin && x < r.x + r.w + margin && y > r.y - margin && y < r.y + r.h + margin,
  );
}

export function inCaption(L, x, y) {
  return x > PAD && x < L.W - PAD && y > L.H - FOOT + 20 && y < L.H - 30;
}

// Calls fn(x, y, rand) for `count` random points in the margins only:
// never over a photo, the caption, or the outer 12px.
export function scatter(L, seed, count, fn) {
  const rand = rng(seed);
  let placed = 0;
  let tries = 0;
  while (placed < count && tries < count * 50) {
    tries++;
    const x = rand() * L.W;
    const y = rand() * L.H;
    if (x < 12 || y < 12 || x > L.W - 12 || y > L.H - 12) continue;
    if (inPhoto(L, x, y, 12) || inCaption(L, x, y)) continue;
    fn(x, y, rand);
    placed++;
  }
  return placed;
}
