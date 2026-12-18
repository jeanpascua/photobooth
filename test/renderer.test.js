import { test } from "node:test";
import assert from "node:assert/strict";
import { StripRenderer, secondLine, edgeColor } from "../src/render/renderer.js";
import { makeLayout, LAYOUTS } from "../src/core/layout.js";
import { PRESETS, FONTS, themeFromPreset } from "../src/render/themes.js";
import { PATTERNS } from "../src/render/patterns.js";
import { FILTERS } from "../src/render/filters.js";
import { fakeCanvas, createFakeCanvas, callsNamed } from "./helpers/fake-canvas.js";

function makeDoc(overrides = {}) {
  const layout = makeLayout(overrides.layoutKey || "strip4");
  return {
    layout,
    theme: themeFromPreset("tree"),
    corner: 14,
    edge: "white",
    filter: "none",
    photos: layout.rects.map(() => fakeCanvas(64, 48)),
    caption: "Merry",
    font: "serif",
    line2: "December 24, 2026",
    stickers: [],
    ...overrides,
  };
}

test("every preset uses a known pattern", () => {
  for (const p of Object.values(PRESETS)) assert.ok(PATTERNS[p.pattern], p.pattern);
  assert.throws(() => themeFromPreset("nope"), /Unknown preset/);
});

test("renders every preset x layout x filter without throwing", () => {
  for (const preset of Object.keys(PRESETS)) {
    for (const layoutKey of Object.keys(LAYOUTS)) {
      for (const filter of Object.keys(FILTERS)) {
        const r = new StripRenderer(createFakeCanvas);
        const out = fakeCanvas();
        r.render(out.ctx, makeDoc({ layoutKey, filter, theme: themeFromPreset(preset) }));
        assert.ok(callsNamed(out, "drawImage").length === 1);
      }
    }
  }
});

test("renders with no photos yet (placeholders)", () => {
  const doc = makeDoc();
  doc.photos = doc.photos.map(() => null);
  const r = new StripRenderer(createFakeCanvas);
  r.render(fakeCanvas().ctx, doc);
  const placeholders = callsNamed(r.base, "fillRect").filter(([, x, y, w, h]) => w === 528 && h === 396);
  assert.equal(placeholders.length, 4);
});

test("caption and second line are drawn", () => {
  const out = fakeCanvas();
  new StripRenderer(createFakeCanvas).render(out.ctx, makeDoc());
  const texts = callsNamed(out, "fillText").map((c) => c[1]);
  assert.deepEqual(texts, ["Merry", "December 24, 2026"]);
});

test("every font key renders", () => {
  for (const font of Object.keys(FONTS)) {
    const out = fakeCanvas();
    new StripRenderer(createFakeCanvas).render(out.ctx, makeDoc({ font }));
    assert.equal(out.ctx.font, FONTS[font].sub);
  }
});

test("selection box shows in the editor but never in the export", () => {
  const doc = makeDoc({ stickers: [{ emoji: "🎄", x: 100, y: 100, size: 90, rot: 0 }] });
  const r = new StripRenderer(createFakeCanvas);
  const live = fakeCanvas();
  r.render(live.ctx, doc, { selected: 0 });
  assert.equal(callsNamed(live, "strokeRect").length, 1);
  const exp = fakeCanvas();
  r.render(exp.ctx, doc, { selected: 0, exporting: true });
  assert.equal(callsNamed(exp, "strokeRect").length, 0);
  assert.ok(callsNamed(exp, "fillText").some((c) => c[1] === "🎄"));
});

test("base layer is cached until frame or photos change", () => {
  const r = new StripRenderer(createFakeCanvas);
  const doc = makeDoc();
  r.render(fakeCanvas().ctx, doc);
  assert.equal(r.baseBuilds, 1);
  r.render(fakeCanvas().ctx, { ...doc, caption: "changed", stickers: [{ emoji: "⭐", x: 1, y: 1, size: 50, rot: 0 }] });
  assert.equal(r.baseBuilds, 1, "caption/sticker edits must not rebuild the base");
  r.render(fakeCanvas().ctx, { ...doc, theme: { ...doc.theme, bg: "#000000" } });
  assert.equal(r.baseBuilds, 2);
  const photos = [...doc.photos];
  photos[0] = fakeCanvas(64, 48);
  r.render(fakeCanvas().ctx, { ...doc, theme: { ...doc.theme, bg: "#000000" }, photos });
  assert.equal(r.baseBuilds, 3);
});

test("base canvas is reused for the same size and replaced for a new one", () => {
  let made = 0;
  const r = new StripRenderer((w, h) => { made++; return fakeCanvas(w, h); });
  const doc = makeDoc();
  r.render(fakeCanvas().ctx, { ...doc, filter: "none" });
  const base = r.base;
  const before = made;
  r.render(fakeCanvas().ctx, { ...doc, filter: "none", theme: { ...doc.theme, bg: "#000000" } });
  assert.equal(r.base, base);
  assert.equal(made, before);
  r.render(fakeCanvas().ctx, { ...doc, filter: "none", layout: makeLayout("grid"), photos: [null, null, null, null] });
  assert.notEqual(r.base, base);
  assert.equal(r.base.width, 1146);
});

test("only the active filter is cached per photo", () => {
  let made = 0;
  const r = new StripRenderer((w, h) => { made++; return fakeCanvas(w, h); });
  const photo = fakeCanvas(10, 10);
  assert.equal(r.filtered(photo, "none"), photo);
  const a = r.filtered(photo, "bw");
  assert.equal(r.filtered(photo, "bw"), a);
  assert.equal(r.filterRuns, 1);
  r.filtered(photo, "film");
  r.filtered(photo, "bw");
  assert.equal(r.filterRuns, 3, "switching back re-runs the filter");
  assert.equal(made, 1, "one canvas per photo, reused across filters");
});

test("secondLine modes", () => {
  const d = new Date(2026, 11, 24);
  assert.equal(secondLine("date", "", d, "en-US"), "December 24, 2026");
  assert.equal(secondLine("custom", "  hi  ", d), "hi");
  assert.equal(secondLine("none", "hi", d), "");
});

test("edgeColor", () => {
  const t = themeFromPreset("tinsel");
  assert.equal(edgeColor("white", t), "#ffffff");
  assert.equal(edgeColor("accent", t), t.accent);
  assert.equal(edgeColor("none", t), null);
});

test("every pattern in the registry renders on every layout", () => {
  for (const key of Object.keys(PATTERNS)) {
    for (const layoutKey of Object.keys(LAYOUTS)) {
      const r = new StripRenderer(createFakeCanvas);
      const doc = makeDoc({ layoutKey, theme: { ...themeFromPreset("plain"), pattern: key } });
      assert.doesNotThrow(() => r.render(fakeCanvas().ctx, doc), `${key} on ${layoutKey}`);
    }
  }
});
