import { test } from "node:test";
import assert from "node:assert/strict";
import { hexToRgb, rgba, shade, clamp255 } from "../src/core/color.js";

test("hexToRgb parses #rrggbb", () => {
  assert.deepEqual(hexToRgb("#ff8000"), [255, 128, 0]);
  assert.deepEqual(hexToRgb("#000000"), [0, 0, 0]);
});

test("rgba builds a css string", () => {
  assert.equal(rgba("#102030", 0.5), "rgba(16,32,48,0.5)");
});

test("shade darkens and lightens within 0..255", () => {
  assert.equal(shade("#808080", -1), "rgb(0,0,0)");
  assert.equal(shade("#808080", 1), "rgb(255,255,255)");
  assert.equal(shade("#808080", 0), "rgb(128,128,128)");
});

test("clamp255 limits to byte range", () => {
  assert.equal(clamp255(-5), 0);
  assert.equal(clamp255(300), 255);
  assert.equal(clamp255(42), 42);
});
