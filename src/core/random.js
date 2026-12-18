// Seeded random number generator (LCG). Same seed, same sequence,
// so decorations land in the same spots on every redraw.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
