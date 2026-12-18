import { test } from "node:test";
import assert from "node:assert/strict";
import { rng } from "../src/core/random.js";
import { makeLayout, LAYOUTS, inPhoto, inCaption, scatter, PAD, FOOT } from "../src/core/layout.js";

test("rng is deterministic and stays in [0, 1)", () => {
  const a = rng(42), b = rng(42);
  for (let i = 0; i < 1000; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  assert.notEqual(rng(1)(), rng(2)());
});

test("known layout sizes", () => {
  assert.deepEqual([makeLayout("strip4").W, makeLayout("strip4").H], [600, 1844]);
  assert.deepEqual([makeLayout("strip3").W, makeLayout("strip3").H], [600, 1430]);
  assert.deepEqual([makeLayout("grid").W, makeLayout("grid").H], [1146, 1016]);
});

test("unknown layout throws", () => {
  assert.throws(() => makeLayout("nope"), /Unknown layout/);
});

for (const key of Object.keys(LAYOUTS)) {
  test(`${key}: photos fit inside the canvas, above the caption, without overlap`, () => {
    const L = makeLayout(key);
    assert.equal(L.rects.length, L.shots);
    for (const r of L.rects) {
      assert.ok(r.x >= PAD && r.y >= PAD);
      assert.ok(r.x + r.w <= L.W - PAD);
      assert.ok(r.y + r.h <= L.H - FOOT);
    }
    for (let i = 0; i < L.rects.length; i++) {
      for (let j = i + 1; j < L.rects.length; j++) {
        const a = L.rects[i], b = L.rects[j];
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `rects ${i} and ${j} overlap`);
      }
    }
  });

  test(`${key}: scatter keeps decorations off photos, caption and edges`, () => {
    const L = makeLayout(key);
    const pts = [];
    const placed = scatter(L, 7, 60, (x, y) => pts.push([x, y]));
    assert.equal(placed, pts.length);
    assert.ok(placed > 0);
    for (const [x, y] of pts) {
      assert.ok(!inPhoto(L, x, y, 12));
      assert.ok(!inCaption(L, x, y));
      assert.ok(x >= 12 && y >= 12 && x <= L.W - 12 && y <= L.H - 12);
    }
  });
}

test("scatter is repeatable for the same seed", () => {
  const L = makeLayout("strip4");
  const a = [], b = [];
  scatter(L, 3, 20, (x, y) => a.push(x, y));
  scatter(L, 3, 20, (x, y) => b.push(x, y));
  assert.deepEqual(a, b);
});

test("inPhoto and inCaption", () => {
  const L = makeLayout("strip4");
  const r = L.rects[0];
  assert.ok(inPhoto(L, r.x + 10, r.y + 10));
  assert.ok(!inPhoto(L, 5, 5));
  assert.ok(inPhoto(L, r.x - 5, r.y + 10, 8));
  assert.ok(inCaption(L, L.W / 2, L.H - FOOT / 2));
  assert.ok(!inCaption(L, L.W / 2, 10));
});
