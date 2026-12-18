// Single decorations drawn on a 2D canvas context.
import { PAD } from "../core/layout.js";
import { rgba, shade } from "../core/color.js";

export function snowflake(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, r / 7);
  c.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    c.rotate(Math.PI / 3);
    c.beginPath();
    c.moveTo(0, 0); c.lineTo(0, -r);
    c.moveTo(0, -r * 0.55); c.lineTo(-r * 0.25, -r * 0.8);
    c.moveTo(0, -r * 0.55); c.lineTo(r * 0.25, -r * 0.8);
    c.stroke();
  }
  c.restore();
}

export function star(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color;
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const rad = k % 2 === 0 ? r : r * 0.45;
    const a = (k * Math.PI) / 5 - Math.PI / 2;
    c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
  c.restore();
}

export function bauble(c, x, y, r, color) {
  c.fillStyle = "#c9c2b0";
  c.fillRect(x - r * 0.3, y - r - r * 0.35, r * 0.6, r * 0.4);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, "rgba(255,255,255,.9)");
  g.addColorStop(0.25, color);
  g.addColorStop(1, shade(color, -0.45));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export const BULB_COLORS = ["#e8433f", "#f2c230", "#3fa65c", "#3d86e0", "#e86fb0"];
const BULB_EVERY = 70;

// Points along a sagging wire that runs around the outer margin.
export function lightsPath(L, step = 10) {
  const m = PAD / 2;
  const top = L.W - 2 * m;
  const side = L.H - 2 * m;
  const per = 2 * top + 2 * side;
  const path = [];
  for (let d = 0; d < per; d += step) {
    let x, y, nx = 0, ny = 0;
    if (d < top) { x = m + d; y = m; ny = 1; }
    else if (d < top + side) { x = L.W - m; y = m + (d - top); nx = -1; }
    else if (d < 2 * top + side) { x = L.W - m - (d - top - side); y = L.H - m; ny = -1; }
    else { x = m; y = L.H - m - (d - 2 * top - side); nx = 1; }
    const sag = Math.abs(Math.sin((d / BULB_EVERY) * Math.PI)) * 7;
    path.push({ x: x + nx * sag, y: y + ny * sag, bulb: d % BULB_EVERY === 30 });
  }
  return path;
}

export function stringLights(c, L, wire) {
  const path = lightsPath(L);
  c.strokeStyle = wire;
  c.lineWidth = 2.5;
  c.beginPath();
  path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.stroke();
  let k = 0;
  for (const p of path) {
    if (!p.bulb) continue;
    const col = BULB_COLORS[k++ % BULB_COLORS.length];
    const glow = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, 18);
    glow.addColorStop(0, rgba(col, 0.55));
    glow.addColorStop(1, rgba(col, 0));
    c.fillStyle = glow;
    c.beginPath(); c.arc(p.x, p.y, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = col;
    c.beginPath(); c.ellipse(p.x, p.y, 5.5, 8, 0, 0, Math.PI * 2); c.fill();
  }
}
