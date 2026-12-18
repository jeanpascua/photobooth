import { test } from "node:test";
import assert from "node:assert/strict";
import { StickerBoard, spawnPoint, MIN_SIZE, MAX_SIZE, DEFAULT_SIZE } from "../src/stickers.js";
import { makeLayout, PAD, FOOT } from "../src/core/layout.js";

test("add selects the new sticker", () => {
  const b = new StickerBoard();
  assert.equal(b.add("🎄", 100, 100), 0);
  assert.equal(b.add("⭐", 200, 200), 1);
  assert.equal(b.selected, 1);
  assert.equal(b.current.emoji, "⭐");
  assert.equal(b.current.size, DEFAULT_SIZE);
});

test("hit finds the topmost sticker, or -1", () => {
  const b = new StickerBoard();
  b.add("a", 100, 100);
  b.add("b", 110, 110);
  assert.equal(b.hit(105, 105), 1);
  assert.equal(b.hit(1000, 1000), -1);
});

test("select rejects out of range", () => {
  const b = new StickerBoard();
  b.add("a", 0, 0);
  b.select(5);
  assert.equal(b.selected, -1);
  assert.equal(b.current, null);
});

test("scale is clamped", () => {
  const b = new StickerBoard();
  b.add("a", 0, 0);
  for (let i = 0; i < 50; i++) b.scale(2);
  assert.equal(b.current.size, MAX_SIZE);
  for (let i = 0; i < 50; i++) b.scale(0.5);
  assert.equal(b.current.size, MIN_SIZE);
});

test("moveTo keeps the sticker on the canvas", () => {
  const L = makeLayout("strip4");
  const b = new StickerBoard();
  b.add("a", 10, 10);
  b.moveTo(-50, 99999, L);
  assert.deepEqual([b.current.x, b.current.y], [0, L.H]);
});

test("toFront moves the selection to the end", () => {
  const b = new StickerBoard();
  b.add("a", 0, 0);
  b.add("b", 0, 0);
  b.select(0);
  b.toFront();
  assert.deepEqual(b.items.map((s) => s.emoji), ["b", "a"]);
  assert.equal(b.selected, 1);
});

test("remove and clear", () => {
  const b = new StickerBoard();
  b.add("a", 0, 0);
  b.add("b", 0, 0);
  b.remove();
  assert.deepEqual(b.items.map((s) => s.emoji), ["a"]);
  assert.equal(b.selected, -1);
  b.remove(); // nothing selected: no-op
  assert.equal(b.items.length, 1);
  b.clear();
  assert.equal(b.items.length, 0);
});

test("actions with nothing selected do nothing", () => {
  const b = new StickerBoard();
  b.scale(2); b.rotate(1); b.toFront(); b.moveTo(1, 1, makeLayout("grid"));
  assert.equal(b.items.length, 0);
});

test("spawnPoint lands over the photo area", () => {
  for (const key of ["strip4", "strip3", "grid"]) {
    const L = makeLayout(key);
    for (const v of [0, 0.5, 0.999]) {
      const p = spawnPoint(L, () => v);
      assert.ok(p.x >= PAD && p.x <= L.W - PAD);
      assert.ok(p.y >= PAD && p.y <= L.H - FOOT);
    }
  }
});
