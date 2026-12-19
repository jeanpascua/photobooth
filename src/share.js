// Saving and sharing the finished PNG. Browser objects are passed in so
// every path can be tested with fakes.

// Local date, so a strip made at 11pm isn't named after tomorrow.
export function fileName(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `photobooth-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.png`;
}

// Messenger, Facebook and Instagram open links in their own small browser.
// It ignores <a download>, so the app shows the picture to press and hold
// instead. They mark themselves in the user agent.
export function isInAppBrowser(ua = "") {
  return /FBAN|FBAV|FB_IAB|FBIOS|Messenger|Instagram/i.test(ua);
}

export function canShareFiles(nav) {
  try {
    const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
    return !!(nav && nav.canShare && nav.canShare({ files: [probe] }));
  } catch {
    return false;
  }
}

// Resolves "shared", "cancelled", "unsupported" or "failed".
export async function shareBlob(blob, name, nav) {
  const file = new File([blob], name, { type: blob.type || "image/png" });
  if (!(nav && nav.canShare && nav.canShare({ files: [file] }))) return "unsupported";
  try {
    await nav.share({ files: [file], title: "Photobooth strip" });
    return "shared";
  } catch (err) {
    return err && err.name === "AbortError" ? "cancelled" : "failed";
  }
}

export function downloadBlob(blob, name, doc = document, urls = URL) {
  const url = urls.createObjectURL(blob);
  const a = doc.createElement("a");
  a.href = url;
  a.download = name;
  doc.body.append(a);
  a.click();
  a.remove();
  // iOS Safari asks before saving, so keep the URL alive long enough for a
  // slow tap on its prompt.
  setTimeout(() => urls.revokeObjectURL(url), 60000);
}
