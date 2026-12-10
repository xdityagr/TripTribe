import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import {
  CHOICES, THEME_COLOR, THEME_KEY, applyTheme, currentTheme, normalize, readChoice, resolve, setChoice, writeChoice,
} from "./theme.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

const memory = (initial = {}) => {
  const items = { ...initial };
  return {
    items,
    getItem: (k) => (k in items ? items[k] : null),
    setItem: (k, v) => (items[k] = String(v)),
    removeItem: (k) => delete items[k],
  };
};

// Just enough of a browser for theme.js and the inline script in index.html.
const browser = ({ stored = null, dark = false } = {}) => {
  const attrs = {};
  const meta = { content: "#ffffff", setAttribute: (k, v) => (meta[k] = v) };
  const listeners = {};
  const query = { matches: dark, addEventListener: (type, f) => (listeners["mq:" + type] = f) };
  const win = {
    localStorage: memory(stored === null ? {} : { [THEME_KEY]: stored }),
    matchMedia: (q) => (q === "(prefers-color-scheme: dark)" ? query : { matches: false }),
    addEventListener: (type, f) => (listeners[type] = f),
    document: {
      documentElement: { setAttribute: (k, v) => (attrs[k] = v), getAttribute: (k) => attrs[k] ?? null },
      querySelector: (sel) => (sel === 'meta[name="theme-color"]' ? meta : null),
    },
  };
  win.window = win;
  return { win, attrs, meta, query, listeners };
};

test("resolve: System follows the phone, Light and Dark don't", () => {
  assert.equal(resolve("system", false), "light");
  assert.equal(resolve("system", true), "dark");
  for (const phone of [false, true]) {
    assert.equal(resolve("light", phone), "light");
    assert.equal(resolve("dark", phone), "dark");
    assert.equal(resolve(undefined, phone), phone ? "dark" : "light"); // missing = System
    assert.equal(resolve("sepia", phone), phone ? "dark" : "light");
  }
  assert.deepEqual(CHOICES, ["system", "light", "dark"]);
  assert.equal(normalize(null), "system");
});

test("the choice is kept in localStorage tt.theme; System removes it", () => {
  const s = memory();
  assert.equal(readChoice(s), "system");
  assert.equal(writeChoice("dark", s), "dark");
  assert.equal(s.items["tt.theme"], "dark");
  assert.equal(readChoice(s), "dark");
  writeChoice("system", s);
  assert.equal("tt.theme" in s.items, false);
  assert.equal(readChoice(memory({ "tt.theme": "nonsense" })), "system");
});

test("blocked or missing storage counts as System and never throws", () => {
  const blocked = { getItem() { throw Error("denied"); }, setItem() { throw Error("denied"); }, removeItem() {} };
  assert.equal(readChoice(blocked), "system");
  assert.equal(writeChoice("light", blocked), "light");
  assert.equal(readChoice(undefined), "system");
});

test("applyTheme sets data-theme and the browser bar colour", () => {
  const b = browser({ dark: true });
  assert.equal(applyTheme("system", b.win), "dark");
  assert.equal(b.attrs["data-theme"], "dark");
  assert.equal(b.meta.content, THEME_COLOR.dark);
  assert.equal(currentTheme(b.win.document), "dark");
  assert.equal(setChoice("light", b.win), "light");
  assert.equal(b.attrs["data-theme"], "light");
  assert.equal(b.meta.content, THEME_COLOR.light);
  assert.equal(b.win.localStorage.items["tt.theme"], "light");
});

const inline = (() => {
  const html = read("../../public/index.html");
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("tt.theme"));
  assert.ok(script, "index.html has an inline theme script");
  return script;
})();
const runInline = (b) => vm.runInNewContext(inline, { window: b.win, document: b.win.document, localStorage: b.win.localStorage,
  matchMedia: b.win.matchMedia });

test("index.html's pre-paint script agrees with resolve() for every stored choice", () => {
  for (const stored of [null, "system", "light", "dark", "junk"]) {
    for (const dark of [false, true]) {
      const b = browser({ stored, dark });
      runInline(b);
      const want = resolve(stored, dark);
      assert.equal(b.attrs["data-theme"], want, `stored=${stored} dark=${dark}`);
      assert.equal(b.meta.content, THEME_COLOR[want], `bar colour for stored=${stored} dark=${dark}`);
    }
  }
});

test("index.html follows the phone live while the choice is System, and not otherwise", () => {
  const b = browser({ dark: false });
  runInline(b);
  assert.equal(b.attrs["data-theme"], "light");
  b.query.matches = true;
  b.listeners["mq:change"]();
  assert.equal(b.attrs["data-theme"], "dark");
  b.win.localStorage.setItem("tt.theme", "light"); // chosen in Settings
  b.query.matches = false;
  b.listeners["mq:change"]();
  b.query.matches = true;
  b.listeners["mq:change"]();
  assert.equal(b.attrs["data-theme"], "light");
  b.win.localStorage.setItem("tt.theme", "dark"); // another tab chose Dark
  b.listeners.storage({ key: "tt.theme" });
  assert.equal(b.attrs["data-theme"], "dark");
});

// tokens.css: the light :root block and the :root[data-theme="dark"] block.
const tokens = (() => {
  const css = read("../../public/tt/tokens.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const block = (selector) => {
    const at = css.indexOf(selector + " {");
    assert.ok(at >= 0, selector + " block");
    const body = css.slice(at, css.indexOf("\n}", at));
    return Object.fromEntries([...body.matchAll(/(--tt-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]));
  };
  return { light: block(":root"), dark: block(':root[data-theme="dark"]') };
})();
const isColour = (v) => /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|^\d+, \d+, \d+$/i.test(v);

test("every colour token has a dark value (tokens on photos excepted)", () => {
  const colours = Object.entries(tokens.light).filter(([name, v]) => isColour(v) && !name.includes("photo"));
  assert.ok(colours.length > 20);
  const missing = colours.map(([name]) => name).filter((name) => !(name in tokens.dark));
  assert.deepEqual(missing, []);
});

test("the dark block only re-colours tokens the light block defines", () => {
  const unknown = Object.keys(tokens.dark).filter((name) => !(name in tokens.light));
  assert.deepEqual(unknown, []);
});

test("the browser bar colour is the page colour in both themes", () => {
  assert.equal(tokens.light["--tt-surface"], THEME_COLOR.light);
  assert.equal(tokens.dark["--tt-surface"], THEME_COLOR.dark);
  assert.ok(inline.includes(`"${THEME_COLOR.dark}"`) && inline.includes(`"${THEME_COLOR.light}"`));
});

// WCAG relative luminance and contrast ratio.
const channel = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("dark text tokens pass WCAG AA on every dark surface", () => {
  const d = tokens.dark;
  for (const text of ["--tt-ink", "--tt-ink-2", "--tt-mute", "--tt-coral-text", "--tt-green-text"]) {
    for (const bg of ["--tt-surface", "--tt-card", "--tt-surface-2", "--tt-fill"]) {
      const ratio = contrast(d[text], d[bg]);
      assert.ok(ratio >= 4.5, `${text} on ${bg}: ${ratio.toFixed(2)}`);
    }
  }
  assert.ok(contrast(d["--tt-on-ink"], d["--tt-ink"]) >= 7, "text on a light pill");
});
