import { test } from "node:test";
import assert from "node:assert/strict";
import { fileName, canShareFiles, shareBlob, downloadBlob, isInAppBrowser, externalBrowserUrl } from "../src/share.js";

const png = () => new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });

test("fileName uses the local date, zero padded", () => {
  assert.equal(fileName(new Date(2026, 0, 5, 23, 59)), "photobooth-2026-01-05.png");
  assert.equal(fileName(new Date(2026, 11, 24)), "photobooth-2026-12-24.png");
});

test("canShareFiles", () => {
  assert.equal(canShareFiles(undefined), false);
  assert.equal(canShareFiles({}), false);
  assert.equal(canShareFiles({ canShare: () => true }), true);
  assert.equal(canShareFiles({ canShare: () => { throw new Error("x"); } }), false);
});

test("shareBlob: shared", async () => {
  let got;
  const nav = { canShare: () => true, share: async (data) => { got = data; } };
  assert.equal(await shareBlob(png(), "a.png", nav), "shared");
  assert.equal(got.files[0].name, "a.png");
  assert.equal(got.files[0].type, "image/png");
});

test("shareBlob: user closed the sheet", async () => {
  const nav = { canShare: () => true, share: async () => { throw Object.assign(new Error(), { name: "AbortError" }); } };
  assert.equal(await shareBlob(png(), "a.png", nav), "cancelled");
});

test("shareBlob: other errors", async () => {
  const nav = { canShare: () => true, share: async () => { throw Object.assign(new Error(), { name: "NotAllowedError" }); } };
  assert.equal(await shareBlob(png(), "a.png", nav), "failed");
});

test("shareBlob: unsupported", async () => {
  assert.equal(await shareBlob(png(), "a.png", {}), "unsupported");
  assert.equal(await shareBlob(png(), "a.png", { canShare: () => false }), "unsupported");
});

test("downloadBlob clicks a link with the file name", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const clicked = [];
  const revoked = [];
  const doc = {
    body: { append() {} },
    createElement: () => ({ click() { clicked.push(this.download); }, remove() {} }),
  };
  const urls = { createObjectURL: () => "blob:1", revokeObjectURL: (u) => revoked.push(u) };
  downloadBlob(png(), "strip.png", doc, urls);
  assert.deepEqual(clicked, ["strip.png"]);
  t.mock.timers.tick(30000);
  assert.deepEqual(revoked, [], "URL must survive a slow tap on the save prompt");
  t.mock.timers.tick(30000);
  assert.deepEqual(revoked, ["blob:1"]);
});

test("isInAppBrowser spots Messenger, Facebook and Instagram", () => {
  const messengerAndroid = "Mozilla/5.0 (Linux; Android 14; SM-S931W) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/489.0.0.45.109;]";
  const messengerIos = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerLiteForiOS;FBAV/489.0;]";
  const instagram = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109";
  const chrome = "Mozilla/5.0 (Linux; Android 14; SM-S931W) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
  const safari = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  assert.equal(isInAppBrowser(messengerAndroid), true);
  assert.equal(isInAppBrowser(messengerIos), true);
  assert.equal(isInAppBrowser(instagram), true);
  assert.equal(isInAppBrowser(chrome), false);
  assert.equal(isInAppBrowser(safari), false);
  assert.equal(isInAppBrowser(), false);
});

test("externalBrowserUrl builds an Android intent link or an iPhone Safari link", () => {
  const href = "https://jeanpascua.github.io/photobooth/?a=1";
  assert.equal(
    externalBrowserUrl(href, "Mozilla/5.0 (Linux; Android 14) [FB_IAB/Orca-Android;FBAV/489.0;]"),
    "intent://jeanpascua.github.io/photobooth/?a=1#Intent;scheme=https;action=android.intent.action.VIEW;end",
  );
  assert.equal(
    externalBrowserUrl(href, "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) [FBAN/MessengerLiteForiOS;]"),
    "x-safari-https://jeanpascua.github.io/photobooth/?a=1",
  );
  assert.equal(externalBrowserUrl(href, "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0"), null);
  assert.equal(externalBrowserUrl("http://localhost:8000/", "Android"), null);
});
