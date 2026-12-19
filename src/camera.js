// Webcam wrapper. mediaDevices is injected so it can be faked in tests.

// 16:9 asks for the wide view, so the saved 4:3 box has camera picture
// around it both upright and sideways.
const CONSTRAINTS = {
  video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: false,
};

// Centered 4:3 crop of a vw x vh frame.
export function cropTo43(vw, vh) {
  let sw = vw;
  let sh = Math.round((vw * 3) / 4);
  if (sh > vh) {
    sh = vh;
    sw = Math.round((vh * 4) / 3);
  }
  return { sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh };
}

// Where the saved 4:3 crop lands on screen when the whole vw x vh frame is
// shown "contain" style inside a W x H box. Used for the bright box in
// full-screen shooting, so what is lit up is exactly what gets saved.
export function frameBox(vw, vh, W, H) {
  if (!vw || !vh || !W || !H) return null;
  const s = Math.min(W / vw, H / vh);
  const { sw, sh } = cropTo43(vw, vh);
  const w = sw * s;
  const h = sh * s;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

export function cameraMessage(errorName) {
  switch (errorName) {
    case "NotAllowedError":
      return "Camera access was blocked. Allow it in your browser settings, then reload.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera found on this device.";
    case "NotReadableError":
      return "The camera is busy in another app. Close it and reload.";
    case "NotSupportedError":
      return "This browser can't open the camera here. Use a recent browser over https.";
    default:
      return `Camera not available (${errorName}). Reload and try again.`;
  }
}

export class Camera {
  constructor(video, mediaDevices) {
    this.video = video;
    this.media = mediaDevices;
    this.stream = null;
    this.pending = null;
    // Bumped by stop(). A start() that finishes after a stop() sees a newer
    // generation and drops the stream it got instead of keeping it alive.
    this.generation = 0;
  }

  // Phones end tracks on screen lock or app switch while the stream object
  // stays around, so "active" means at least one track is still live.
  get active() {
    if (!this.stream) return false;
    return this.stream.getTracks().some((t) => t.readyState === undefined || t.readyState === "live");
  }

  // Resolves { ok: true } or { ok: false, error: "<DOMException name>" }.
  // Safe to call repeatedly: a running start is shared, a live stream reused.
  start() {
    if (this.active) return Promise.resolve({ ok: true });
    if (this.pending) return this.pending;
    if (this.stream) this.stop(); // dead tracks, start fresh
    if (!this.media || typeof this.media.getUserMedia !== "function") {
      return Promise.resolve({ ok: false, error: "NotSupportedError" });
    }
    const gen = this.generation;
    this.pending = (async () => {
      let stream = null;
      try {
        stream = await this.media.getUserMedia(CONSTRAINTS);
        if (gen !== this.generation) {
          stream.getTracks().forEach((t) => t.stop());
          return { ok: false, error: "AbortError" };
        }
        this.stream = stream;
        this.video.srcObject = stream;
        await this.video.play();
        if (gen !== this.generation) return { ok: false, error: "AbortError" };
        return { ok: true };
      } catch (err) {
        if (gen !== this.generation) {
          if (stream) stream.getTracks().forEach((t) => t.stop());
          return { ok: false, error: "AbortError" };
        }
        this.stop();
        return { ok: false, error: (err && err.name) || "Error" };
      } finally {
        this.pending = null;
      }
    })();
    return this.pending;
  }

  stop() {
    this.generation++;
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }

  // Draws the current frame, cropped to 4:3, into `canvas`.
  grab(canvas, mirror = false) {
    if (!this.video.videoWidth || !this.video.videoHeight) {
      throw new Error("Camera has no frame yet");
    }
    const { sx, sy, sw, sh } = cropTo43(this.video.videoWidth, this.video.videoHeight);
    const g = canvas.getContext("2d");
    if (mirror) {
      g.translate(canvas.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(this.video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
}
