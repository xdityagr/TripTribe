// Appearance: follow the phone (System), or always Light or Dark. The choice is kept in
// localStorage "tt.theme" (missing = System); <html data-theme="light|dark"> is what shows.
// index.html runs a copy of resolve() before the first paint and follows the phone's setting
// live while the choice is System; theme.test.js checks the copy agrees with this file.

export const THEME_KEY = "tt.theme";
export const CHOICES = ["system", "light", "dark"];
// The browser bar's colour per theme: the page colour (--tt-surface in tokens.css).
export const THEME_COLOR = { light: "#ffffff", dark: "#141312" };
const DARK = "(prefers-color-scheme: dark)";

export const normalize = (choice) => (CHOICES.includes(choice) ? choice : "system");

// "light" | "dark" for a choice and whether the phone is set to dark.
export const resolve = (choice, systemDark) => {
  const c = normalize(choice);
  return c === "system" ? (systemDark ? "dark" : "light") : c;
};

export function readChoice(storage = globalThis.localStorage) {
  try {
    return normalize(storage?.getItem(THEME_KEY));
  } catch {
    return "system"; // storage can be missing or blocked
  }
}

export function writeChoice(choice, storage = globalThis.localStorage) {
  const c = normalize(choice);
  try {
    if (c === "system") storage?.removeItem(THEME_KEY);
    else storage?.setItem(THEME_KEY, c);
  } catch {}
  return c;
}

// Show a choice now: data-theme on <html> and the browser bar's colour. Returns the theme.
export function applyTheme(choice, win = globalThis.window) {
  const theme = resolve(choice, !!win.matchMedia?.(DARK).matches);
  const doc = win.document;
  doc.documentElement.setAttribute("data-theme", theme);
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  return theme;
}

// Save and show a choice (the Appearance setting).
export const setChoice = (choice, win = globalThis.window) => applyTheme(writeChoice(choice, win.localStorage), win);

export const currentTheme = (doc = globalThis.document) =>
  doc?.documentElement?.getAttribute("data-theme") === "dark" ? "dark" : "light";

// Calls back with "light" | "dark" whenever the theme showing changes. Returns an unsubscribe.
export function onThemeChange(callback, doc = globalThis.document) {
  const watch = new MutationObserver(() => callback(currentTheme(doc)));
  watch.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => watch.disconnect();
}
