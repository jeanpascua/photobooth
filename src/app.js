// UI controller: connects the DOM to the modules. All drawing, sticker,
// camera and share logic lives in the imported modules.
import { makeLayout, LAYOUTS, PW, PH } from "./core/layout.js";
import { PATTERNS } from "./render/patterns.js";
import { PRESETS, FONTS, STICKERS, themeFromPreset } from "./render/themes.js";
import { FILTERS } from "./render/filters.js";
import { StripRenderer, paintFrame, secondLine } from "./render/renderer.js";
import { StickerBoard, spawnPoint } from "./stickers.js";
import { Camera, cameraMessage, frameBox } from "./camera.js";
import { fileName, canShareFiles, shareBlob, downloadBlob, isInAppBrowser, externalBrowserUrl } from "./share.js";

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const createCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

const strip = $("strip");
const ctx = strip.getContext("2d");
const video = $("video");
const renderer = new StripRenderer(createCanvas);
const board = new StickerBoard();
const camera = new Camera(video, navigator.mediaDevices);

const state = {
  layout: makeLayout("strip4"),
  photos: [],
  theme: themeFromPreset("tree"),
  preset: "tree",
  corner: 14,
  edge: "white",
  filter: "none",
  busy: false,
  redoIndex: -1,
  timer: 3,
  mirror: true,
};

// Every session takes this many photos, so the layout can be picked after
// shooting. A layout with fewer slots uses the first ones.
const SHOTS = Math.max(...Object.values(LAYOUTS).map((l) => l.shots));
const TIMERS = [3, 5, 10];

// ---------- rendering ----------

function currentDoc() {
  return {
    layout: state.layout,
    theme: state.theme,
    corner: state.corner,
    edge: state.edge,
    filter: state.filter,
    photos: state.photos,
    caption: $("caption").value.trim(),
    font: $("fontSel").value,
    line2: secondLine($("line2Sel").value, $("line2Text").value),
    stickers: board.items,
  };
}

function draw() {
  renderer.render(ctx, currentDoc(), { selected: board.selected, exporting: false });
  invalidateExport();
}

// At most one redraw per animation frame, however many inputs fire.
let frame = 0;
function requestRender() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    draw();
  });
}

// ---------- toast ----------

let toastTimer = 0;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 3200);
}

// ---------- theme ----------

function syncThemeInputs() {
  $("patternSel").value = state.theme.pattern;
  $("bgColor").value = state.theme.bg;
  $("accentColor").value = state.theme.accent;
  $("textColor").value = state.theme.text;
}

function buildPresets() {
  const box = $("presets");
  box.replaceChildren();
  const L = makeLayout("strip4");
  for (const [key, p] of Object.entries(PRESETS)) {
    const b = el("button", { className: "preset" + (key === state.preset ? " active" : ""), type: "button" });
    b.setAttribute("aria-pressed", String(key === state.preset));
    const th = createCanvas(76, Math.round((76 * L.H) / L.W));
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

function applyPreset(key) {
  state.preset = key;
  state.theme = themeFromPreset(key);
  syncThemeInputs();
  buildPresets();
  requestRender();
}

function onThemeEdit() {
  state.theme = {
    pattern: $("patternSel").value,
    bg: $("bgColor").value,
    accent: $("accentColor").value,
    text: $("textColor").value,
  };
  if (state.preset) {
    state.preset = null;
    buildPresets();
  }
  requestRender();
}

function buildChips(boxId, entries, isActive, onPick) {
  const box = $(boxId);
  box.replaceChildren();
  for (const [key, item] of entries) {
    const b = el("button", { type: "button", textContent: item.name });
    if (isActive(key)) b.className = "active";
    b.setAttribute("aria-pressed", String(isActive(key)));
    b.onclick = () => onPick(key);
    box.append(b);
  }
}

function buildFilters() {
  buildChips("filters", Object.entries(FILTERS), (k) => k === state.filter, (k) => {
    state.filter = k;
    buildFilters();
    requestRender();
  });
}

function fillSelect(id, entries) {
  $(id).append(...entries.map(([value, item]) => el("option", { value, textContent: item.name })));
}

// ---------- stickers ----------

function refreshStickerButtons() {
  const none = !board.current;
  ["stSmaller", "stBigger", "stRotate", "stFront", "stRemove"].forEach((id) => ($(id).disabled = none));
}

function selectSticker(i) {
  board.select(i);
  if (i >= 0) openTabFor("stickers");
  refreshStickerButtons();
  requestRender();
}

// ---------- phone tabs ----------
// On phones the panel sections become a bottom tab bar so the strip stays on
// screen while editing. Tapping the open tab again folds the sheet away and
// gives the strip the room. Wider screens keep every section open.

const phone = matchMedia("(max-width: 760px)");
const sections = [...document.querySelectorAll(".panel details")];
let openTab = () => {};
let openTabFor = () => {};

function setupTabs() {
  const bar = $("tabs");
  let current = -1;
  const buttons = sections.map((d, i) => {
    const label = d.dataset.tab[0].toUpperCase() + d.dataset.tab.slice(1);
    const b = el("button", { type: "button", textContent: label });
    b.setAttribute("role", "tab");
    b.onclick = () => openTab(i === current ? -1 : i);
    bar.append(b);
    return b;
  });
  openTab = (i) => {
    if (!phone.matches) return;
    current = i;
    sections.forEach((d, j) => (d.open = j === i));
    buttons.forEach((b, j) => {
      b.classList.toggle("active", j === i);
      b.setAttribute("aria-selected", String(j === i));
    });
    $("editorView").classList.toggle("sheet-open", i >= 0);
  };
  openTabFor = (name) => {
    const i = sections.findIndex((d) => d.dataset.tab === name);
    if (i >= 0 && i !== current) openTab(i);
  };
  const apply = () => {
    if (phone.matches) openTab(-1);
    else {
      sections.forEach((d) => (d.open = true));
      $("editorView").classList.remove("sheet-open");
    }
  };
  phone.addEventListener("change", apply);
  apply();
}

function addSticker(emoji) {
  const { x, y } = spawnPoint(state.layout);
  board.add(emoji, x, y);
  refreshStickerButtons();
  requestRender();
}

function stickerAction(fn) {
  return () => {
    fn();
    refreshStickerButtons();
    requestRender();
  };
}

function toCanvas(ev) {
  const rect = strip.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * state.layout.W,
    y: ((ev.clientY - rect.top) / rect.height) * state.layout.H,
  };
}

let drag = null;
strip.addEventListener("pointerdown", (ev) => {
  const p = toCanvas(ev);
  const i = board.hit(p.x, p.y);
  selectSticker(i);
  if (i >= 0) {
    if (drag) return; // ignore a second finger while one drag is running
    drag = { id: ev.pointerId, dx: p.x - board.current.x, dy: p.y - board.current.y };
    strip.setPointerCapture(ev.pointerId);
  }
});
strip.addEventListener("pointermove", (ev) => {
  if (!drag || ev.pointerId !== drag.id) return;
  const p = toCanvas(ev);
  board.moveTo(p.x - drag.dx, p.y - drag.dy, state.layout);
  requestRender();
});
const endDrag = (ev) => {
  if (drag && ev.pointerId === drag.id) drag = null;
};
strip.addEventListener("pointerup", endDrag);
strip.addEventListener("pointercancel", endDrag);
strip.addEventListener("wheel", (ev) => {
  if (!board.current) return;
  ev.preventDefault();
  board.scale(ev.deltaY < 0 ? 1.08 : 0.92);
  requestRender();
}, { passive: false });

// ---------- camera ----------

async function startCamera() {
  const res = await camera.start();
  const msg = $("camMsg");
  // AbortError means we stopped it ourselves (tab hidden), not a real failure.
  const show = !res.ok && res.error !== "AbortError";
  msg.textContent = show ? cameraMessage(res.error) : "";
  msg.classList.toggle("show", show);
  return res.ok;
}

// Full-screen shooting: the stage covers the whole screen, the whole camera
// frame is shown, and everything outside the part that gets saved is dimmed.
function fitShotFrame() {
  const stage = document.querySelector(".stage");
  const box = frameBox(video.videoWidth, video.videoHeight, stage.clientWidth, stage.clientHeight);
  const f = $("shotFrame");
  f.hidden = !box;
  if (!box) return;
  Object.assign(f.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
}

function setShooting(on) {
  document.body.classList.toggle("shooting", on);
  $("shotCount").textContent = "";
  if (on) fitShotFrame();
}

async function countdownAndShoot() {
  const cd = $("countdown");
  for (let n = state.timer; n > 0; n--) {
    cd.textContent = n;
    await sleep(1000);
  }
  cd.textContent = "";
  $("flash").classList.add("on");
  const shot = camera.grab(createCanvas(PW * 2, PH * 2), state.mirror);
  await sleep(60);
  $("flash").classList.remove("on");
  return shot;
}

function updateThumbs() {
  const box = $("thumbs");
  box.replaceChildren();
  const next = state.redoIndex >= 0 ? state.redoIndex : state.photos.findIndex((p) => !p);
  for (let i = 0; i < SHOTS; i++) {
    const d = el("div", { className: "t" });
    const p = state.photos[i];
    if (p && i !== state.redoIndex) {
      d.classList.add("done");
      const c = createCanvas(152, 114);
      c.getContext("2d").drawImage(p, 0, 0, c.width, c.height);
      d.append(c);
    } else {
      d.textContent = i + 1;
      if (i === next) d.classList.add("next");
    }
    box.append(d);
  }
  const done = state.photos.filter(Boolean).length;
  $("counter").textContent = `${done} of ${SHOTS} taken`;
}

// Changing the layout keeps the photos; stickers are pulled back inside
// the new strip if it got smaller.
function setLayout(key) {
  state.layout = makeLayout(key);
  strip.width = state.layout.W;
  strip.height = state.layout.H;
  for (const s of board.items) {
    s.x = Math.min(s.x, state.layout.W);
    s.y = Math.min(s.y, state.layout.H);
  }
  buildRedoButtons();
  draw();
}

function resetShoot() {
  state.photos = new Array(SHOTS).fill(null);
  board.clear();
  refreshStickerButtons();
  updateThumbs();
}

// Mirror is chosen in the editor: flip the photos already taken in place.
function setMirror(on) {
  if (on === state.mirror) return;
  state.mirror = on;
  state.photos = state.photos.map((p) => {
    if (!p) return p;
    const c = createCanvas(p.width, p.height);
    const g = c.getContext("2d");
    g.translate(c.width, 0);
    g.scale(-1, 1);
    g.drawImage(p, 0, 0);
    return c;
  });
  updateThumbs();
  draw();
}

function cycleTimer() {
  state.timer = TIMERS[(TIMERS.indexOf(state.timer) + 1) % TIMERS.length];
  $("timerBtn").textContent = `Timer ${state.timer}s`;
  $("timerBtn").setAttribute("aria-label", `Timer: ${state.timer} seconds, tap to change`);
}

function showView(name) {
  $("cameraView").hidden = name !== "camera";
  $("editorView").hidden = name !== "editor";
  document.body.classList.toggle("camera-open", name === "camera");
  window.scrollTo(0, 0);
  if (name === "camera") fitShotFrame();
}

function buildRedoButtons() {
  const row = $("redoRow");
  row.replaceChildren();
  for (let i = 0; i < state.layout.shots; i++) {
    const b = el("button", { type: "button", textContent: `Redo ${i + 1}` });
    b.onclick = () => retake(i);
    row.append(b);
  }
}

function setCameraControls(enabled) {
  ["startBtn", "timerBtn"].forEach((id) => ($(id).disabled = !enabled));
}

async function runSession() {
  if (state.busy) return;
  // Claim the session before any await so a double tap cannot start two.
  state.busy = true;
  if (!(await startCamera())) {
    state.busy = false;
    return;
  }
  setCameraControls(false);

  const single = state.redoIndex >= 0;
  const targets = single ? [state.redoIndex] : [...state.photos.keys()];
  if (!single) state.photos.fill(null);
  updateThumbs();

  try {
    setShooting(true);
    for (const [n, i] of targets.entries()) {
      $("shotCount").textContent = single ? `Retake ${i + 1}` : `${n + 1} of ${targets.length}`;
      state.photos[i] = await countdownAndShoot();
      if (single) state.redoIndex = -1;
      updateThumbs();
      await sleep(700);
    }
  } catch (err) {
    setShooting(false);
    toast("Camera hiccup. Tap Start to try again.");
    console.error(err);
    $("flash").classList.remove("on");
    $("countdown").textContent = "";
    state.busy = false;
    setCameraControls(true);
    updateThumbs();
    return;
  }

  setShooting(false);
  state.busy = false;
  state.redoIndex = -1;
  setCameraControls(true);
  $("startBtn").textContent = "Start";
  camera.stop();
  openEditor(!single);
}

function openEditor(reveal) {
  showView("editor");
  buildRedoButtons();
  draw();
  if (!reveal || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const w = $("wrapper");
  w.classList.remove("reveal");
  w.classList.add("cover");
  void w.offsetWidth;
  setTimeout(() => {
    w.classList.remove("cover");
    w.classList.add("reveal");
  }, 900);
}

function retake(i) {
  state.redoIndex = i;
  selectSticker(-1);
  updateThumbs();
  showView("camera");
  $("startBtn").textContent = `Retake shot ${i + 1}`;
  startCamera();
}

// ---------- download / share ----------

// The PNG is encoded ahead of time on a hidden canvas, shortly after the last
// edit. iOS Safari only allows navigator.share() close to the tap, so the
// Share button needs a ready blob instead of waiting on toBlob() first.
const exportCanvas = createCanvas(1, 1);
let exportVersion = 0;
let ready = null; // { version, blob }
let prepTimer = 0;

function invalidateExport() {
  exportVersion++;
  clearTimeout(prepTimer);
  if ($("editorView").hidden) return;
  prepTimer = setTimeout(() => exportBlob().catch(() => {}), 400);
}

function exportBlob() {
  if (ready && ready.version === exportVersion) return Promise.resolve(ready.blob);
  const version = exportVersion;
  const doc = currentDoc();
  const L = doc.layout;
  if (exportCanvas.width !== L.W || exportCanvas.height !== L.H) {
    exportCanvas.width = L.W;
    exportCanvas.height = L.H;
  }
  renderer.render(exportCanvas.getContext("2d"), doc, { selected: -1, exporting: true });
  return new Promise((resolve, reject) =>
    exportCanvas.toBlob((blob) => {
      if (!blob) return reject(new Error("Could not encode the image"));
      if (version === exportVersion) ready = { version, blob };
      resolve(blob);
    }, "image/png"),
  );
}

// Returns true when the file went to downloads, false when the
// press-and-hold picture was shown instead.
function saveBlob(blob) {
  if (isInAppBrowser(navigator.userAgent)) {
    showSavePic(blob);
    return false;
  }
  downloadBlob(blob, fileName());
  toast("Saved to your downloads");
  return true;
}

// In-app browsers drop downloads, but they still let people press and hold
// an image to save it. A data URL is used because some of these browsers
// won't save an image that points at a blob: URL.
function showSavePic(blob) {
  const reader = new FileReader();
  reader.onload = () => {
    $("savePicImg").src = reader.result;
    $("savePic").hidden = false;
    $("savePicClose").focus();
  };
  reader.onerror = () => toast("Couldn't make the image. Try a smaller layout or reload.");
  reader.readAsDataURL(blob);
}

function hideSavePic() {
  $("savePic").hidden = true;
  $("savePicImg").removeAttribute("src");
}

async function download() {
  try {
    saveBlob(await exportBlob());
  } catch {
    toast("Couldn't make the image. Try a smaller layout or reload.");
  }
}

async function share() {
  let blob;
  try {
    blob = await exportBlob();
  } catch {
    toast("Couldn't make the image. Try a smaller layout or reload.");
    return;
  }
  const result = await shareBlob(blob, fileName(), navigator);
  if (result === "unsupported" || result === "failed") {
    if (saveBlob(blob)) toast("Sharing didn't work here, so it was downloaded instead");
  }
}

// ---------- wiring ----------

function wire() {
  ["patternSel", "bgColor", "accentColor", "textColor"].forEach((id) => $(id).addEventListener("input", onThemeEdit));
  $("cornerSel").onchange = (e) => { state.corner = +e.target.value; requestRender(); };
  $("edgeSel").onchange = (e) => { state.edge = e.target.value; requestRender(); };

  $("stickers").append(...STICKERS.map((emoji) => {
    const b = el("button", { type: "button", textContent: emoji, title: "Add sticker" });
    b.onclick = () => addSticker(emoji);
    return b;
  }));
  $("addEmoji").onclick = () => {
    const v = $("customEmoji").value.trim();
    if (!v) return;
    addSticker(v);
    $("customEmoji").value = "";
  };
  $("customEmoji").addEventListener("keydown", (e) => { if (e.key === "Enter") $("addEmoji").click(); });
  $("savePicClose").onclick = hideSavePic;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("savePic").hidden) hideSavePic(); });
  $("stSmaller").onclick = stickerAction(() => board.scale(0.85));
  $("stBigger").onclick = stickerAction(() => board.scale(1.18));
  $("stRotate").onclick = stickerAction(() => board.rotate(Math.PI / 12));
  $("stFront").onclick = stickerAction(() => board.toFront());
  $("stRemove").onclick = stickerAction(() => board.remove());

  $("caption").addEventListener("input", requestRender);
  $("fontSel").addEventListener("change", () => {
    document.fonts.load(FONTS[$("fontSel").value].main).then(requestRender);
    requestRender();
  });
  $("line2Sel").addEventListener("change", () => {
    $("line2Text").hidden = $("line2Sel").value !== "custom";
    requestRender();
  });
  $("line2Text").addEventListener("input", requestRender);
  $("layoutSel").addEventListener("change", (e) => setLayout(e.target.value));
  $("mirror").addEventListener("change", (e) => setMirror(e.target.checked));
  $("timerBtn").onclick = cycleTimer;
  $("startBtn").onclick = runSession;
  // Turning the phone or the camera changing size moves the saved box.
  const refit = () => !$("cameraView").hidden && fitShotFrame();
  window.addEventListener("resize", refit);
  video.addEventListener("resize", refit);
  video.addEventListener("loadedmetadata", refit);

  $("saveBtn").onclick = download;
  $("shareBtn").onclick = share;
  $("shareBtn").hidden = !canShareFiles(navigator);
  $("restartBtn").onclick = () => {
    if (!confirm("Start over? This clears your photos and stickers.")) return;
    state.redoIndex = -1;
    resetShoot();
    showView("camera");
    startCamera();
  };

  $("gift").onclick = () => {
    $("gift").disabled = true;
    $("gift").classList.add("open");
    // Ask for the camera inside the tap itself: some iOS builds refuse
    // video.play() once the gesture is over.
    startCamera();
    setTimeout(() => {
      $("introView").classList.add("leaving");
      $("app").hidden = false;
    }, 650);
    setTimeout(() => ($("introView").hidden = true), 1300);
  };

  // Free the camera if the tab is hidden between sessions.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && !state.busy) camera.stop();
    else if (!document.hidden && !$("cameraView").hidden && !$("app").hidden) startCamera();
  });
}

function introSnow() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = $("snow");
  const count = matchMedia("(max-width: 600px)").matches ? 30 : 60;
  for (let i = 0; i < count; i++) {
    const f = el("i");
    const size = 3 + Math.random() * 5;
    f.style.left = Math.random() * 100 + "%";
    f.style.width = f.style.height = size + "px";
    f.style.opacity = 0.4 + Math.random() * 0.6;
    f.style.setProperty("--drift", Math.random() * 80 - 40 + "px");
    f.style.animationDuration = 6 + Math.random() * 8 + "s";
    f.style.animationDelay = -Math.random() * 14 + "s";
    box.append(f);
  }
}

// Messenger, Facebook and Instagram browsers stay upright and drop
// downloads, so reopen the page in the phone's real browser.
function offerRealBrowser() {
  if (!isInAppBrowser(navigator.userAgent)) return;
  const url = externalBrowserUrl(location.href, navigator.userAgent);
  if (url) $("openOutLink").href = url;
  else $("openOutLink").hidden = true;
  document.querySelector(".cam-tip").textContent =
    "Group photo? Tap ⋯ and pick Open in browser, then turn your phone sideways.";
  $("openOutStay").onclick = () => ($("openOut").hidden = true);
  if (!url) {
    $("openOut").hidden = false;
    return;
  }
  // Try to jump to the real browser straight away. Some versions of these
  // apps block a jump nobody tapped for, so the screen with the button
  // shows a moment later as the fallback.
  location.href = url;
  setTimeout(() => ($("openOut").hidden = false), 1500);
}

// ---------- boot ----------

fillSelect("layoutSel", Object.entries(LAYOUTS));
fillSelect("patternSel", Object.entries(PATTERNS));
fillSelect("fontSel", Object.entries(FONTS));
wire();
introSnow();
applyPreset("tree");
buildFilters();
strip.width = state.layout.W;
strip.height = state.layout.H;
resetShoot();
video.classList.add("mirrored");
showView("camera");
setupTabs();
document.fonts.ready.then(requestRender);
offerRealBrowser();

// Exposed for the screenshot harness and for poking around in devtools.
window.photobooth = { state, board, draw, setLayout, applyPreset, buildFilters, openEditor, exportBlob };
