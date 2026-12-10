// Share sheet with a copy-to-clipboard fallback. `nav` is injectable for tests.
// Resolves to "shared", "copied", "cancelled" or "failed".
export async function shareOrCopy({ title, text, url }, nav = globalThis.navigator) {
  const payload = Object.fromEntries(Object.entries({ title, text, url }).filter(([, v]) => v));
  if (nav?.share && (!nav.canShare || nav.canShare(payload))) {
    try {
      await nav.share(payload);
      return "shared";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelled";
    }
  }
  return (await copyText([text, url].filter(Boolean).join("\n"), nav)) ? "copied" : "failed";
}

export async function copyText(text, nav = globalThis.navigator) {
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch {}
  // Older browsers: a throwaway textarea and execCommand.
  try {
    const doc = globalThis.document;
    if (!doc) return false;
    const area = doc.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    doc.body.appendChild(area);
    area.select();
    const ok = doc.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
