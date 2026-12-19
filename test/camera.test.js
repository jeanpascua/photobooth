import { test } from "node:test";
import assert from "node:assert/strict";
import { Camera, cropTo43, frameBox, cameraMessage } from "../src/camera.js";
import { fakeCanvas, callsNamed } from "./helpers/fake-canvas.js";

test("cropTo43 on wide, tall and exact frames", () => {
  assert.deepEqual(cropTo43(1920, 1080), { sx: 240, sy: 0, sw: 1440, sh: 1080 });
  assert.deepEqual(cropTo43(720, 1280), { sx: 0, sy: 370, sw: 720, sh: 540 });
  assert.deepEqual(cropTo43(640, 480), { sx: 0, sy: 0, sw: 640, sh: 480 });
});

function fakeVideo() {
  return { srcObject: null, videoWidth: 1280, videoHeight: 720, play: async () => {} };
}
function fakeStream() {
  const tracks = [{ stopped: false, stop() { this.stopped = true; } }];
  return { tracks, getTracks: () => tracks };
}

test("start succeeds and reuses the stream", async () => {
  let calls = 0;
  const stream = fakeStream();
  const cam = new Camera(fakeVideo(), { getUserMedia: async () => { calls++; return stream; } });
  const [a, b] = await Promise.all([cam.start(), cam.start()]);
  assert.deepEqual([a, b], [{ ok: true }, { ok: true }]);
  await cam.start();
  assert.equal(calls, 1);
  assert.ok(cam.active);
  cam.stop();
  assert.ok(stream.tracks[0].stopped);
  assert.equal(cam.video.srcObject, null);
});

test("start reports the error name when access is denied", async () => {
  const err = Object.assign(new Error("no"), { name: "NotAllowedError" });
  const cam = new Camera(fakeVideo(), { getUserMedia: async () => { throw err; } });
  assert.deepEqual(await cam.start(), { ok: false, error: "NotAllowedError" });
  assert.ok(!cam.active);
});

test("start without mediaDevices (http, old browser)", async () => {
  const cam = new Camera(fakeVideo(), undefined);
  assert.deepEqual(await cam.start(), { ok: false, error: "NotSupportedError" });
});

test("cameraMessage gives readable text for every case", () => {
  for (const name of ["NotAllowedError", "NotFoundError", "NotReadableError", "NotSupportedError", "Weird"]) {
    const msg = cameraMessage(name);
    assert.ok(msg.length > 10);
  }
  assert.match(cameraMessage("Weird"), /Weird/);
});

test("grab crops to 4:3 and mirrors when asked", () => {
  const cam = new Camera(fakeVideo(), {});
  const c = fakeCanvas(1056, 792);
  cam.grab(c, true);
  assert.deepEqual(callsNamed(c, "scale")[0], ["scale", -1, 1]);
  const [, src, sx, sy, sw, sh, dx, dy, dw, dh] = callsNamed(c, "drawImage")[0];
  assert.equal(src, cam.video);
  assert.deepEqual([sx, sy, sw, sh, dx, dy, dw, dh], [160, 0, 960, 720, 0, 0, 1056, 792]);

  const plain = fakeCanvas(1056, 792);
  cam.grab(plain, false);
  assert.equal(callsNamed(plain, "scale").length, 0);
});

test("grab refuses to capture before the video has a frame", () => {
  const video = { ...fakeVideo(), videoWidth: 0, videoHeight: 0 };
  const cam = new Camera(video, {});
  const c = fakeCanvas(1056, 792);
  assert.throws(() => cam.grab(c), /no frame/);
  assert.equal(callsNamed(c, "drawImage").length, 0);
});

test("start re-acquires when the old tracks ended (screen lock, app switch)", async () => {
  let calls = 0;
  const streams = [];
  const media = { getUserMedia: async () => { calls++; const s = fakeStream(); streams.push(s); return s; } };
  const cam = new Camera(fakeVideo(), media);
  await cam.start();
  streams[0].tracks[0].readyState = "ended";
  assert.equal(cam.active, false);
  const res = await cam.start();
  assert.equal(res.ok, true);
  assert.equal(calls, 2);
  assert.equal(cam.stream, streams[1]);
});

test("stop during a pending start drops the late stream", async () => {
  let resolve;
  const late = fakeStream();
  const media = { getUserMedia: () => new Promise((r) => (resolve = r)) };
  const video = fakeVideo();
  const cam = new Camera(video, media);
  const pending = cam.start();
  cam.stop();
  resolve(late);
  const res = await pending;
  assert.deepEqual(res, { ok: false, error: "AbortError" });
  assert.equal(late.tracks[0].stopped, true, "late tracks must be stopped");
  assert.equal(cam.stream, null);
  assert.equal(video.srcObject, null);
});

test("frameBox: upright phone frame, sideways frame, no video yet", () => {
  // 720x960 camera on a 390x844 screen: frame shown 390x520, saved box 390x292.5
  assert.deepEqual(frameBox(720, 960, 390, 844), { x: 0, y: 275.75, w: 390, h: 292.5 });
  // 4:3 camera on a 16:9 laptop: box is the whole shown frame
  assert.deepEqual(frameBox(1280, 960, 1600, 900), { x: 200, y: 0, w: 1200, h: 900 });
  assert.equal(frameBox(0, 0, 390, 844), null);
});
