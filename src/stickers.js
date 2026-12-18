// Sticker list plus the currently selected one. No DOM, no canvas.
import { PAD, FOOT } from "./core/layout.js";
import { STICKER_HIT } from "./render/renderer.js";

export const MIN_SIZE = 30;
export const MAX_SIZE = 300;
export const DEFAULT_SIZE = 90;

// A random spot over the photo area, away from the edges.
export function spawnPoint(L, rand = Math.random) {
  return {
    x: PAD + 70 + rand() * (L.W - 2 * PAD - 140),
    y: PAD + 70 + rand() * (L.H - FOOT - 140),
  };
}

export class StickerBoard {
  constructor() {
    this.items = [];
    this.selected = -1;
  }

  get current() {
    return this.items[this.selected] || null;
  }

  add(emoji, x, y, size = DEFAULT_SIZE) {
    this.items.push({ emoji, x, y, size, rot: 0 });
    this.selected = this.items.length - 1;
    return this.selected;
  }

  select(i) {
    this.selected = i >= 0 && i < this.items.length ? i : -1;
  }

  // Topmost sticker under (x, y), or -1.
  hit(x, y) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const s = this.items[i];
      if (Math.hypot(x - s.x, y - s.y) < s.size * STICKER_HIT) return i;
    }
    return -1;
  }

  moveTo(x, y, L) {
    const s = this.current;
    if (!s) return;
    s.x = Math.min(L.W, Math.max(0, x));
    s.y = Math.min(L.H, Math.max(0, y));
  }

  scale(factor) {
    const s = this.current;
    if (s) s.size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, s.size * factor));
  }

  rotate(rad) {
    const s = this.current;
    if (s) s.rot += rad;
  }

  toFront() {
    const s = this.current;
    if (!s) return;
    this.items.splice(this.selected, 1);
    this.items.push(s);
    this.selected = this.items.length - 1;
  }

  remove() {
    if (!this.current) return;
    this.items.splice(this.selected, 1);
    this.selected = -1;
  }

  clear() {
    this.items = [];
    this.selected = -1;
  }
}
