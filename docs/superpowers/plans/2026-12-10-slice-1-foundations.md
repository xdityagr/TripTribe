# Slice 1: Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the new design system's base so every later slice uses it. That means fonts, tokens, the icon sprite, motion, base controls, the custom calendar, sheet, toast, photo melt, the liquid-glass navbar, screen transitions and a web manifest, all running in the existing app beside the old screens.

**Architecture:**
- New UI code lives in `web/src/kit/`. Pure logic sits in `.js` modules tested with `node:test`; components are `.jsx`.
- New styles live in `web/public/tt/*.css`, pulled in by one `web/public/tt.css`.
- The three old stylesheets are wrapped in a CSS cascade layer (`web/public/legacy.css`), so unlayered new styles always win without specificity fights. Old screens look exactly as before.
- A `#kit` route shows every component. `tools/ui_check.py` drives Playwright against a throwaway server to check behaviour and take screenshots.

**Tech Stack:** React 18.3.1, esbuild via `build.cjs`, `motion` 15.0.2 (`motion/react`), Fontsource packages for the fonts, FastAPI static serving, Python `unittest`, `node:test` (Node 24), Python Playwright and Pillow.

**Spec:** `docs/superpowers/specs/2026-12-10-design-overhaul-design.md`. Visual reference: `docs/superpowers/specs/2026-12-10-design-overhaul/{home,plan,trip}.html`. Their CSS is the visual spec, with every selector prefixed `.p3`.

This is plan 1 of the 11 slices in spec section 12. Each later slice gets its own plan.

## Global Constraints

**From the spec, verbatim:**
- "multiply mockup pixel sizes by 1.3: mockup 12px body text becomes about 15.5px. Gutters are 16px in the mockup (about 20px real)."
- Colours: ink `#121317`, ink-2 `#4d5260`, mute `#8f95a1`, line `#e3e5e9`, coral `#ff6a3d`, coral-text `#e2552a`, open-green `#2e9c6a` / `#1f7a52`, surface `#ffffff`, surface-2 `#f4f5f7`.
- "Plus Jakarta Sans (300 to 800) for UI … Instrument Serif (regular and italic) for the wordmark, place and city names, editorial lines, and big money figures." Both are "bundled locally under `web/public/fonts`".
- "Every icon-only button has an `aria-label`. Text over photos always sits on a scrim. Touch targets are at least 44px real. Visible focus rings for keyboard use. Reduced motion and reduced transparency are honoured."
- "Keep live `backdrop-filter` layers to about three on screen at once."
- "The new styles must not depend on the old CSS."
- "Motion must never block input, and nothing loops forever except the live 'now' dot."

**Rejected looks (anti-goals, from the spec):** no pastel, peach or sky washes; no coloured icon circles; no grey stat boxes or plain progress bars. From the owner: no black buttons in the navbar.

**Rules for this slice:**
- New CSS uses only `tt-`-prefixed class names. There are no bare element selectors at top level.
- Every new top-level root (screen, navbar, sheet, toast, kit page) carries the class `tt`.
- Installs and downloads need the owner's explicit OK first. That covers `npm install` of `motion`, `@fontsource-variable/plus-jakarta-sans` and `@fontsource/instrument-serif`; anything else must be asked.
- The AI-generated photos in `web/public/*.webp` may appear, but never with a landmark caption and never in a gallery (spec section 13).
- Gates that must keep passing:
  - `python -m unittest discover -s tests`
  - `npm run build`
  - from Task 2 on, `npm run test:web`

## Review Focus

These are the five failure modes most likely to hurt a real person; each has a test in the task named.

1. **Old screens under the floating navbar.** The last button on a long old screen (Trips, a trip, Community) must stay tappable above the glass bar. Check: `nav_overlap` in Task 8.
2. **Shared links and the back button.** `#join/<token>` and `#story/<key>` links, and browser back and forward, must still land on the right screen with transitions on. A screen must never come up blank. Check: `back_forward` in Task 9.
3. **Calendar edge cases.** Crossing months and years, tapping before the start, ranges over 7 days, and past days not being selectable. Covered by the `calendar-grid` unit tests and the `calendar_keyboard` check in Task 5.
4. **Reduced motion, reduced transparency, or no `backdrop-filter`.** The navbar must fall back to the solid soft-pill style, and motion becomes fades. Checks: `kit_reduced` and `nav_fallback` in Task 8.
5. **Keyboard-only use.** Focus rings are visible. Escape closes the sheet and focus returns to the button that opened it. Arrow keys work in the segmented switch and the calendar. Checks: `segmented_keyboard` (Task 4), `calendar_keyboard` (Task 5) and `sheet_keyboard` (Task 6).

---

### Task 1: Dependencies, fonts, CSS layering and the UI check harness

**Files:**
- Modify: `package.json` (dependencies), `web/public/index.html`, `backend/app.py` (MIME types near the imports), `.gitignore`
- Create: `web/public/legacy.css`, `web/public/tt.css`, `web/public/tt/tokens.css`, `web/public/tt/base.css`, `web/public/fonts/` (6 woff2 files and 2 licence files), `tools/ui_check.py`
- Test: `tests/test_web_assets.py`

**Interfaces:**
- Produces:
  - CSS custom properties in `tokens.css`, used by every later task:
    - colours: `--tt-ink`, `--tt-ink-2`, `--tt-mute`, `--tt-line`, `--tt-coral`, `--tt-coral-text`, `--tt-green`, `--tt-green-text`, `--tt-surface`, `--tt-surface-2`
    - fonts: `--tt-sans`, `--tt-serif`
    - text sizes: `--tt-t-kicker`, `--tt-t-meta`, `--tt-t-body`, `--tt-t-lead`, `--tt-t-h3`, `--tt-t-h1`, `--tt-t-display`
    - radii: `--tt-r-card`, `--tt-r-tile`, `--tt-r-pill`
    - other: `--tt-shadow-card`, `--tt-gutter`, `--tt-h-cta`, `--tt-h-btn`, `--tt-h-chip`, `--tt-tap`
    - navbar: `--tt-nav-h`, `--tt-nav-inset`, `--tt-nav-bottom`
    - glass: `--tt-glass-bar`, `--tt-glass-filter`, `--tt-glass-photo`, `--tt-glass-photo-filter`
  - `tools/ui_check.py`, run as `python tools/ui_check.py <check> [<check> …] | all`. It exits 0 only if every named check passes. Later tasks add checks by writing `def check_<name>(page, ctx)` functions; the harness finds them by name. `all` runs every check except `baseline` and `legacy_unchanged`: from Task 3 on, old screens change on purpose (aliased icons, then the navbar).

- [ ] **Step 1: Install the packages.** The owner approves this at plan handoff.

  Run:
  ```bash
  npm install --save-exact motion@15.0.2
  npm install --save-exact -D @fontsource-variable/plus-jakarta-sans@5.3.1 @fontsource/instrument-serif@5.3.1
  ```
  Expected: `package.json` lists `motion` in `dependencies` and both Fontsource packages in `devDependencies`, and `package-lock.json` exists.

- [ ] **Step 2: Confirm the Motion exports the kit uses.**

  Run:
  ```bash
  node -e "const r=require('motion/react');console.log(['m','LazyMotion','domMax','MotionConfig','AnimatePresence','useReducedMotion','useMotionValue','animate'].map(k=>k+':'+typeof r[k]).join(' '))"
  ```
  Expected: every name prints `function` or `object`; none prints `undefined`.

- [ ] **Step 3: Copy the fonts and licences into `web/public/fonts/`.**

  Woff2 files:
  - `plus-jakarta-sans-latin-wght-normal.woff2` and `plus-jakarta-sans-latin-ext-wght-normal.woff2`, from `node_modules/@fontsource-variable/plus-jakarta-sans/files/`
  - `instrument-serif-latin-400-normal.woff2`, `instrument-serif-latin-400-italic.woff2`, `instrument-serif-latin-ext-400-normal.woff2` and `instrument-serif-latin-ext-400-italic.woff2`, from `node_modules/@fontsource/instrument-serif/files/`

  Licences: copy each package's `LICENSE` as `OFL-PlusJakartaSans.txt` and `OFL-InstrumentSerif.txt`.

  Leave `dm-sans.woff2` in place; the old CSS still uses it until slice 11.

- [ ] **Step 4: Record whether each face has the ₹ sign.**

  Run:
  ```bash
  python -c "from fontTools.ttLib import TTFont;import glob;[print(f, 0x20B9 in TTFont(f).getBestCmap()) for f in sorted(glob.glob('web/public/fonts/*.woff2'))]"
  ```
  Put the result in the commit message. If a family lacks ₹, the browser falls back for that one glyph; no further action is needed in this slice.

- [ ] **Step 5: Write `tools/ui_check.py` with the harness and the `baseline` and `legacy_unchanged` checks.**

  The harness:
  - Starts `python -m uvicorn backend.app:app --port 8766` with `TRIPTRIBE_DATA` set to a new temporary directory, and waits until `GET /api/home` returns 200.
  - Opens Chromium with Python Playwright at a 390 × 844 viewport, `device_scale_factor=2` and a light colour scheme.
  - Fails a check on any `console` error or `pageerror`.
  - Writes screenshots to `tools/shots/`.
  - Stops the server on exit.
  - Passes each check `ctx`, a dict with `base` (`"http://127.0.0.1:8766"`) and `create_trip()`. `create_trip()` calls `fetch('/api/trips', …)` inside the page, with `{"city":"Udaipur","date":"2026-12-25","members":["Aanya","Rohan","Kabir","Isha"],"interests":["Heritage","Food"]}`, and returns the new trip id.

  The checks:
  - `check_baseline`: screenshots of `#home`, `#trips` and `#community` at 390 × 844 and at 1280 × 900, saved as `tools/shots/baseline-<route>-<width>.png`.
  - `check_legacy_unchanged`: takes the same screenshots again. Each must match its baseline exactly: `ImageChops.difference(a, b).getbbox() is None`. On a mismatch it saves `tools/shots/diff-<route>-<width>.png` and fails.

  Add `tools/shots/` to `.gitignore`.

- [ ] **Step 6: Capture the baseline before any CSS changes.**

  Run: `npm run build && python tools/ui_check.py baseline`
  Expected: `PASS baseline`, and six PNG files in `tools/shots/`.

- [ ] **Step 7: Write the failing asset test `tests/test_web_assets.py`.**

  Set up the `TestClient` the same way `tests/test_mvp.py` does, with a temporary `TRIPTRIBE_DATA`.

  ```python
  def test_fonts_are_served_as_woff2(self):
      r = self.client.get("/fonts/plus-jakarta-sans-latin-wght-normal.woff2")
      self.assertEqual(r.status_code, 200)
      self.assertEqual(r.headers["content-type"], "font/woff2")
      r = self.client.get("/fonts/instrument-serif-latin-400-italic.woff2")
      self.assertEqual(r.status_code, 200)

  def test_index_links_layered_legacy_css_then_new_css(self):
      html = self.client.get("/").text
      self.assertIn('href="/legacy.css"', html)
      self.assertIn('href="/tt.css"', html)
      self.assertLess(html.index('href="/legacy.css"'), html.index('href="/tt.css"'))
      self.assertNotIn('href="/style.css"', html)

  def test_legacy_css_wraps_old_styles_in_a_layer(self):
      css = self.client.get("/legacy.css").text
      for name in ("style.css", "travel.css", "discover.css"):
          self.assertIn(f'@import url("/{name}") layer(legacy);', css)
  ```

- [ ] **Step 8: Confirm the new tests fail.**

  Run: `python -m unittest discover -s tests -p "test_web_assets.py" -v`
  Expected: FAIL, because the font returns 404 and `legacy.css` is missing.

- [ ] **Step 9: Implement.**

  **`backend/app.py`:** before the static mount, call `mimetypes.add_type("font/woff2", ".woff2")` and `mimetypes.add_type("application/manifest+json", ".webmanifest")`.

  **`web/public/legacy.css`:** exactly three `@import url("/<file>") layer(legacy);` lines, in the order style, travel, discover.

  **`web/public/index.html`:**
  - Replace the three stylesheet links with `/legacy.css` followed by `/tt.css`.
  - Keep the DM Sans preload.
  - Add a preload for `plus-jakarta-sans-latin-wght-normal.woff2`.

  **`web/public/tt.css`:** `@import` lines for each `tt/*.css` file. This task adds `tokens.css` and `base.css`; each later task appends its own file.

  **`web/public/tt/tokens.css`:**
  - `@font-face` rules for each woff2 file, with Fontsource's `unicode-range` values for latin and latin-ext and `font-display: swap`. Plus Jakarta Sans is one variable face with `font-weight: 300 800`.
  - `:root` custom properties (real pixel values):

    | Property | Value |
    |---|---|
    | colours | the spec values listed in Global Constraints |
    | `--tt-sans` | `"Plus Jakarta Sans", system-ui, "Segoe UI", sans-serif` |
    | `--tt-serif` | `"Instrument Serif", Georgia, serif` |
    | `--tt-t-kicker` | `12.5px` |
    | `--tt-t-meta` | `13.5px` |
    | `--tt-t-body` | `15.5px` |
    | `--tt-t-lead` | `17px` |
    | `--tt-t-h3` | `22px` |
    | `--tt-t-h1` | `44px` |
    | `--tt-t-display` | `52px` |
    | `--tt-r-card` | `28px` |
    | `--tt-r-tile` | `22px` |
    | `--tt-r-pill` | `999px` |
    | `--tt-shadow-card` | `0 0 0 1px rgba(18,19,23,.05), 0 22px 40px -26px rgba(18,19,23,.6)` |
    | `--tt-gutter` | `20px` |
    | `--tt-h-cta` | `60px` |
    | `--tt-h-btn` | `50px` |
    | `--tt-h-chip` | `40px` |
    | `--tt-tap` | `44px` |
    | `--tt-nav-h` | `72px` |
    | `--tt-nav-inset` | `20px` |
    | `--tt-nav-bottom` | `24px` |
    | `--tt-glass-bar` | `rgba(255,255,255,.34)` |
    | `--tt-glass-filter` | `blur(16px) saturate(200%) brightness(1.06)` |
    | `--tt-glass-photo` | `rgba(255,255,255,.2)` |
    | `--tt-glass-photo-filter` | `blur(16px) saturate(160%)` |

  **`web/public/tt/base.css`:**
  - `.tt`: `font-family: var(--tt-sans)`, `color: var(--tt-ink)`, `font-size: var(--tt-t-body)`, `line-height: 1.45`, `-webkit-font-smoothing: antialiased`, `font-variant-numeric: tabular-nums` on `.tt-num`.
  - `.tt :where(button, input, a)[class*="tt-"] { all: unset; box-sizing: border-box; cursor: pointer; }`
  - `.tt [class*="tt-"]:focus-visible { outline: 2.5px solid var(--tt-ink); outline-offset: 3px; }`
  - Type helpers: `.tt-kicker` (`var(--tt-t-kicker)`, weight 800, letter-spacing .14em, uppercase), `.tt-serif` (`var(--tt-serif)`, weight 400) and `.tt-mute`.

- [ ] **Step 10: Run the asset tests and the full backend suite.**

  Run: `python -m unittest discover -s tests -v`
  Expected: all pass (5 existing + 3 new).

- [ ] **Step 11: Prove the old screens are pixel-identical.**

  Run: `npm run build && python tools/ui_check.py legacy_unchanged`
  Expected: `PASS legacy_unchanged`. If it fails, open `tools/shots/diff-*.png`. A difference that comes from live data, such as the weather, may be accepted only after checking that the diff box covers just that element.

- [ ] **Step 12: Commit.**

  ```bash
  git add package.json package-lock.json web/public/index.html web/public/legacy.css web/public/tt.css web/public/tt web/public/fonts backend/app.py tests/test_web_assets.py tools/ui_check.py .gitignore
  git commit -m "Foundations: fonts, tokens, layered legacy CSS, UI check harness

  Rupee glyph: <paste the Step 4 result>

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  ```

---

### Task 2: Route and motion logic

**Files:**
- Create: `web/src/kit/routes.js`, `web/src/kit/routes.test.js`, `web/src/kit/motion.js`, `web/src/kit/motion.test.js`
- Modify: `package.json` (add the script `"test:web": "node --test \"web/src/**/*.test.js\""`)

**Interfaces:**
- Produces, in `routes.js`:
  - `rootOf(route: string) => string`: the first path segment, or `"home"` for an empty route.
  - `activeTab(route: string) => "home" | "trips" | "map" | "tribe" | null`
  - `navDirection(stack: string[], next: string) => { dir: "push" | "pop" | "switch" | "none", stack: string[] }`
  - `TAB_ROOTS = ["home", "saved", "trips", "map", "community"]`
- Produces, in `motion.js`:
  - `springs = { press, lens, sheet }`
  - `push = { duration, ease, behindOffset }`
  - `stagger(i: number) => number` (seconds)
  - `shouldDismissSheet(offsetY: number, velocityY: number, height: number) => boolean`
  - `shouldSwipeBack(dx: number, vx: number, width: number) => boolean`

- [ ] **Step 1: Write the failing tests.**

  `routes.test.js`:
  ```js
  import test from "node:test";
  import assert from "node:assert/strict";
  import { rootOf, activeTab, navDirection } from "./routes.js";

  test("rootOf takes the first segment", () => {
    assert.equal(rootOf("trip/abc"), "trip");
    assert.equal(rootOf(""), "home");
  });
  test("activeTab maps routes to navbar tabs", () => {
    for (const [r, t] of [["home","home"],["saved","home"],["guide/Udaipur","home"],["trips","trips"],["trip/a","trips"],["map","map"],["community","tribe"],["plan/Udaipur/1",null],["story/x",null],["kit",null]])
      assert.equal(activeTab(r), t, r);
  });
  test("going back to the previous route pops", () => {
    assert.deepEqual(navDirection(["trips","trip/a"], "trips"), { dir: "pop", stack: ["trips"] });
    assert.deepEqual(navDirection(["home","plan/Udaipur/1","plan/Udaipur/2"], "plan/Udaipur/1"), { dir: "pop", stack: ["home","plan/Udaipur/1"] });
  });
  test("a tab root switches and resets the stack", () => {
    assert.deepEqual(navDirection(["trips","trip/a"], "home"), { dir: "switch", stack: ["home"] });
  });
  test("anything deeper pushes", () => {
    assert.deepEqual(navDirection(["trips"], "trip/a"), { dir: "push", stack: ["trips","trip/a"] });
  });
  test("first load and same route do not animate", () => {
    assert.deepEqual(navDirection([], "trip/a"), { dir: "none", stack: ["trip/a"] });
    assert.deepEqual(navDirection(["trips"], "trips"), { dir: "none", stack: ["trips"] });
  });
  ```

  `motion.test.js`:
  ```js
  import test from "node:test";
  import assert from "node:assert/strict";
  import { springs, push, stagger, shouldDismissSheet, shouldSwipeBack } from "./motion.js";

  test("values match spec section 6", () => {
    assert.deepEqual(springs.press, { type: "spring", stiffness: 500, damping: 30 });
    assert.deepEqual(push, { duration: 0.42, ease: [0.32, 0.72, 0, 1], behindOffset: "-30%" });
  });
  test("list stagger is 30ms, capped at 6 items", () => {
    assert.equal(stagger(0), 0);
    assert.equal(stagger(2), 0.06);
    assert.equal(stagger(9), 0.15);
  });
  test("sheet dismisses past 30% of its height or on a downward flick over 800px/s", () => {
    assert.equal(shouldDismissSheet(150, 0, 600), false);
    assert.equal(shouldDismissSheet(181, 0, 600), true);
    assert.equal(shouldDismissSheet(40, 900, 600), true);
    assert.equal(shouldDismissSheet(40, -900, 600), false);
  });
  test("edge swipe goes back past 35% of the width or over 600px/s", () => {
    assert.equal(shouldSwipeBack(130, 0, 390), false);
    assert.equal(shouldSwipeBack(140, 0, 390), true);
    assert.equal(shouldSwipeBack(30, 700, 390), true);
  });
  ```

- [ ] **Step 2: Confirm they fail.** Run `npm run test:web`. Expected: FAIL with "Cannot find module './routes.js'".

- [ ] **Step 3: Implement `routes.js` and `motion.js`.**

  `navDirection` checks its rules in this order:
  1. The stack is empty → `none`.
  2. `next` equals the second-to-last entry → `pop`.
  3. `next` equals the last entry → `none`.
  4. `rootOf(next)` is in `TAB_ROOTS` → `switch`.
  5. Otherwise → `push`.

  Spring values:
  - `springs.lens = { type: "spring", stiffness: 380, damping: 32 }`
  - `springs.sheet = { type: "spring", stiffness: 420, damping: 40 }`

- [ ] **Step 4: Confirm they pass.** Run `npm run test:web`. Expected: PASS, 10 tests.

- [ ] **Step 5: Commit** with message `Kit: route direction and motion values (tested)`, adding the four files and `package.json`.

---

### Task 3: Icon sprite

**Files:**
- Create:
  - `tools/extract_sprite.py`
  - `web/src/kit/icon-data.js` (generated, then `LEGACY_ALIAS` added by hand)
  - `web/src/kit/icon-data.test.js`
  - `web/src/kit/icons.jsx`
- Modify: `web/src/ui.jsx` (the `Icon` function, line 39), `web/src/main.jsx` (mount the sprite)

**Interfaces:**
- Produces:
  - `SYMBOLS: Record<string, string>`: each value is the full `<symbol id="tt-<name>" …>…</symbol>` markup.
  - `LEGACY_ALIAS: Record<string, string>`: maps old `Icon` names to `SYMBOLS` keys.
  - `<IconSprite />`: a hidden `<svg>` holding every symbol. Mount it once.
  - `<TTIcon name size={20} label? className? />`: renders `<svg width height aria-hidden><use href="#tt-<name>"/></svg>`. When `label` is given, it renders `role="img"` and `aria-label` instead.

- [ ] **Step 1: Write the failing test `icon-data.test.js`.**

  ```js
  import test from "node:test";
  import assert from "node:assert/strict";
  import { SYMBOLS, LEGACY_ALIAS } from "./icon-data.js";

  test("sprite holds the reference icons but not the mock status-bar glyphs", () => {
    for (const id of ["home","trips","map","tribe","plus","chevl","x","check","cal","heart","heartf","walk","auto","ticket2","scan","upi","sun","camera","play"])
      assert.ok(SYMBOLS[id], id);
    for (const id of ["i-sig","i-wifi","i-bat"]) assert.equal(SYMBOLS[id], undefined);
  });
  test("each symbol is tt- prefixed and coloured only by currentColor", () => {
    for (const [id, svg] of Object.entries(SYMBOLS)) {
      assert.ok(svg.startsWith(`<symbol id="tt-${id}"`), id);
      assert.doesNotMatch(svg, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, id);
    }
  });
  test("legacy aliases point at real symbols", () => {
    for (const [old, id] of Object.entries(LEGACY_ALIAS)) assert.ok(SYMBOLS[id], `${old} -> ${id}`);
  });
  ```

- [ ] **Step 2: Confirm it fails.** Run `npm run test:web`. Expected: FAIL, because `icon-data.js` is missing.

- [ ] **Step 3: Write `tools/extract_sprite.py` and generate `icon-data.js`.**

  The script:
  - Reads every `<symbol …>…</symbol>` from the three reference HTML files.
  - De-duplicates by id and skips ids starting with `i-`.
  - Rewrites `id="x"` to `id="tt-x"`.
  - Writes `export const SYMBOLS = {…}` to `web/src/kit/icon-data.js`.

  Then add `export const LEGACY_ALIAS = {…}` by hand:
  - Map an old name only when the new symbol shows the same thing (for example `close→x`, `calendar→cal`, `left→chevl`, `chevron→chev`).
  - Old names without a match keep their old path.
  - The old names in use are: arrow, pin, down, plus, heart, diagonal, calendar, people, map, check, wallet, user, sliders, compass, close, chevron, back, search, clock, book, minus, left, plus the `categoryIcon` values in `discover.jsx`.

- [ ] **Step 4: Implement `icons.jsx` and wire it in.**

  `IconSprite` renders `<svg width="0" height="0" style={{position:"absolute"}} aria-hidden="true" dangerouslySetInnerHTML={{__html: Object.values(SYMBOLS).join("")}} />`.

  In `ui.jsx`, `Icon({ name, size = 18 })` returns `<TTIcon name={LEGACY_ALIAS[name]} size={size} />` when an alias exists, and its current path markup otherwise.

  In `main.jsx`, render `<IconSprite />` as the first child in both the loading return and the main return.

- [ ] **Step 5: Run the tests and the build.** Run `npm run test:web && npm run build`. Expected: PASS, and the build finishes with no errors.

- [ ] **Step 6: Commit** with message `Kit: SVG icon sprite from the reference mockups; old icons aliased`.

---

### Task 4: Motion root and base controls, plus the `#kit` page

**Files:**
- Create:
  - `web/src/kit/MotionRoot.jsx`
  - `web/src/kit/Pressable.jsx`
  - `web/src/kit/Button.jsx`
  - `web/src/kit/Chip.jsx`
  - `web/src/kit/Segmented.jsx`
  - `web/src/kit/Stepper.jsx`
  - `web/src/kit/KitPage.jsx`
  - `web/public/tt/controls.css`
- Modify: `web/public/tt.css` (import `controls.css`), `web/src/main.jsx` (wrap the app in `MotionRoot`; route `kit` renders `KitPage`), `tools/ui_check.py` (add `check_kit` and `check_segmented_keyboard`)

**Interfaces:**
- Consumes: `springs` (Task 2), `TTIcon` (Task 3).
- Produces:
  - `<MotionRoot>{children}</MotionRoot>`: `LazyMotion features={domMax} strict`, inside `MotionConfig reducedMotion="user"`.
  - `<Pressable as="button" | "div" …props>`: an `m` element with `whileTap={{ scale: 0.97 }}` and `transition={springs.press}`.
  - `<Button variant="primary" | "secondary" | "cta" | "glass" icon? onClick disabled>{label}</Button>`
  - `<IconButton icon label variant="glass" | "glass-photo" | "plain" onClick />`: `label` is required and becomes the `aria-label`.
  - `<Chip selected? onPhoto? icon? onToggle>{label}</Chip>`: renders `aria-pressed`.
  - `<Segmented options={[{value,label}]} value onChange variant="glass" | "light" layoutId />`
  - `<Stepper value min max onChange label />`
  - `<KitPage />`: each section is wrapped in `data-kit="<name>"`.

- [ ] **Step 1: Write the failing checks in `tools/ui_check.py`.**

  `check_kit(page, ctx)`:
  - Opens `#kit`.
  - Asserts `.tt-kit` is visible and has sections `[data-kit="buttons"]`, `[data-kit="chips"]`, `[data-kit="segmented"]` and `[data-kit="stepper"]`.
  - Asserts every `button` inside `.tt-kit` has text or an `aria-label`.
  - Saves a full-page screenshot to `tools/shots/kit.png`.

  `check_segmented_keyboard(page, ctx)`:
  - Focuses the first `[role="radio"]` in `[data-kit="segmented"]` and presses `ArrowRight`.
  - Asserts the second radio has `aria-checked="true"` and is focused.
  - Presses `ArrowLeft` and asserts the first radio is checked again.

- [ ] **Step 2: Confirm the checks fail.** Run `npm run build && python tools/ui_check.py kit segmented_keyboard`. Expected: FAIL, because `.tt-kit` isn't found.

- [ ] **Step 3: Implement the components, the CSS and the kit page.** Values are real pixels.

  **Button**
  - `primary`: ink background, white text, height `var(--tt-h-btn)`, radius pill, weight 700, 15.5px.
  - `cta`: the same look at `var(--tt-h-cta)`, full width. Matches `.cta` in `plan.html`.
  - `secondary`: white with an inset `1.5px` `#e3e5e9` ring.
  - `glass`: `var(--tt-glass-photo)` with `backdrop-filter: var(--tt-glass-photo-filter)` and an inset white rim.

  **IconButton** is at least 44 × 44.

  **Chip** is `var(--tt-h-chip)` tall with a pill radius:
  - On white: white with a hairline ring; ink with white text when selected.
  - `onPhoto`: the `.glass-w` recipe from `trip.html`.

  **Segmented** has `role="radiogroup"` and options with `role="radio"`. Arrow keys move and select. The active lens is an `m.span` with `layoutId` and `springs.lens`.
  - `glass`: port `.xtabs` from `trip.html`, scaled ×1.3.
  - `light`: port `.xtabs.light`.

  **Stepper**: port `.stepper` from `plan.html`, scaled ×1.3. The minus and plus buttons carry `aria-label`s "Fewer" and "More", and set `disabled` at the bounds. The value has `aria-live="polite"`.

  **Kit page**: sections for type (kicker, h1 with a 300 + 800 pair, serif display, body, meta), colour swatches, every icon in a grid with its name, buttons, chips (on white, and on a photo over `lake.webp` with a scrim), segmented (both variants) and stepper (1–15). The `#kit` route is never linked from the UI.

- [ ] **Step 4: Confirm the checks pass, then look at the screenshot.** Run `npm run build && python tools/ui_check.py kit segmented_keyboard`. Expected: PASS. Open `tools/shots/kit.png` and compare by eye with the chips, `.xtabs` and stepper in the reference mockups.

- [ ] **Step 5: Commit** with message `Kit: motion root, pressable, buttons, chips, segmented switch, stepper, #kit page`.

---

### Task 5: Custom calendar

**Files:**
- Create: `web/src/kit/calendar-grid.js`, `web/src/kit/calendar-grid.test.js`, `web/src/kit/Calendar.jsx`, `web/public/tt/calendar.css`
- Modify: `web/public/tt.css`, `web/src/kit/KitPage.jsx` (calendar section), `tools/ui_check.py` (`check_calendar_keyboard`)

**Interfaces:**
- Produces, in `calendar-grid.js` (all dates are ISO `YYYY-MM-DD` strings, with arithmetic done in UTC):
  - `addDays(iso, n) => iso`
  - `monthGrid(year, month0) => (iso | null)[][]`: weeks start on Monday.
  - `nextRange({start, end}, iso, maxDays = 7) => {start, end}`
  - `moveFocus(iso, key) => iso`
  - `nightsBetween(a, b) => number`
- Produces `<Calendar value={{start,end}} onChange today month={{year, month0}} marks={{[iso]: "holiday"}} maxDays={7} />`. Each day is a `button` with `data-date`, `aria-label` (for example "Friday 25 December 2026, holiday") and `aria-pressed`. Past days are `disabled`.

- [ ] **Step 1: Write the failing tests in `calendar-grid.test.js`.**

  ```js
  import test from "node:test";
  import assert from "node:assert/strict";
  import { addDays, monthGrid, nextRange, moveFocus, nightsBetween } from "./calendar-grid.js";

  test("addDays crosses months and years", () => {
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  });
  test("December 2026 is Monday-first and starts on a Tuesday", () => {
    const g = monthGrid(2026, 11);
    assert.equal(g.length, 5);
    assert.deepEqual(g[0], [null,"2026-12-01","2026-12-02","2026-12-03","2026-12-04","2026-12-05","2026-12-06"]);
    assert.deepEqual(g.at(-1), ["2026-12-28","2026-12-29","2026-12-30","2026-12-31",null,null,null]);
  });
  test("February 2027 fills exactly four weeks", () => {
    const g = monthGrid(2027, 1);
    assert.equal(g.length, 4);
    assert.equal(g[0][0], "2027-02-01");
  });
  test("tap starts, second tap ends", () => {
    const r = nextRange({ start: null, end: null }, "2026-12-25");
    assert.deepEqual(r, { start: "2026-12-25", end: null });
    assert.deepEqual(nextRange(r, "2026-12-27"), { start: "2026-12-25", end: "2026-12-27" });
  });
  test("tap before the start restarts there; tap on the start makes a one-day trip", () => {
    assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2026-12-20"), { start: "2026-12-20", end: null });
    assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2026-12-25"), { start: "2026-12-25", end: "2026-12-25" });
  });
  test("a tap after a full range starts a new one", () => {
    assert.deepEqual(nextRange({ start: "2026-12-25", end: "2026-12-27" }, "2026-12-30"), { start: "2026-12-30", end: null });
  });
  test("ranges are capped at maxDays", () => {
    assert.deepEqual(nextRange({ start: "2026-12-25", end: null }, "2027-01-10", 7), { start: "2026-12-25", end: "2026-12-31" });
  });
  test("nights and keyboard movement", () => {
    assert.equal(nightsBetween("2026-12-25", "2026-12-27"), 2);
    assert.equal(moveFocus("2026-12-10", "ArrowRight"), "2026-12-11");
    assert.equal(moveFocus("2026-12-10", "ArrowUp"), "2026-12-03");
    assert.equal(moveFocus("2026-12-31", "ArrowDown"), "2027-01-07");
    assert.equal(moveFocus("2026-12-10", "Home"), "2026-12-07");
    assert.equal(moveFocus("2026-12-10", "End"), "2026-12-13");
    assert.equal(moveFocus("2026-12-10", "a"), "2026-12-10");
  });
  ```

- [ ] **Step 2: Confirm they fail.** Run `npm run test:web`. Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement `calendar-grid.js`.** Then confirm the tests pass with `npm run test:web`.

- [ ] **Step 4: Write the failing check `check_calendar_keyboard`.**

  The kit's calendar is fixed for determinism: `today="2026-12-10"`, `month={{year: 2026, month0: 11}}` and `marks={{"2026-12-25": "holiday"}}`.

  The check:
  - Asserts `[data-date="2026-12-09"]` is disabled.
  - Clicks `[data-date="2026-12-25"]`, focuses it, presses `ArrowRight` twice, then `Enter`.
  - Asserts `[data-date="2026-12-27"]` has `aria-pressed="true"`, the kit's readout shows "2 nights", and `[data-date="2026-12-26"]` carries the in-range class.
  - Clicks the "Next month" button and asserts the heading reads "January 2027".

- [ ] **Step 5: Implement `Calendar.jsx` and `calendar.css`.**

  - Port `.cal`, `.mh`, `.grid7`, `.wd` and `.d` (with `.past`, `.today`, `.hol`, `.in`, `.s`, `.e`) from `plan.html`, scaled ×1.3. Day cells are at least 44px tall.
  - The grid has roving `tabindex`: only the focused day has `tabindex=0`, and arrow keys move focus via `moveFocus`, switching months when needed.
  - Month changes cross-fade the grid with a slight horizontal slide in the direction of travel.
  - The start and end circles pop on selection with `springs.press`.

- [ ] **Step 6: Run the checks.** Run `npm run build && python tools/ui_check.py calendar_keyboard kit`. Expected: PASS. Compare `tools/shots/kit.png` with the When screen in `plan.png`.

- [ ] **Step 7: Commit** with message `Kit: custom calendar with range, holidays and keyboard support`.

---

### Task 6: Sheet and toast

**Files:**
- Create: `web/src/kit/Sheet.jsx`, `web/src/kit/Toast.jsx`, `web/public/tt/sheet.css`
- Modify: `web/public/tt.css`, `web/src/main.jsx` (replace the old toast markup and its timer effect), `web/src/kit/KitPage.jsx`, `tools/ui_check.py` (`check_sheet_keyboard`)

**Interfaces:**
- Consumes: `springs.sheet`, `shouldDismissSheet` (Task 2), `IconButton` (Task 4).
- Produces:
  - `<Sheet open onClose title>{children}</Sheet>`: rendered in a portal to `document.body` with class `tt tt-sheet`.
  - `<Toast message action?={{label, onPress}} onClose duration={6500} />`: renders nothing when `message` is empty.

- [ ] **Step 1: Write the failing check `check_sheet_keyboard`.**

  - Click `[data-kit="open-sheet"]` and assert `[role="dialog"][aria-modal="true"]` is visible and contains `document.activeElement`.
  - Press `Escape`, wait 700 ms, and assert there is no dialog and the focused element is `[data-kit="open-sheet"]`.
  - Click `[data-kit="show-toast"]` and assert `.tt-toast` is visible with the kit's text and an "Undo" button.

- [ ] **Step 2: Confirm it fails.** Run `npm run build && python tools/ui_check.py sheet_keyboard`. Expected: FAIL.

- [ ] **Step 3: Implement the sheet.**

  - White panel, top radius 32px, handle 46 × 5 in `#cfd3da`, `max-height: 88vh`, scrollable body.
  - Backdrop `rgba(18,19,23,.32)` fades in.
  - The panel springs up with `springs.sheet` and drags on the y axis only. On release, `shouldDismissSheet(offset.y, velocity.y, panelHeight)` decides between closing and springing back.
  - While open: `Escape` closes, the backdrop closes on tap, body scroll is locked, focus moves to the panel, and focus returns to the opener on close.

- [ ] **Step 4: Implement the toast.**

  - An ink pill, `rgba(18,19,23,.92)` with `backdrop-filter: blur(16px)`, white text at 15px, radius 22px.
  - Sits 12px above the navbar space: `bottom: calc(var(--tt-nav-h) + var(--tt-nav-bottom) + 12px + env(safe-area-inset-bottom))`.
  - Springs up from below and auto-dismisses after `duration`.
  - The action button text is coral. It has `role="status"`.

  In `main.jsx`, `msg` now renders `<Toast message={msg} onClose={() => M("")} />`, and the 6500 ms `useEffect` is removed.

- [ ] **Step 5: Run the checks.** Run `npm run build && python tools/ui_check.py sheet_keyboard kit`. Expected: PASS.

- [ ] **Step 6: Commit** with message `Kit: draggable sheet and toast; app toast moved to the new component`.

---

### Task 7: Photo melt

**Files:**
- Create: `web/src/kit/melt.js`, `web/src/kit/melt.test.js`, `web/src/kit/PhotoMelt.jsx`, `web/public/tt/melt.css`
- Modify: `web/public/tt.css`, `web/src/kit/KitPage.jsx`

**Interfaces:**
- Produces:
  - `EASE`: the 16 stops.
  - `rampGradient(rgb: string, startPx: number, endPx: number) => string`
  - `<PhotoMelt src position="58% 30%" height={572}>{children}</PhotoMelt>`: the children sit on top of the photo.

- [ ] **Step 1: Write the failing test `melt.test.js`.**

  ```js
  import test from "node:test";
  import assert from "node:assert/strict";
  import { EASE, rampGradient } from "./melt.js";

  test("16 eased stops from transparent to solid", () => {
    assert.equal(EASE.length, 16);
    const g = rampGradient("255,255,255", 208, 514);
    assert.match(g, /^linear-gradient\(180deg, /);
    assert.equal(g.match(/rgba\(/g).length, 16);
    assert.ok(g.includes("rgba(255,255,255,0) 208px"));
    assert.ok(g.includes("rgba(255,255,255,1) 514px"));
  });
  ```

- [ ] **Step 2: Confirm it fails**, then implement `melt.js`.

  `EASE` holds these (x, y) pairs:
  ```
  (0,0) (.081,.013) (.155,.049) (.225,.104) (.29,.175) (.353,.259) (.412,.352) (.471,.45)
  (.529,.55) (.588,.648) (.647,.741) (.71,.825) (.775,.896) (.845,.951) (.919,.987) (1,1)
  ```
  Each stop is `rgba(rgb, y) <start + x·(end−start), rounded to 0.1>px`.

  Run `npm run test:web`. Expected: PASS.

- [ ] **Step 3: Implement `PhotoMelt.jsx` and `melt.css`.**

  This is the spec recipe, scaled ×1.3:
  - Box height 572px, `overflow: hidden`.
  - Two photo layers sized `left/right: -78px`, `background-size: cover`.
  - The soft layer uses `filter: blur(24px) saturate(1.2)` and `mask-image: rampGradient("0,0,0", 169, 429)`.
  - Scrim: `linear-gradient(180deg, rgba(8,10,16,.5) 0px, rgba(8,10,16,.2) 143px, rgba(8,10,16,.12) 247px, rgba(8,10,16,0) 390px)`.
  - Wash: `rampGradient("255,255,255", 208, 514)`.
  - No `backdrop-filter` anywhere.

  Add a kit section with `/lake.webp`, overlaid with the kicker "KIT" and the serif title "Photo melt", and no landmark caption.

- [ ] **Step 4: Check it by eye.** Run `npm run build && python tools/ui_check.py kit`. Expected: PASS. In `tools/shots/kit.png` the melt must fade into white with no visible band; compare it with the Home header in `home.png`.

- [ ] **Step 5: Commit** with message `Kit: photo melt header (eased mask, no banding)`.

---

### Task 8: Liquid-glass navbar, app shell and web manifest

**Files:**
- Create:
  - `web/src/kit/GlassNav.jsx`
  - `web/src/kit/MapSoon.jsx`
  - `web/public/tt/nav.css`
  - `web/public/manifest.webmanifest`
  - `web/public/icons/icon.svg`
  - `web/public/icons/icon-180.png`, `icon-192.png`, `icon-512.png`
- Modify:
  - `web/public/tt.css`
  - `web/src/main.jsx`: replace the `.mobile-nav` block at lines 286–300, add the `map` route, add class `tt-with-nav` to `.shell` when the navbar shows
  - `web/public/index.html`
  - `tests/test_web_assets.py`
  - `tools/ui_check.py` (`check_nav_overlap`, `check_nav_fallback`, `check_kit_reduced`)

**Interfaces:**
- Consumes: `activeTab` (Task 2), `TTIcon` (Task 3), `Pressable` and `springs.lens` (Tasks 2 and 4).
- Produces:
  - `<GlassNav route go onPlan />`, with tabs in this order:

    | Tab | Icon | Label | Route |
    |---|---|---|---|
    | Home | `home` | Home | `home` |
    | Trips | `trips` | Trips | `trips` |
    | Map | `map` | Map | `map` |
    | Tribe | `tribe` | Tribe | `community` |
    | **+** | `plus` | aria-label "Plan a new trip" | calls `onPlan` |

    The active tab shows its label inside the glass lens; the others are icon-only with an `aria-label`. The navbar is hidden on `plan/*`.
  - `<MapSoon />`: a new-style screen until slice 7. It shows a centred `map` icon, the serif title "Map", and the line "Your trip map arrives in a later step of the redesign."

- [ ] **Step 1: Write the failing asset test.** Add to `tests/test_web_assets.py`:

  ```python
  def test_manifest_makes_the_app_installable(self):
      r = self.client.get("/manifest.webmanifest")
      self.assertEqual(r.status_code, 200)
      self.assertEqual(r.headers["content-type"], "application/manifest+json")
      m = r.json()
      self.assertEqual((m["name"], m["short_name"], m["display"], m["start_url"]), ("TripTribe", "TripTribe", "standalone", "/"))
      self.assertEqual({i["sizes"] for i in m["icons"]}, {"192x192", "512x512"})
      for i in m["icons"]:
          self.assertEqual(self.client.get(i["src"]).status_code, 200)

  def test_index_supports_safe_areas_and_install(self):
      html = self.client.get("/").text
      for needle in ('viewport-fit=cover', 'rel="manifest"', 'rel="apple-touch-icon"', 'name="theme-color" content="#ffffff"'):
          self.assertIn(needle, html)
  ```

- [ ] **Step 2: Write the failing UI checks.**

  `check_nav_overlap`:
  - Calls `ctx.create_trip()`.
  - For each of `#home`, `#trips`, `#trip/<id>` and `#community`:
    - asserts `.tt-nav` is visible
    - scrolls to the bottom
    - takes the last visible element matching `main a, main button, main input, main select, main textarea`
    - asserts `document.elementFromPoint` at its centre is that element or inside it
  - Opens `#plan/Udaipur/1` and asserts `.tt-nav` is absent.
  - Opens `#map` and asserts the text "Map" is visible.

  `check_nav_fallback`:
  - Uses a CDP session: `Emulation.setEmulatedMedia` with `features=[{"name":"prefers-reduced-transparency","value":"reduce"}]`.
  - Opens `#trips` and asserts `getComputedStyle(.tt-nav).backdropFilter` is `none` and its background colour has alpha 1.
  - Saves `tools/shots/nav-fallback.png`.

  `check_kit_reduced`:
  - Emulates `reduced_motion="reduce"` plus reduced transparency.
  - Opens `#kit` and switches the segmented control.
  - Asserts the segmented lens (`[data-kit="segmented"] .tt-seg-lens`) has an identity `transform` 50 ms after the click, so it moves without sliding.
  - Saves `tools/shots/kit-reduced.png`.

- [ ] **Step 3: Confirm both fail.**

  Run: `python -m unittest discover -s tests -v; npm run build && python tools/ui_check.py nav_overlap nav_fallback kit_reduced`
  Expected: FAIL.

- [ ] **Step 4: Implement the navbar.**

  **`nav.css`**: port `.n2` from `home.html` (the navbar selectors in the reference CSS), scaled ×1.3:
  - Bar: fixed position, `left/right: var(--tt-nav-inset)`, `bottom: calc(var(--tt-nav-bottom) + env(safe-area-inset-bottom))`, height `var(--tt-nav-h)`, radius 36px, `max-width: 440px`, centred with `margin: 0 auto`.
  - Background `var(--tt-glass-bar)` with `backdrop-filter: var(--tt-glass-filter)`, the rim insets, and the `::before` sheen.
  - Each button is 54 × 60.
  - The active lens: `rgba(255,255,255,.6)` with an inset white highlight, weight 700, 15px label. It slides between tabs as an `m.span` with `layoutId="tt-nav-lens"` and `springs.lens`.
  - **+**: a glass circle with a coral icon.
  - **Soft-pill fallback** inside `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` and `@media (prefers-reduced-transparency: reduce)`:
    - bar `#f6f7f9` with `box-shadow: 0 0 0 1px rgba(18,19,23,.06), 0 10px 30px -12px rgba(18,19,23,.35)` and `backdrop-filter: none`
    - active pill `#fff` with `0 1px 1px rgba(18,19,23,.06), 0 6px 12px -6px rgba(18,19,23,.3)`
    - **+** is a white circle with a coral icon
  - `.shell.tt-with-nav` gets `padding-bottom: calc(var(--tt-nav-h) + var(--tt-nav-bottom) + 16px + env(safe-area-inset-bottom))`.

  **`main.jsx`**:
  - Replace the old mobile-nav with `<GlassNav route={route} go={go} onPlan={() => plan(cities[0])} />`, shown when `page !== "plan"`.
  - The `map` route renders `<MapSoon />`.
  - Leave the old top header in place; it goes in slice 11.

- [ ] **Step 5: Implement the manifest and icons.**

  - `icon.svg` reuses the current `Brand` symbol, scaled to a 512 viewBox with the same colours. The logo is unchanged until the owner asks.
  - Render the PNGs from it with a Playwright screenshot of the SVG at 180, 192 and 512 pixels.
  - Manifest: `{"name":"TripTribe","short_name":"TripTribe","start_url":"/","display":"standalone","background_color":"#ffffff","theme_color":"#ffffff","icons":[{"src":"/icons/icon-192.png","sizes":"192x192","type":"image/png"},{"src":"/icons/icon-512.png","sizes":"512x512","type":"image/png","purpose":"any maskable"}]}`
  - `index.html`:
    - viewport `width=device-width,initial-scale=1,viewport-fit=cover`
    - theme-color `#ffffff`
    - `<link rel="manifest" href="/manifest.webmanifest">`
    - `<link rel="apple-touch-icon" href="/icons/icon-180.png">`
    - `<meta name="apple-mobile-web-app-capable" content="yes">`

- [ ] **Step 6: Run everything.**

  Run: `python -m unittest discover -s tests -v && npm run test:web && npm run build && python tools/ui_check.py nav_overlap nav_fallback kit_reduced kit`
  Expected: all pass. Compare `tools/shots/` with the navbar in `home.png`.

- [ ] **Step 7: Commit** with message `Shell: liquid-glass navbar with soft-pill fallback, safe areas, installable manifest`.

---

### Task 9: Screen transitions and edge-swipe back

**Files:**
- Create: `web/src/kit/Screen.jsx`, `web/public/tt/screen.css`
- Modify: `web/public/tt.css`, `web/src/main.jsx` (wrap the `<main>` children in `<Screen route={route}>`; remove `window.scrollTo(0, 0)` from `go`), `tools/ui_check.py` (`check_back_forward`, `check_swipe_back`)

**Interfaces:**
- Consumes: `navDirection` (Task 2), `push`, `shouldSwipeBack` (Task 2).
- Produces: `<Screen route>{children}</Screen>`.
  - It keeps the navigation stack in `sessionStorage["tt.navstack"]` and the scroll position per route.
  - It animates by direction: `push` slides the new screen in from 100% while the old one moves to `push.behindOffset`; `pop` is the reverse; `switch` crossfades in 180 ms; `none` is instant.
  - Scroll: on push or switch it scrolls to 0; on pop it restores the saved position.

- [ ] **Step 1: Write the failing checks.**

  `check_back_forward`:
  - Calls `ctx.create_trip()` and opens `#trips`.
  - Clicks the first trip card and waits for the hash to start with `#trip/`.
  - Calls `page.go_back()` and asserts the hash is `#trips` and `main` contains the text "My trips".
  - Calls `page.go_forward()` and asserts `main` has visible content, meaning its height is over 200 and text is present.
  - Opens `#story/missing` and asserts `.tt-toast` is visible.
  - Opens `#join/bad` and asserts it ends at `#home` with `.tt-toast` visible.

  `check_swipe_back`:
  - Uses `page.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true})")`.
  - Opens `#trips`, then opens the trip.
  - Drags the mouse from (4, 420) to (320, 420) in 12 steps, then releases.
  - Asserts the hash becomes `#trips` within 1 second.
  - Without the init script, the same drag must not navigate.

- [ ] **Step 2: Confirm they fail.** Run `npm run build && python tools/ui_check.py back_forward swipe_back`. Expected: FAIL; the swipe doesn't navigate.

- [ ] **Step 3: Implement `Screen.jsx`.**

  - Use `AnimatePresence mode="popLayout" custom={{ dir, fromScroll }}`.
  - Keep the exiting screen where it was: when navigation happens, capture `window.scrollY` as `fromScroll`, and give the exiting screen `y: -fromScroll` so it doesn't jump when the page scrolls to 0.
  - Edge swipe runs only when `matchMedia("(display-mode: standalone)").matches || navigator.standalone === true`. It is a 24px-wide fixed strip on the left edge. Pointer drags move the current screen's `x`. On release, `shouldSwipeBack(dx, vx, innerWidth)` calls `history.back()` or springs the screen back.
  - With reduced motion, `MotionConfig` turns the slides into fades; nothing else is needed.

- [ ] **Step 4: Run every check.**

  Run: `npm run build && python tools/ui_check.py all`
  Expected: every check passes.

- [ ] **Step 5: Commit** with message `Shell: iOS-style push/pop transitions and edge-swipe back when installed`.

---

### Task 10: Slice wrap-up and hand-off to the owner

**Files:**
- Modify: `README.md` (add how to run `npm run test:web` and `python tools/ui_check.py all`, and that `#kit` shows the design system)

- [ ] **Step 1: Run the full gate.**

  Run: `python -m unittest discover -s tests && npm run test:web && npm run build && python tools/ui_check.py all`
  Expected: everything passes.

- [ ] **Step 2: Report the bundle growth.**

  Run: `node -e "const z=require('zlib'),f=require('fs');const b=f.readFileSync('web/public/app.js');console.log(b.length, z.gzipSync(b).length)"`
  The baseline before this slice was 215,052 bytes minified and 66,124 gzipped. Put the new numbers in the commit message and in the owner hand-off.

- [ ] **Step 3: Restart the owner's local server on port 8765** so it serves the new backend MIME types.

  Stop the running uvicorn on 8765, start `npm start` in the background, and confirm `curl -sI http://127.0.0.1:8765/fonts/plus-jakarta-sans-latin-wght-normal.woff2` shows `content-type: font/woff2`.

- [ ] **Step 4: Update the README and commit** with message `Slice 1 done: foundations; README test instructions`.

- [ ] **Step 5: Hand off.** Tell the owner what to try:
  - `http://127.0.0.1:8765/#kit`, in a phone-sized window.
  - The glass navbar across Home, Trips, a trip and Tribe.
  - Back and forward between Trips and a trip.

  Report the bundle numbers and the ₹-glyph finding. List anything that needs their eye, such as the navbar size and the melt.
