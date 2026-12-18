// Background patterns. To add one, add an entry here: it shows up in the
// Pattern menu automatically. `panel: true` puts a solid box behind the
// caption so the text stays readable on busy patterns.
import { inPhoto, inCaption, scatter } from "../core/layout.js";
import { rgba } from "../core/color.js";
import { snowflake, star, bauble, stringLights } from "./decor.js";

export const PATTERNS = {
  lights: { name: "String lights", draw(c, L, t) { stringLights(c, L, t.accent); } },
  snow: {
    name: "Snowflakes",
    draw(c, L, t) {
      scatter(L, 7, 46, (x, y, r) => snowflake(c, x, y, 6 + r() * 11, rgba(t.accent, 0.65)));
    },
  },
  baubles: {
    name: "Baubles",
    draw(c, L, t) {
      const cols = [t.accent, "#e8433f", "#3fa65c", "#f2c230"];
      scatter(L, 11, 24, (x, y, r) => bauble(c, x, y, 7 + r() * 6, cols[Math.floor(r() * cols.length)]));
    },
  },
  stars: {
    name: "Stars",
    draw(c, L, t) {
      scatter(L, 55, 80, (x, y, r) => {
        c.fillStyle = rgba(t.accent, 0.35 + r() * 0.5);
        c.beginPath(); c.arc(x, y, 0.8 + r() * 2, 0, Math.PI * 2); c.fill();
      });
      scatter(L, 56, 10, (x, y, r) => star(c, x, y, 6 + r() * 5, t.accent));
    },
  },
  stripes: {
    name: "Candy stripes",
    panel: true,
    draw(c, L, t) {
      c.fillStyle = t.accent;
      const step = 26;
      for (let x = -L.H; x < L.W + L.H; x += step * 2) {
        c.beginPath();
        c.moveTo(x, 0); c.lineTo(x + step, 0);
        c.lineTo(x + step + L.H, L.H); c.lineTo(x + L.H, L.H);
        c.closePath(); c.fill();
      }
    },
  },
  plaid: {
    name: "Plaid",
    panel: true,
    draw(c, L, t) {
      c.fillStyle = rgba(t.accent, 0.45);
      for (let x = 0; x < L.W; x += 60) c.fillRect(x, 0, 22, L.H);
      for (let y = 0; y < L.H; y += 60) c.fillRect(0, y, L.W, 22);
      c.fillStyle = "rgba(255,255,255,.25)";
      for (let x = 30; x < L.W; x += 60) c.fillRect(x, 0, 3, L.H);
      for (let y = 30; y < L.H; y += 60) c.fillRect(0, y, L.W, 3);
    },
  },
  dots: {
    name: "Polka dots",
    draw(c, L, t) {
      c.fillStyle = rgba(t.accent, 0.8);
      for (let y = 12, row = 0; y < L.H; y += 28, row++) {
        for (let x = 12 + (row % 2) * 14; x < L.W; x += 28) {
          if (inPhoto(L, x, y, 8) || inCaption(L, x, y)) continue;
          c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
        }
      }
    },
  },
  none: { name: "Plain", draw() {} },
};
