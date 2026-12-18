import { test } from "node:test";
import assert from "node:assert/strict";
import { FILTERS, applyFilter } from "../src/render/filters.js";
import { rng } from "../src/core/random.js";

function sample() {
  // A few pixels covering black, white, pure colors and mid grey.
  return new Uint8ClampedArray([
    0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 128,
    0, 255, 0, 64, 0, 0, 255, 0, 128, 128, 128, 200,
  ]);
}

test("none leaves pixels untouched", () => {
  const d = sample();
  applyFilter(d, "none");
  assert.deepEqual(d, sample());
});

test("unknown filter throws", () => {
  assert.throws(() => applyFilter(sample(), "sparkle"), /Unknown filter/);
});

test("bw makes r, g and b equal", () => {
  const d = applyFilter(sample(), "bw");
  for (let p = 0; p < d.length; p += 4) {
    assert.equal(d[p], d[p + 1]);
    assert.equal(d[p + 1], d[p + 2]);
  }
});

for (const key of Object.keys(FILTERS)) {
  test(`${key}: alpha untouched, output deterministic with a seeded rand`, () => {
    const a = applyFilter(sample(), key, rng(9));
    const b = applyFilter(sample(), key, rng(9));
    assert.deepEqual(a, b);
    const src = sample();
    for (let p = 3; p < a.length; p += 4) assert.equal(a[p], src[p]);
  });

  test(`${key}: px stays finite for edge inputs`, () => {
    const f = FILTERS[key];
    if (!f.px) return;
    for (const [r, g, b] of [[0, 0, 0], [255, 255, 255], [255, 0, 0]]) {
      for (const v of f.px(r, g, b)) assert.ok(Number.isFinite(v));
    }
  });
}

test("warm pushes red up and blue down", () => {
  const d = applyFilter(new Uint8ClampedArray([100, 100, 100, 255]), "warm");
  assert.ok(d[0] > 100 && d[2] < 100);
});
