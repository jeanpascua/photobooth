// Holiday Photobooth: photo strip with themes, filters, stickers and captions.
// Everything runs in the browser. Photos never leave the device.

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- layouts (canvas pixels, also the exported PNG size) ----------

const PAD = 36, PW = 528, PH = 396, GAP = 18, FOOT = 170;

function makeLayout(key) {
  if (key === "grid") {
    const W = PAD * 2 + PW * 2 + GAP;
    const H = PAD + PH * 2 + GAP + FOOT;
    const rects = [];
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 2; c++)
        rects.push({ x: PAD + c * (PW + GAP), y: PAD + r * (PH + GAP), w: PW, h: PH });
    return { key, shots: 4, W, H, rects };
  }
  const shots = key === "strip3" ? 3 : 4;
  const W = PAD * 2 + PW;
  const H = PAD + shots * PH + (shots - 1) * GAP + FOOT;
  const rects = [];
  for (let i = 0; i < shots; i++) rects.push({ x: PAD, y: PAD + i * (PH + GAP), w: PW, h: PH });
  return { key, shots, W, H, rects };
}

// ---------- state ----------

const state = {
  L: makeLayout("strip4"),
  photos: [],        // raw captures (canvas)
  cache: [],         // cache[i][filterKey] = filtered canvas
  theme: null,       // { pattern, bg, accent, text }
  preset: "tree",
  corner: 14,
  edge: "white",
  filter: "none",
  stickers: [],      // { emoji, x, y, size, rot }
  selected: -1,
  busy: false,
  redoIndex: -1,
  revealed: false,
};

const video = $("video");
const strip = $("strip");
const ctx = strip.getContext("2d");

// ---------- drawing helpers ----------

// Seeded random so decorations stay put on every redraw.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))));
  return `rgb(${r},${g},${b})`;
}

function inPhoto(L, x, y, m = 0) {
  return L.rects.some((r) => x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m);
}
function inCaption(L, x, y) {
  return x > PAD && x < L.W - PAD && y > L.H - FOOT + 20 && y < L.H - 30;
}

// Place things in the margins only, never over a face or the caption.
function scatter(L, seed, count, fn) {
  const r = rng(seed);
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 50) {
    tries++;
    const x = r() * L.W, y = r() * L.H;
    if (x < 12 || y < 12 || x > L.W - 12 || y > L.H - 12) continue;
    if (inPhoto(L, x, y, 12) || inCaption(L, x, y)) continue;
    fn(x, y, r);
    placed++;
  }
}

function snowflake(c, x, y, r, color) {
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

function star(c, x, y, r, color) {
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

function bauble(c, x, y, r, color) {
  c.fillStyle = "#c9c2b0";
  c.fillRect(x - r * 0.3, y - r - r * 0.35, r * 0.6, r * 0.4);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, "rgba(255,255,255,.9)");
  g.addColorStop(0.25, color);
  g.addColorStop(1, shade(color.startsWith("#") ? color : "#888888", -0.45));
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

const BULB_COLORS = ["#e8433f", "#f2c230", "#3fa65c", "#3d86e0", "#e86fb0"];

// String lights running around the outer margin.
function stringLights(c, L, wire) {
  const m = PAD / 2;
  const path = [];
  const step = 10;
  const per = 2 * (L.W - 2 * m) + 2 * (L.H - 2 * m);
  for (let d = 0; d < per; d += step) {
    let x, y, nx = 0, ny = 0;
    const top = L.W - 2 * m, side = L.H - 2 * m;
    if (d < top) { x = m + d; y = m; ny = 1; }
    else if (d < top + side) { x = L.W - m; y = m + (d - top); nx = -1; }
    else if (d < 2 * top + side) { x = L.W - m - (d - top - side); y = L.H - m; ny = -1; }
    else { x = m; y = L.H - m - (d - 2 * top - side); nx = 1; }
    const sag = Math.abs(Math.sin((d / 70) * Math.PI)) * 7;
    path.push({ x: x + nx * sag, y: y + ny * sag, d });
  }
  c.strokeStyle = wire;
  c.lineWidth = 2.5;
  c.beginPath();
  path.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.stroke();
  let k = 0;
  for (const p of path) {
    if (p.d % 70 !== 30) continue;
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

// ---------- patterns ----------
// Each draws in layout coordinates on top of the background color.

const PATTERNS = {
  lights: { name: "String lights", draw(c, L, t) { stringLights(c, L, t.accent); } },
  snow: {
    name: "Snowflakes",
    draw(c, L, t) { scatter(L, 7, 46, (x, y, r) => snowflake(c, x, y, 6 + r() * 11, rgba(t.accent, 0.65))); },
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
      for (let y = 12, row = 0; y < L.H; y += 28, row++)
        for (let x = 12 + (row % 2) * 14; x < L.W; x += 28) {
          if (inPhoto(L, x, y, 8) || inCaption(L, x, y)) continue;
          c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill();
        }
    },
  },
  none: { name: "Plain", draw() {} },
};

const PRESETS = {
  tree:   { name: "Tree lot",    pattern: "lights",  bg: "#1f4d3a", accent: "#2b2b2b", text: "#f6ecd0" },
  snow:   { name: "First snow",  pattern: "snow",    bg: "#dceefc", accent: "#5a8cc8", text: "#2d4a6b" },
  pepper: { name: "Peppermint",  pattern: "stripes", bg: "#ffffff", accent: "#d7323b", text: "#b3262e" },
  cabin:  { name: "Cabin",       pattern: "plaid",   bg: "#8e2029", accent: "#1d2b22", text: "#fff3e0" },
  tinsel: { name: "Tinsel",      pattern: "baubles", bg: "#f6efe2", accent: "#c9a227", text: "#7a5c12" },
  ginger: { name: "Gingerbread", pattern: "dots",    bg: "#a8653a", accent: "#fff6ea", text: "#fff6ea" },
  night:  { name: "Silent night",pattern: "stars",   bg: "#141a3a", accent: "#fff6c8", text: "#e9e4ff" },
  plain:  { name: "Plain",       pattern: "none",    bg: "#fffdf7", accent: "#cccccc", text: "#2b2420" },
};

// ---------- photo filters ----------

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

const FILTERS = {
  none:  { name: "None" },
  warm:  { name: "Cozy", px: (r, g, b) => [r * 1.06 + 12, g * 1.01 + 4, b * 0.86] },
  film:  { name: "Film", grain: 16, vignette: 0.38,
           px: (r, g, b) => [20 + r * 0.86 + 6, 18 + g * 0.84, 22 + b * 0.78] },
  frost: { name: "Frosty", px: (r, g, b) => [r * 0.9 + 8, g * 0.98 + 14, b * 1.05 + 26] },
  cocoa: { name: "Cocoa", vignette: 0.25,
           px: (r, g, b) => [r * 0.393 + g * 0.769 + b * 0.189, r * 0.349 + g * 0.686 + b * 0.168, r * 0.272 + g * 0.534 + b * 0.131] },
  bw:    { name: "B&W", px: (r, g, b) => { const l = (0.3 * r + 0.59 * g + 0.11 * b - 128) * 1.15 + 128; return [l, l, l]; } },
  glow:  { name: "Glow", px: (r, g, b) => [r * 0.92 + 30, g * 0.92 + 24, b * 0.92 + 26] },
};

function filtered(i) {
  const src = state.photos[i];
  if (!src) return null;
  const f = FILTERS[state.filter];
  if (!f.px) return src;
  state.cache[i] ||= {};
  if (state.cache[i][state.filter]) return state.cache[i][state.filter];
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  const grain = f.grain || 0;
  for (let p = 0; p < d.length; p += 4) {
    let [r, gg, b] = f.px(d[p], d[p + 1], d[p + 2]);
    if (grain) { const n = (Math.random() - 0.5) * grain; r += n; gg += n; b += n; }
    d[p] = clamp(r); d[p + 1] = clamp(gg); d[p + 2] = clamp(b);
  }
  g.putImageData(img, 0, 0);
  state.cache[i][state.filter] = c;
  return c;
}

// ---------- caption fonts ----------

const FONTS = {
  serif:  { main: "italic 600 46px Georgia, 'Times New Roman', serif", sub: "500 22px Georgia, serif" },
  script: { main: "700 58px 'Dancing Script', cursive",                 sub: "700 28px 'Dancing Script', cursive" },
  round:  { main: "600 44px Fredoka, system-ui, sans-serif",            sub: "600 22px Fredoka, system-ui, sans-serif" },
  type:   { main: "400 40px 'Special Elite', 'Courier New', monospace", sub: "400 20px 'Special Elite', 'Courier New', monospace" },
};

// ---------- rendering ----------

function paintFrame(c, L, t) {
  c.fillStyle = t.bg;
  c.fillRect(0, 0, L.W, L.H);
  PATTERNS[t.pattern].draw(c, L, t);
  if (PATTERNS[t.pattern].panel) {
    c.fillStyle = t.bg;
    c.beginPath();
    c.roundRect(PAD, L.H - FOOT + 14, L.W - PAD * 2, FOOT - 44, 12);
    c.fill();
  }
}

function photoPath(c, r) {
  c.beginPath();
  c.roundRect(r.x, r.y, r.w, r.h, state.corner);
}

function render(forExport = false) {
  const L = state.L, t = state.theme;
  ctx.clearRect(0, 0, L.W, L.H);
  paintFrame(ctx, L, t);

  const f = FILTERS[state.filter];
  L.rects.forEach((r, i) => {
    // photo edge
    if (state.edge !== "none") {
      const e = 7;
      ctx.fillStyle = state.edge === "white" ? "#ffffff" : state.edge === "dark" ? "#1c1a18" : t.accent;
      ctx.beginPath();
      ctx.roundRect(r.x - e, r.y - e, r.w + e * 2, r.h + e * 2, state.corner ? state.corner + e : 0);
      ctx.fill();
    }
    ctx.save();
    photoPath(ctx, r);
    ctx.clip();
    const img = filtered(i);
    if (img) ctx.drawImage(img, r.x, r.y, r.w, r.h);
    else { ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(r.x, r.y, r.w, r.h); }
    if (img && f.vignette) {
      const g = ctx.createRadialGradient(r.x + r.w / 2, r.y + r.h / 2, r.h * 0.35, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.68);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${f.vignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    ctx.restore();
  });

  // caption + second line
  const font = FONTS[$("fontSel").value];
  const footTop = L.H - FOOT;
  const caption = $("caption").value.trim();
  const mode = $("line2Sel").value;
  let line2 = "";
  if (mode === "date") line2 = new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  if (mode === "custom") line2 = $("line2Text").value.trim();

  ctx.fillStyle = t.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const cx = L.W / 2;
  if (caption) {
    ctx.font = font.main;
    ctx.fillText(caption, cx, footTop + (line2 ? 60 : 72), L.W - PAD * 2 - 20);
  }
  if (line2) {
    ctx.font = font.sub;
    ctx.globalAlpha = 0.85;
    ctx.fillText(line2, cx, footTop + (caption ? 108 : 72), L.W - PAD * 2 - 20);
    ctx.globalAlpha = 1;
  }

  // stickers
  state.stickers.forEach((st, idx) => {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${st.size}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.fillText(st.emoji, 0, 0);
    if (!forExport && idx === state.selected) {
      ctx.strokeStyle = "#1e88e5";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      const h = st.size * 0.62;
      ctx.strokeRect(-h, -h, h * 2, h * 2);
    }
    ctx.restore();
  });
}

// ---------- theme controls ----------

function syncThemeInputs() {
  const t = state.theme;
  $("patternSel").value = t.pattern;
  $("bgColor").value = t.bg;
  $("accentColor").value = t.accent;
  $("textColor").value = t.text;
}

function applyPreset(key) {
  state.preset = key;
  const p = PRESETS[key];
  state.theme = { pattern: p.pattern, bg: p.bg, accent: p.accent, text: p.text };
  syncThemeInputs();
  buildPresets();
  render();
}

function buildPresets() {
  const box = $("presets");
  box.innerHTML = "";
  const L = makeLayout("strip4");
  for (const [key, p] of Object.entries(PRESETS)) {
    const b = document.createElement("button");
    b.className = "preset" + (key === state.preset ? " active" : "");
    const th = document.createElement("canvas");
    th.width = 76; th.height = Math.round(76 * L.H / L.W);
    const c = th.getContext("2d");
    c.scale(th.width / L.W, th.height / L.H);
    paintFrame(c, L, p);
    c.fillStyle = "rgba(255,255,255,.6)";
    L.rects.forEach((r) => c.fillRect(r.x, r.y, r.w, r.h));
    b.append(th, document.createTextNode(p.name));
    b.onclick = () => applyPreset(key);
    box.append(b);
  }
}

function buildPatternSelect() {
  for (const [k, p] of Object.entries(PATTERNS)) {
    const o = document.createElement("option");
    o.value = k; o.textContent = p.name;
    $("patternSel").append(o);
  }
}

function onThemeEdit() {
  state.theme = {
    pattern: $("patternSel").value,
    bg: $("bgColor").value,
    accent: $("accentColor").value,
    text: $("textColor").value,
  };
  state.preset = null;
  buildPresets();
  render();
}
["patternSel", "bgColor", "accentColor", "textColor"].forEach((id) => $(id).addEventListener("input", onThemeEdit));
$("cornerSel").onchange = (e) => { state.corner = +e.target.value; render(); };
$("edgeSel").onchange = (e) => { state.edge = e.target.value; render(); };

function buildFilters() {
  const box = $("filters");
  box.innerHTML = "";
  for (const [k, f] of Object.entries(FILTERS)) {
    const b = document.createElement("button");
    b.textContent = f.name;
    if (k === state.filter) b.className = "active";
    b.onclick = () => { state.filter = k; buildFilters(); render(); };
    box.append(b);
  }
}

// ---------- stickers ----------

const STICKERS = ["🎄", "⭐", "❄️", "🎅", "🤶", "🦌", "🎁", "🔔", "☃️", "🍪", "🥛", "🧦", "🧣", "🎀", "🍬", "🍭", "✨", "💖", "🥂", "🕯️", "🌟", "🐧", "🧸", "🎉"];

function addSticker(emoji) {
  const L = state.L;
  const r = Math.random;
  state.stickers.push({
    emoji,
    x: PAD + 70 + r() * (L.W - 2 * PAD - 140),
    y: PAD + 70 + r() * (L.H - FOOT - 140),
    size: 90,
    rot: 0,
  });
  select(state.stickers.length - 1);
}

function buildStickers() {
  const box = $("stickers");
  for (const e of STICKERS) {
    const b = document.createElement("button");
    b.textContent = e;
    b.title = "Add sticker";
    b.onclick = () => addSticker(e);
    box.append(b);
  }
}
$("addEmoji").onclick = () => {
  const v = $("customEmoji").value.trim();
  if (v) { addSticker(v); $("customEmoji").value = ""; }
};
$("customEmoji").addEventListener("keydown", (e) => { if (e.key === "Enter") $("addEmoji").click(); });

function select(i) {
  state.selected = i;
  ["stSmaller", "stBigger", "stRotate", "stFront", "stRemove"].forEach((id) => ($(id).disabled = i < 0));
  render();
}

function toCanvas(ev) {
  const rect = strip.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * state.L.W,
    y: ((ev.clientY - rect.top) / rect.height) * state.L.H,
  };
}

function hitSticker(p) {
  for (let i = state.stickers.length - 1; i >= 0; i--) {
    const s = state.stickers[i];
    if (Math.hypot(p.x - s.x, p.y - s.y) < s.size * 0.62) return i;
  }
  return -1;
}

let drag = null;
strip.addEventListener("pointerdown", (ev) => {
  const p = toCanvas(ev);
  const i = hitSticker(p);
  select(i);
  if (i >= 0) {
    const s = state.stickers[i];
    drag = { dx: p.x - s.x, dy: p.y - s.y };
    strip.setPointerCapture(ev.pointerId);
  }
});
strip.addEventListener("pointermove", (ev) => {
  if (!drag || state.selected < 0) return;
  const p = toCanvas(ev);
  const s = state.stickers[state.selected];
  s.x = Math.min(state.L.W, Math.max(0, p.x - drag.dx));
  s.y = Math.min(state.L.H, Math.max(0, p.y - drag.dy));
  render();
});
strip.addEventListener("pointerup", () => (drag = null));
strip.addEventListener("pointercancel", () => (drag = null));
strip.addEventListener("wheel", (ev) => {
  if (state.selected < 0) return;
  ev.preventDefault();
  resizeSelected(ev.deltaY < 0 ? 1.08 : 0.92);
}, { passive: false });

function resizeSelected(f) {
  const s = state.stickers[state.selected];
  if (!s) return;
  s.size = Math.min(300, Math.max(30, s.size * f));
  render();
}
$("stSmaller").onclick = () => resizeSelected(0.85);
$("stBigger").onclick = () => resizeSelected(1.18);
$("stRotate").onclick = () => {
  const s = state.stickers[state.selected];
  if (s) { s.rot += Math.PI / 12; render(); }
};
$("stFront").onclick = () => {
  const i = state.selected;
  if (i < 0) return;
  const [s] = state.stickers.splice(i, 1);
  state.stickers.push(s);
  select(state.stickers.length - 1);
};
$("stRemove").onclick = () => {
  if (state.selected < 0) return;
  state.stickers.splice(state.selected, 1);
  select(-1);
};

// ---------- camera ----------

async function startCamera() {
  if (video.srcObject) return true;
  const msg = $("camMsg");
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    msg.classList.remove("show");
    return true;
  } catch (err) {
    msg.textContent = "Camera not available. Allow camera access in your browser and reload. (" + err.name + ")";
    msg.classList.add("show");
    return false;
  }
}

function stopCamera() {
  const s = video.srcObject;
  if (s) s.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}

// Grab the current video frame, cropped to 4:3.
function grabFrame() {
  const vw = video.videoWidth, vh = video.videoHeight;
  let sw = vw, sh = Math.round(vw * 3 / 4);
  if (sh > vh) { sh = vh; sw = Math.round(vh * 4 / 3); }
  const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
  const c = document.createElement("canvas");
  c.width = PW * 2;
  c.height = PH * 2;
  const g = c.getContext("2d");
  if ($("mirror").checked) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

async function countdownAndShoot() {
  const cd = $("countdown");
  for (let n = +$("timerSel").value; n > 0; n--) {
    cd.textContent = n;
    await sleep(1000);
  }
  cd.textContent = "";
  $("flash").classList.add("on");
  const shot = grabFrame();
  await sleep(60);
  $("flash").classList.remove("on");
  return shot;
}

function updateThumbs() {
  const box = $("thumbs");
  box.innerHTML = "";
  const next = state.redoIndex >= 0 ? state.redoIndex : state.photos.findIndex((p) => !p);
  for (let i = 0; i < state.L.shots; i++) {
    const d = document.createElement("div");
    d.className = "t";
    const p = state.photos[i];
    if (p && i !== state.redoIndex) {
      d.classList.add("done");
      const c = document.createElement("canvas");
      c.width = 152; c.height = 114;
      c.getContext("2d").drawImage(p, 0, 0, c.width, c.height);
      d.append(c);
    } else {
      d.textContent = i + 1;
      if (i === next) d.classList.add("next");
    }
    box.append(d);
  }
  const done = state.photos.filter(Boolean).length;
  $("counter").textContent = `${done} of ${state.L.shots} taken`;
}

function setLayout(key) {
  state.L = makeLayout(key);
  state.photos = new Array(state.L.shots).fill(null);
  state.cache = [];
  state.stickers = [];
  strip.width = state.L.W;
  strip.height = state.L.H;
  updateThumbs();
}

function showView(name) {
  $("cameraView").hidden = name !== "camera";
  $("editorView").hidden = name !== "editor";
}

function buildRedoButtons() {
  const row = $("redoRow");
  row.innerHTML = "";
  for (let i = 0; i < state.L.shots; i++) {
    const b = document.createElement("button");
    b.textContent = `Redo ${i + 1}`;
    b.onclick = () => retake(i);
    row.append(b);
  }
}

async function runSession() {
  if (state.busy) return;
  if (!(await startCamera())) return;
  state.busy = true;
  ["startBtn", "layoutSel"].forEach((id) => ($(id).disabled = true));

  const single = state.redoIndex >= 0;
  const targets = single ? [state.redoIndex] : [...Array(state.L.shots).keys()];
  if (!single) { state.photos.fill(null); state.cache = []; }
  updateThumbs();

  for (const i of targets) {
    state.photos[i] = await countdownAndShoot();
    state.cache[i] = null;
    if (single) state.redoIndex = -1;
    updateThumbs();
    await sleep(700);
  }

  state.busy = false;
  state.redoIndex = -1;
  ["startBtn", "layoutSel"].forEach((id) => ($(id).disabled = false));
  $("startBtn").textContent = "Start";
  stopCamera();
  openEditor(!single);
}

function openEditor(reveal) {
  showView("editor");
  buildRedoButtons();
  render();
  if (reveal) {
    const w = $("wrapper");
    w.classList.remove("reveal");
    w.classList.add("cover");
    void w.offsetWidth;
    setTimeout(() => { w.classList.remove("cover"); w.classList.add("reveal"); }, 900);
  }
}

function retake(i) {
  state.redoIndex = i;
  select(-1);
  updateThumbs();
  showView("camera");
  $("startBtn").textContent = `Retake shot ${i + 1}`;
  startCamera();
}

// ---------- save / share ----------

function fileName() {
  return `photobooth-${new Date().toISOString().slice(0, 10)}.png`;
}

function exportBlob() {
  render(true);
  return new Promise((res) => strip.toBlob((b) => { render(); res(b); }, "image/png"));
}

$("saveBtn").onclick = async () => {
  const blob = await exportBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName();
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

$("shareBtn").onclick = async () => {
  const blob = await exportBlob();
  const file = new File([blob], fileName(), { type: "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Photobooth strip" }); }
    catch (_) { /* share sheet closed */ }
  } else {
    $("saveBtn").click();
    alert("Sharing isn't supported in this browser, so the strip was downloaded instead.");
  }
};

$("restartBtn").onclick = () => {
  if (!confirm("Start over? This clears your photos and stickers.")) return;
  state.redoIndex = -1;
  setLayout($("layoutSel").value);
  select(-1);
  showView("camera");
  startCamera();
};

// ---------- wiring ----------

$("caption").addEventListener("input", () => render());
$("fontSel").addEventListener("change", () => {
  document.fonts.load(FONTS[$("fontSel").value].main).then(() => render());
  render();
});
$("line2Sel").addEventListener("change", () => {
  $("line2Text").hidden = $("line2Sel").value !== "custom";
  render();
});
$("line2Text").addEventListener("input", () => render());
$("layoutSel").addEventListener("change", (e) => setLayout(e.target.value));
$("mirror").addEventListener("change", (e) => video.classList.toggle("mirrored", e.target.checked));
$("startBtn").onclick = runSession;

// intro snow + gift
(function introSnow() {
  const box = $("snow");
  for (let i = 0; i < 60; i++) {
    const f = document.createElement("i");
    const size = 3 + Math.random() * 5;
    f.style.left = Math.random() * 100 + "%";
    f.style.width = f.style.height = size + "px";
    f.style.opacity = 0.4 + Math.random() * 0.6;
    f.style.setProperty("--drift", (Math.random() * 80 - 40) + "px");
    f.style.animationDuration = 6 + Math.random() * 8 + "s";
    f.style.animationDelay = -Math.random() * 14 + "s";
    box.append(f);
  }
})();

$("gift").onclick = () => {
  $("gift").classList.add("open");
  setTimeout(() => {
    $("introView").classList.add("leaving");
    $("app").hidden = false;
    startCamera();
  }, 650);
  setTimeout(() => ($("introView").hidden = true), 1300);
};

// ---------- boot ----------

buildPatternSelect();
applyPreset("tree");
buildFilters();
buildStickers();
setLayout("strip4");
video.classList.add("mirrored");
showView("camera");
document.fonts.ready.then(() => render());
