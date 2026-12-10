// Photos that take a moment fade in instead of flashing in; ones the browser already has show at
// once. One watcher for the whole app: <img>s are hidden until they load, then fade (opacity, on
// the compositor); inline background photos get a veil in their slot's own colour that fades off.

const FADE = { duration: 320, easing: "ease-out" };
const WAIT = "tt-img-wait";

export function firstUrl(bg) {
  const m = /url\(\s*(['"]?)(.*?)\1\s*\)/.exec(bg || "");
  return m ? m[2] : null;
}

export function veil(bg) {
  return `linear-gradient(var(--tt-photo-veil), var(--tt-photo-veil)), ${bg}`;
}

export function isClear(colour) {
  if (!colour || colour === "transparent") return true;
  const m = /rgba?\(([^)]+)\)/.exec(colour);
  if (!m) return false;
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  return parts.length === 4 && parseFloat(parts[3]) === 0;
}

// Google's own map images are left alone; our pins inside the map are not.
const google = (el) => el.closest(".gm-style") && !el.closest("[class^='tt-'], [class*=' tt-']");

function image(el) {
  if (el.dataset.ttFading || google(el)) return;
  if (!el.getAttribute("src") && !el.getAttribute("srcset")) return;
  if (el.complete && el.naturalWidth > 0) return; // already here
  el.dataset.ttFading = "1";
  el.classList.add(WAIT);
  const done = () => {
    el.removeEventListener("load", done);
    el.removeEventListener("error", done);
    delete el.dataset.ttFading;
    el.classList.remove(WAIT);
    el.animate([{ opacity: 0 }, {}], FADE);
  };
  el.addEventListener("load", done);
  el.addEventListener("error", done);
}

function background(el) {
  const inline = el.style.backgroundImage;
  const url = firstUrl(inline);
  if (!url || el.dataset.ttVeiled) return;
  const probe = new Image();
  probe.src = url;
  if (probe.complete && probe.naturalWidth > 0) return; // already here
  const under = getComputedStyle(el).backgroundColor;
  el.dataset.ttVeiled = "1";
  el.style.setProperty("--tt-photo-under", isClear(under) ? "var(--tt-surface-2)" : under);
  el.style.backgroundImage = veil(inline);
  const veiled = el.style.backgroundImage;
  probe.onload = probe.onerror = () => {
    probe.onload = probe.onerror = null;
    // held at 0 until the veil is gone, so the cover never springs back for a frame
    const run = el.animate([{ "--tt-photo-cover": 1 }, { "--tt-photo-cover": 0 }], { ...FADE, fill: "forwards" });
    run.onfinish = () => {
      if (el.style.backgroundImage === veiled) el.style.backgroundImage = inline;
      el.style.removeProperty("--tt-photo-under");
      delete el.dataset.ttVeiled;
      run.cancel();
    };
  };
}

function look(node) {
  if (node.nodeType !== 1) return;
  if (node.tagName === "IMG") image(node);
  else if (node.style?.backgroundImage) background(node);
  node.querySelectorAll?.("img, [style*='url(']").forEach((el) => (el.tagName === "IMG" ? image(el) : background(el)));
}

export function fadeInPhotos(root = document.body) {
  if (!root || typeof MutationObserver === "undefined") return;
  look(root);
  new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === "attributes") image(c.target);
      else c.addedNodes.forEach(look);
    }
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
}
