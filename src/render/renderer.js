// Draws a full strip from a plain "document" object:
//   { layout, theme, corner, edge, filter, photos, caption, font, line2, stickers }
//
// The frame and photos are cached in an offscreen layer, so typing a caption
// or dragging a sticker only costs one drawImage plus text. That keeps it
// smooth on slow phones. The canvas factory is injected so tests can run in
// Node with a fake canvas.
import { PAD, FOOT } from "../core/layout.js";
import { rng } from "../core/random.js";
import { PATTERNS } from "./patterns.js";
import { FILTERS, applyFilter } from "./filters.js";
import { FONTS } from "./themes.js";

export const EDGE = 7;
export const EMOJI_FONT = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
export const STICKER_HIT = 0.62; // hit and selection box radius, as a share of sticker size

export function paintFrame(c, L, t) {
  c.fillStyle = t.bg;
  c.fillRect(0, 0, L.W, L.H);
  const pattern = PATTERNS[t.pattern] || PATTERNS.none;
  pattern.draw(c, L, t);
  if (pattern.panel) {
    c.fillStyle = t.bg;
    c.beginPath();
    c.roundRect(PAD, L.H - FOOT + 14, L.W - PAD * 2, FOOT - 44, 12);
    c.fill();
  }
}

export function edgeColor(edge, theme) {
  if (edge === "white") return "#ffffff";
  if (edge === "dark") return "#1c1a18";
  if (edge === "accent") return theme.accent;
  return null;
}

export function secondLine(mode, text = "", date = new Date(), locale = undefined) {
  if (mode === "date") return date.toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
  if (mode === "custom") return text.trim();
  return "";
}

// Stable numeric id per photo object, used in cache keys and as grain seed.
const ids = new WeakMap();
let nextId = 1;
function idOf(obj) {
  if (!obj) return 0;
  if (!ids.has(obj)) ids.set(obj, nextId++);
  return ids.get(obj);
}

export class StripRenderer {
  constructor(createCanvas) {
    this.createCanvas = createCanvas;
    this.filterCache = new WeakMap(); // photo -> { key, canvas }
    this.base = null;
    this.baseKey = "";
    // Counters for tests and debugging: how often the slow paths ran.
    this.baseBuilds = 0;
    this.filterRuns = 0;
  }

  filtered(photo, key) {
    const f = FILTERS[key];
    if (!f || !f.px) return photo;
    // Only the current filter is kept per photo. Full-size canvases add up
    // fast and iOS Safari blanks canvases once its memory budget is gone.
    const hit = this.filterCache.get(photo);
    if (hit && hit.key === key) return hit.canvas;
    const c = hit ? hit.canvas : this.createCanvas(photo.width, photo.height);
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(photo, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height);
    applyFilter(img.data, key, rng(idOf(photo)));
    g.putImageData(img, 0, 0);
    this.filterCache.set(photo, { key, canvas: c });
    this.filterRuns++;
    return c;
  }

  baseLayer(doc) {
    const { layout: L, theme: t } = doc;
    const key = [L.key, t.pattern, t.bg, t.accent, doc.corner, doc.edge, doc.filter, ...doc.photos.map(idOf)].join("|");
    if (this.base && key === this.baseKey) return this.base;

    // Reuse the old canvas when the size matches: dragging a color picker
    // fires many changes and each fresh canvas costs a few MB until GC.
    const c = this.base && this.base.width === L.W && this.base.height === L.H ? this.base : this.createCanvas(L.W, L.H);
    const g = c.getContext("2d");
    g.clearRect(0, 0, L.W, L.H);
    paintFrame(g, L, t);
    const f = FILTERS[doc.filter] || FILTERS.none;
    const edge = edgeColor(doc.edge, t);

    L.rects.forEach((r, i) => {
      if (edge) {
        g.fillStyle = edge;
        g.beginPath();
        g.roundRect(r.x - EDGE, r.y - EDGE, r.w + EDGE * 2, r.h + EDGE * 2, doc.corner ? doc.corner + EDGE : 0);
        g.fill();
      }
      g.save();
      g.beginPath();
      g.roundRect(r.x, r.y, r.w, r.h, doc.corner);
      g.clip();
      const photo = doc.photos[i];
      if (photo) {
        g.drawImage(this.filtered(photo, doc.filter), r.x, r.y, r.w, r.h);
        if (f.vignette) {
          const cx = r.x + r.w / 2;
          const cy = r.y + r.h / 2;
          const v = g.createRadialGradient(cx, cy, r.h * 0.35, cx, cy, r.w * 0.68);
          v.addColorStop(0, "rgba(0,0,0,0)");
          v.addColorStop(1, `rgba(0,0,0,${f.vignette})`);
          g.fillStyle = v;
          g.fillRect(r.x, r.y, r.w, r.h);
        }
      } else {
        g.fillStyle = "rgba(0,0,0,.18)";
        g.fillRect(r.x, r.y, r.w, r.h);
      }
      g.restore();
    });

    this.base = c;
    this.baseKey = key;
    this.baseBuilds++;
    return c;
  }

  drawCaption(c, doc) {
    const L = doc.layout;
    const font = FONTS[doc.font] || FONTS.serif;
    const top = L.H - FOOT;
    const maxW = L.W - PAD * 2 - 20;
    const { caption, line2 } = doc;
    c.fillStyle = doc.theme.text;
    c.textAlign = "center";
    c.textBaseline = "middle";
    if (caption) {
      c.font = font.main;
      c.fillText(caption, L.W / 2, top + (line2 ? 60 : 72), maxW);
    }
    if (line2) {
      c.font = font.sub;
      c.globalAlpha = 0.85;
      c.fillText(line2, L.W / 2, top + (caption ? 108 : 72), maxW);
      c.globalAlpha = 1;
    }
  }

  drawStickers(c, stickers, selected) {
    stickers.forEach((st, i) => {
      c.save();
      c.translate(st.x, st.y);
      c.rotate(st.rot);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = `${Math.round(st.size)}px ${EMOJI_FONT}`;
      c.fillText(st.emoji, 0, 0);
      if (i === selected) {
        const h = st.size * STICKER_HIT;
        c.strokeStyle = "#1e88e5";
        c.lineWidth = 3;
        c.setLineDash([8, 6]);
        c.strokeRect(-h, -h, h * 2, h * 2);
      }
      c.restore();
    });
  }

  // exporting: true hides the selection box so it never ends up in the PNG.
  render(ctx, doc, { selected = -1, exporting = false } = {}) {
    const L = doc.layout;
    ctx.clearRect(0, 0, L.W, L.H);
    ctx.drawImage(this.baseLayer(doc), 0, 0);
    this.drawCaption(ctx, doc);
    this.drawStickers(ctx, doc.stickers, exporting ? -1 : selected);
  }
}
