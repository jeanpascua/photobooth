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

// A link that asks the phone to open `href` in its real browser, or null
// when there is no known way. Android takes an intent:// link with no
// package, so the default browser opens it. iPhones take x-safari-https://,
// which opens Safari; Meta sometimes blocks it, so the page keeps a
// manual fallback tip.
export function externalBrowserUrl(href, ua = "") {
  if (!/^https:\/\//.test(href)) return null;
  // Drop any #fragment: the intent format uses # for its own fields.
  const rest = href.slice("https://".length).split("#")[0];
  if (/Android/i.test(ua)) return `intent://${rest}#Intent;scheme=https;action=android.intent.action.VIEW;end`;
  if (/iPhone|iPad|iPod/i.test(ua)) return `x-safari-https://${rest}`;
  return null;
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
