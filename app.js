// Holiday Photobooth: 4-shot strip with frames, stickers and a caption.
// Everything runs in the browser. Photos never leave the device.

const SHOTS = 4;
const COUNT_FROM = 3;

// Strip layout in canvas pixels (exported PNG is this size).
const W = 600;
const PAD = 36;
const PW = W - PAD * 2;          // photo width
const PH = Math.round(PW * 3 / 4); // 4:3 photo height
const GAP = 18;
const FOOT = 170;                 // space under the photos for caption + date
const H = PAD + SHOTS * PH + (SHOTS - 1) * GAP + FOOT;

const $ = (id) => document.getElementById(id);
const video = $("video");
const strip = $("strip");
const ctx = strip.getContext("2d");
strip.width = W;
strip.height = H;

const state = {
  photos: new Array(SHOTS).fill(null), // offscreen canvases
  frame: "snowday",
  stickers: [],     // {emoji, x, y, size, rot}
  selected: -1,
  busy: false,
  redoIndex: -1,    // >= 0 while retaking one shot
};

// ---------- small helpers ----------

// Seeded random so decorations stay in the same place on every redraw.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function photoY(i) {
  return PAD + i * (PH + GAP);
}

function inPhoto(x, y, margin = 0) {
  if (x < PAD - margin || x > PAD + PW + margin) return false;
  for (let i = 0; i < SHOTS; i++) {
    const top = photoY(i);
    if (y > top - margin && y < top + PH + margin) return true;
  }
  return false;
}

function drawSnowflake(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, r / 7);
  c.lineCap = "round";
  for (let k = 0; k < 6; k++) {
    c.rotate(Math.PI / 3);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -r);
    c.moveTo(0, -r * 0.55);
    c.lineTo(-r * 0.25, -r * 0.8);
    c.moveTo(0, -r * 0.55);
    c.lineTo(r * 0.25, -r * 0.8);
    c.stroke();
  }
  c.restore();
}

function drawStar(c, x, y, r, color) {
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

// Scatter decorations in the margins only, never over a face.
function scatter(c, w, h, seed, count, fn) {
  const r = rng(seed);
  const sx = w / W, sy = h / H;
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 40) {
    tries++;
    const x = r() * W, y = r() * H;
    if (inPhoto(x, y, 14)) continue;
    // keep the caption area clear too
    if (x > PAD && x < PAD + PW && y > H - FOOT + 20 && y < H - 30) continue;
    fn(x * sx, y * sy, r, Math.min(sx, sy));
    placed++;
  }
}

// ---------- frames ----------
// Each frame paints the background; text color is used for caption + date.

const FRAMES = {
  snowday: {
    name: "Snow day",
    text: "#2d4a6b",
    paint(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#dceefc");
      g.addColorStop(1, "#f7fbff");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      scatter(c, w, h, 7, 40, (x, y, r, s) =>
        drawSnowflake(c, x, y, (6 + r() * 10) * s, "rgba(90,140,200,.55)"));
    },
  },
  candy: {
    name: "Candy stripe",
    text: "#b3262e",
    paint(c, w, h) {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, w, h);
      c.save();
      c.fillStyle = "#d7323b";
      const step = 28 * (w / W);
      for (let x = -h; x < w + h; x += step * 2) {
        c.beginPath();
        c.moveTo(x, 0);
        c.lineTo(x + step, 0);
        c.lineTo(x + step + h, h);
        c.lineTo(x + h, h);
        c.closePath();
        c.fill();
      }
      c.restore();
      // white panel behind the caption so text stays readable
      const s = w / W;
      c.fillStyle = "#fff";
      c.fillRect(PAD * s, (H - FOOT + 12) * (h / H), PW * s, (FOOT - 40) * (h / H));
    },
  },
  evergreen: {
    name: "Evergreen",
    text: "#f3e2b3",
    paint(c, w, h) {
      c.fillStyle = "#1f4d3a";
      c.fillRect(0, 0, w, h);
      scatter(c, w, h, 21, 34, (x, y, r, s) =>
        drawStar(c, x, y, (4 + r() * 7) * s, "rgba(240,205,120,.85)"));
    },
  },
  cranberry: {
    name: "Cranberry",
    text: "#fff4ec",
    paint(c, w, h) {
      c.fillStyle = "#8e1d2c";
      c.fillRect(0, 0, w, h);
      scatter(c, w, h, 33, 60, (x, y, r, s) => {
        c.fillStyle = "rgba(255,255,255,.7)";
        c.beginPath();
        c.arc(x, y, (2 + r() * 3) * s, 0, Math.PI * 2);
        c.fill();
      });
    },
  },
  plaid: {
    name: "Plaid",
    text: "#fff",
    paint(c, w, h) {
      const s = w / W;
      c.fillStyle = "#a8222b";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(20,30,25,.35)";
      for (let x = 0; x < w; x += 60 * s) c.fillRect(x, 0, 22 * s, h);
      for (let y = 0; y < h; y += 60 * s) c.fillRect(0, y, w, 22 * s);
      c.fillStyle = "rgba(255,220,120,.35)";
      for (let x = 30 * s; x < w; x += 60 * s) c.fillRect(x, 0, 3 * s, h);
      for (let y = 30 * s; y < h; y += 60 * s) c.fillRect(0, y, w, 3 * s);
    },
  },
  midnight: {
    name: "Midnight",
    text: "#e9e4ff",
    paint(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#141a3a");
      g.addColorStop(1, "#2b2160");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      scatter(c, w, h, 55, 70, (x, y, r, s) => {
        c.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
        c.beginPath();
        c.arc(x, y, (0.8 + r() * 2) * s, 0, Math.PI * 2);
        c.fill();
      });
      scatter(c, w, h, 56, 6, (x, y, r, s) =>
        drawStar(c, x, y, (6 + r() * 4) * s, "#fff6c8"));
    },
  },
  paper: {
    name: "Plain",
    text: "#2b2420",
    paint(c, w, h) {
      c.fillStyle = "#fffdf7";
      c.fillRect(0, 0, w, h);
    },
  },
};

const STICKERS = ["🎄", "⭐", "❄️", "🎅", "🦌", "🎁", "🔔", "☃️", "🍪", "🧣", "🎀", "🍬", "✨", "💖", "🥂", "🕯️"];

// ---------- rendering ----------

function render(forExport = false) {
  const frame = FRAMES[state.frame];
  ctx.clearRect(0, 0, W, H);
  frame.paint(ctx, W, H);

  for (let i = 0; i < SHOTS; i++) {
    const y = photoY(i);
    if (state.photos[i]) {
      ctx.drawImage(state.photos[i], PAD, y, PW, PH);
    } else {
      ctx.fillStyle = "rgba(0,0,0,.15)";
      ctx.fillRect(PAD, y, PW, PH);
    }
  }

  // caption + date
  const footTop = H - FOOT;
  const caption = $("caption").value.trim();
  ctx.fillStyle = frame.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (caption) {
    ctx.font = "italic 600 46px Georgia, 'Times New Roman', serif";
    ctx.fillText(caption, W / 2, footTop + 62, PW - 20);
  }
  if ($("showDate").checked) {
    const d = new Date();
    const txt = d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    ctx.font = "500 22px system-ui, sans-serif";
    ctx.globalAlpha = 0.85;
    ctx.fillText(txt, W / 2, footTop + (caption ? 112 : 80));
    ctx.globalAlpha = 1;
  }

  // stickers
  ctx.textBaseline = "middle";
  state.stickers.forEach((st, idx) => {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.rot);
    ctx.font = `${st.size}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.fillText(st.emoji, 0, 0);
    if (!forExport && idx === state.selected) {
      ctx.strokeStyle = "#1e88e5";
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      const half = st.size * 0.62;
      ctx.strokeRect(-half, -half, half * 2, half * 2);
    }
    ctx.restore();
  });
}

function buildFramePicker() {
  const box = $("frames");
  box.innerHTML = "";
  for (const [key, f] of Object.entries(FRAMES)) {
    const btn = document.createElement("button");
    btn.className = "frame-btn" + (key === state.frame ? " active" : "");
    const thumb = document.createElement("canvas");
    thumb.width = 80;
    thumb.height = Math.round(80 * H / W);
    f.paint(thumb.getContext("2d"), thumb.width, thumb.height);
    btn.append(thumb, document.createTextNode(f.name));
    btn.onclick = () => {
      state.frame = key;
      buildFramePicker();
      render();
    };
    box.append(btn);
  }
}

function buildStickerPicker() {
  const box = $("stickers");
  for (const e of STICKERS) {
    const b = document.createElement("button");
    b.textContent = e;
    b.title = "Add sticker";
    b.onclick = () => {
      const r = Math.random;
      state.stickers.push({
        emoji: e,
        x: PAD + 60 + r() * (PW - 120),
        y: PAD + 60 + r() * (H - FOOT - 120),
        size: 90,
        rot: 0,
      });
      select(state.stickers.length - 1);
    };
    box.append(b);
  }
}

function buildRedoButtons() {
  const row = $("redoRow");
  row.innerHTML = "";
  for (let i = 0; i < SHOTS; i++) {
    const b = document.createElement("button");
    b.textContent = `Redo ${i + 1}`;
    b.onclick = () => retake(i);
    row.append(b);
  }
}

// ---------- sticker editing ----------

function select(i) {
  state.selected = i;
  const on = i >= 0;
  ["stSmaller", "stBigger", "stRotate", "stRemove"].forEach((id) => ($(id).disabled = !on));
  render();
}

function toCanvas(ev) {
  const rect = strip.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * W,
    y: ((ev.clientY - rect.top) / rect.height) * H,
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
  s.x = Math.min(W, Math.max(0, p.x - drag.dx));
  s.y = Math.min(H, Math.max(0, p.y - drag.dy));
  render();
});
strip.addEventListener("pointerup", () => (drag = null));
strip.addEventListener("pointercancel", () => (drag = null));

function resizeSelected(f) {
  const s = state.stickers[state.selected];
  if (!s) return;
  s.size = Math.min(260, Math.max(30, s.size * f));
  render();
}
$("stSmaller").onclick = () => resizeSelected(0.85);
$("stBigger").onclick = () => resizeSelected(1.18);
$("stRotate").onclick = () => {
  const s = state.stickers[state.selected];
  if (s) { s.rot += Math.PI / 12; render(); }
};
$("stRemove").onclick = () => {
  if (state.selected < 0) return;
  state.stickers.splice(state.selected, 1);
  select(-1);
};
strip.addEventListener("wheel", (ev) => {
  if (state.selected < 0) return;
  ev.preventDefault();
  resizeSelected(ev.deltaY < 0 ? 1.08 : 0.92);
}, { passive: false });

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

// Grab the current video frame, cropped to 4:3 and mirrored like the preview.
function grabFrame() {
  const vw = video.videoWidth, vh = video.videoHeight;
  let sw = vw, sh = Math.round(vw * 3 / 4);
  if (sh > vh) { sh = vh; sw = Math.round(vh * 4 / 3); }
  const sx = (vw - sw) / 2, sy = (vh - sh) / 2;
  const c = document.createElement("canvas");
  c.width = PW * 2;
  c.height = PH * 2;
  const g = c.getContext("2d");
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

async function countdownAndShoot() {
  const cd = $("countdown");
  for (let n = COUNT_FROM; n > 0; n--) {
    cd.textContent = n;
    await sleep(1000);
  }
  cd.textContent = "";
  const flash = $("flash");
  flash.classList.add("on");
  const shot = grabFrame();
  await sleep(60);
  flash.classList.remove("on");
  return shot;
}

function updateDots() {
  const box = $("dots");
  box.innerHTML = "";
  state.photos.forEach((p) => {
    const d = document.createElement("span");
    if (p) d.className = "done";
    box.append(d);
  });
}

function showView(name) {
  $("cameraView").hidden = name !== "camera";
  $("editorView").hidden = name !== "editor";
}

async function runSession() {
  if (state.busy) return;
  if (!(await startCamera())) return;
  state.busy = true;
  $("startBtn").disabled = true;

  const targets = state.redoIndex >= 0 ? [state.redoIndex] : [...Array(SHOTS).keys()];
  if (state.redoIndex < 0) state.photos.fill(null);
  updateDots();

  for (const i of targets) {
    state.photos[i] = await countdownAndShoot();
    updateDots();
    await sleep(700);
  }

  state.busy = false;
  state.redoIndex = -1;
  $("startBtn").disabled = false;
  $("startBtn").textContent = "Start (4 shots)";
  stopCamera();
  showView("editor");
  render();
}

function retake(i) {
  state.redoIndex = i;
  select(-1);
  showView("camera");
  $("startBtn").textContent = `Retake shot ${i + 1}`;
  startCamera();
}

// ---------- save / share ----------

function fileName() {
  const d = new Date().toISOString().slice(0, 10);
  return `photobooth-${d}.png`;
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
    try {
      await navigator.share({ files: [file], title: "Photobooth strip" });
    } catch (_) { /* user closed the share sheet */ }
  } else {
    $("saveBtn").click();
    alert("Sharing isn't supported in this browser, so the strip was downloaded instead.");
  }
};

$("restartBtn").onclick = () => {
  if (!confirm("Start over? This clears all 4 photos and stickers.")) return;
  state.photos.fill(null);
  state.stickers = [];
  state.redoIndex = -1;
  select(-1);
  updateDots();
  showView("camera");
  startCamera();
};

$("caption").addEventListener("input", () => render());
$("showDate").addEventListener("change", () => render());
$("startBtn").onclick = runSession;

// ---------- boot ----------

buildFramePicker();
buildStickerPicker();
buildRedoButtons();
updateDots();
showView("camera");
startCamera();
