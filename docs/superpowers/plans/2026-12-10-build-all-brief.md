# Build-all brief: every remaining screen, built in parallel

The owner asked for everything to be built in one push and reviewed at the end. Seven builders work in parallel, each in its own git worktree on its own files, and the integrator merges them. Read this whole brief before you start.

## What TripTribe is

An India-first trip-planning web app: plan a trip, run each day on the road, split money, keep memories. FastAPI + SQLite backend (`backend/`), React 18 front end bundled by esbuild (`npm run build` → `web/public/app.js`), the Motion library (`motion/react`) for animation. Phone first: the app renders as one phone-width column (max 480px) and is checked at 390×844.

**The spec is the authority:** `docs/superpowers/specs/2026-12-10-design-overhaul-design.md`. Read sections 2, 5, 6, 7, the parts of 8–10 that cover your screens, and 11.

**Reference mockups** (approved by the owner, build to them): `docs/superpowers/specs/2026-12-10-design-overhaul/`
- `home.png` / `home.html`: Home (left) and Trips (right)
- `plan.png` / `plan.html`: the plan flow
- `trip.png` / `trip.html`: Trip Plan, Today, Money, Place, Map

The HTML files hold the exact CSS. **Mockup pixels × 1.3 = real CSS pixels** (the mockups were drawn at 300px wide; the phone is 390). Look at the PNG first to see the target.

## The owner's quality bar (non-negotiable)

1. Real SVG icons only (the sprite, `TTIcon`). No emoji, no text glyphs as icons.
2. Proper typography: Plus Jakarta Sans for UI (300 light, 800 headlines); Instrument Serif for place names, big numbers and display lines. Note: Instrument Serif has no ₹ glyph; write the ₹ in the sans font (wrap it in a span) when the figure is serif.
3. Custom controls only: never a native `<select>`, checkbox, radio, date input or range. Use the kit.
4. iOS-like micro-animations: presses scale .97 (use `Pressable`/`Button`), lists stagger in (`stagger(i)` from `kit/motion.js`), sheets spring.
5. Glass is welcome: on photos and for floating bars. Keep at most about three live `backdrop-filter` layers on screen.
6. Photos wherever they help. Use `app/photos.js` (`cityPhoto`, `placePhoto`). A fallback photo never gets a landmark caption.
7. Intuitive, guided UX: one clear next step per screen; empty states that tell you what to do.

**The owner has rejected, three times, anything "dull":** grey boxes, flat bars, plain stat tiles, sky/peach/pastel washes, coloured icon circles. What they loved: the boarding-pass ticket, perforated postage stamps, the torn-edge receipt, the admission ticket with a photo stub, glass strips over photos, photo day cards, serif figures, the photo melt. When you design a screen that has no mockup, build it from those pieces.

## Conventions

- Every new element uses `tt-` classes. Your screen's CSS goes in `web/public/tt/screens/<name>.css` (already created and imported), with classes `tt-<name>-…`. Never use or depend on the old classes or the old CSS (`style.css`, `travel.css`, `discover.css`); they are deleted at the end.
- Colours, type sizes, radii and spacing come from the tokens in `web/public/tt/tokens.css`: `--tt-ink`, `--tt-ink-2`, `--tt-mute`, `--tt-line`, `--tt-coral`, `--tt-coral-text`, `--tt-green`, `--tt-green-text`, `--tt-surface` (page white), `--tt-surface-2`, `--tt-sans`, `--tt-serif`, `--tt-t-*`, `--tt-r-*`, `--tt-gutter`, `--tt-h-*`, the glass tokens. Use tokens for page and text colours so dark mode can be a token swap later. Colours that sit on photos (white text, scrims) may be literal.
- The root `.tt` reset makes `button`, `input` and `a` with a `tt-` class unstyled, so style them yourself.
- Touch targets ≥ 44px. Icon-only buttons need `aria-label` (`IconButton` takes `label`). Text over photos sits on a scrim. Focus rings stay visible.
- Images below the fold get `loading="lazy"`.

### The kit (`web/src/kit/`) — use it, don't edit it

- `Button({ variant: "primary"|"cta"|"secondary"|"glass", icon, children, ...rest })`; `IconButton({ icon, label, variant: "plain"|"soft"|"glass-photo", size })`
- `Pressable` (forwardRef; `as` prop for the element, press-scale built in)
- `Chip({ selected, onPhoto, icon, onToggle, children })`
- `Segmented({ options: [{ value, label }], value, onChange, variant: "glass"|"light", label })`
- `Stepper({ value, min, max, onChange, label })`
- `Calendar({ value: { start, end }, onChange, today, month: { year, month0 }, marks: { iso: "holiday" }, maxDays })`
- `Sheet({ open, onClose, title, children })` — a draggable bottom sheet with focus trap
- `PhotoMelt({ src, position, height, children })` — the photo that blurs and eases into white
- `TTIcon({ name, size, label })` — icon names: arrow arrowne auto bag bed bell bellr bowl cal camera car car2 check chev chev2 chevl clock couple down duo family fort heart heartf home info leaf leaf2 link locate map mic minus moon more nav2 pin plane play plus pot rain roof scan scroll search search2 share sliders solo spark sun sunset ticket2 tribe trips umb upi walk wallet wave x
- `kit/motion.js`: `springs.press|lens|sheet`, `stagger(i)`. Animate with `m.*` from `motion/react` (the app runs `LazyMotion strict`, so the `motion.*` component is not allowed: use `m.div` etc.). Use `animateValue` rather than `animate()` if you need imperative animation.
- The `#kit` route shows every kit piece live.

### The app layer (`web/src/app/`) — use it, don't edit it

- `useApp()` → `{ data, reload, route, go, back, notify }`. `data` is the `/api/home` payload. `go("trip/abc/money")` navigates; `back(fallback)` goes back; `notify(text, { label, onPress })` shows the toast.
- `api(path, body?)` — GET, or POST with a JSON body; throws `Error(message)` with `.status`.
- `format.js`: `inr`, `inrPaise`, `clock`, `duration`, `todayIso`, `addDays`, `daysBetween`, `daysUntil`, `dayLabel`, `shortDate`, `monthName`, `rangeLabel`, `greeting`, `initials`, `firstName`.
- `photos.js`: `cityPhoto(city)` and `placePhoto(place)` → `{ src, caption, fallback }`.
- `common.jsx`: `Monogram({ name, size, you })`, `Faces({ names, max, size })`, `BackButton({ fallback, onPhoto })`.
- `trip.js`: `useTrip(id)` → `{ trip, setTrip, error, act, refresh }`; `act(op, fields)` posts a trip action with the current version and stores the result.
- `saved.js`: `useSaved()` → `{ cities, places, toggleCity, togglePlace }` (localStorage).

### Routes (wired in `web/src/main.jsx` — don't edit it)

`home` · `onboarding` (shown automatically while `data.home` is empty) · `profile`, `profile/<section>`, `saved` · `trips` · `story/<key>` · `plan`, `plan/<anything>` (PlanFlow parses `route` itself) · `trip/<id>` and `trip/<id>/<today|money|people|journal>` (TripScreen gets `id` and `tab`) · `place/<id>` · `guide/<city>` · `map` · `community` · `join/<token>` (joins, then opens `trip/<id>/people`) · `kit`.

The glass navbar shows on every route except plan, onboarding, place, story and join; the shell pads the bottom for it. `Screen` animates push/pop between routes; trip tabs share one screen key, so switching tabs does not slide the whole screen.

## Data

Today's API is in `backend/app.py` (read it). Places are in `backend/catalog.py` (`id`, `city`, `name`, `tag`, `lat`, `lon`, `opens`/`closes` in minutes, `minutes`, `fee` per person in ₹, `indoor`, `gem`, `note`). A trip (`GET /api/trips/<id>`) has `days` (a list per day of stops `{ id, arrival, end, leg: { km, minutes, cost }, status, pinned }`), `members`, `budget` (₹), `expenses` (`paise`, `payer`, `shares`, `category`, `day`, `name`), `balances`, `settlements`, `votes`, `notes`, `photos`, `bookings`, `transport`, `invite`, `owner`, `version`, `pace`, `mode`, `interests`, `start`/`end` (minutes), `origin_id`, `date`, `duration`, `city`, `title`, `story`.

The backend builder is adding the following **in parallel**. Code against these names, and fall back gracefully when a field is missing (it will be missing until the merge):

- `GET /api/home` adds:
  - `home` (home city name or null)
  - `style` (`{ name, pace, interests }` or null)
  - `home_cities` (`{ Name: { state, lat, lon, airport } }`: the catalogue cities plus about 10 metros)
  - `holidays` (`[{ date, name }]` for 2026–2027)
  - `long_weekends` (`[{ start, end, days, holiday }]`)
  - `city_info` (`{ City: { best_months: [1-12], mode, day_cost, season } }`)
  - each entry in `trips` also gets `members`, `budget`, `spent` (₹), `stops`, `planned_days`, `photos`, `notes`, `story`, `owner`.
- `POST /api/profile` takes any of `{ name, home, style }`.
- `GET /api/weather/<city>` adds `current: { temp, code, condition, is_day }` (or null).
- A trip adds:
  - `me` (the member name linked to this browser, or null)
  - `claims` (`{ member: true }`)
  - `upi` (`{ member: "id@bank" }`)
  - each stop's `leg` gains `mode` (legs under about 1 km are "Walk").
- New trip actions (`POST /api/trips/<id>/action` with `version` and `day`):
  - `claim { member }`
  - `upi { member, upi }`
  - `rename { member, name }`
  - `move { place, to }` (to any position, one undo step)
  - `add { place, at? }` (`at` = exact position)
  - `settle { from, to, paise }` (records a settlement)
  - `booking { text, place? }`
- Existing actions:
  - `visit`, `skip`, `pin`, `vote`, `remove`, `earlier`, `balance`, `undo` (each with `place`)
  - `preview` / `apply` (`reason`: Delay | Rain | Lower cost | Lighter day, plus `delay`)
  - `expense` (`name`, `paise`, `payer`, `participants`, `category`)
  - `note` (`text`), `photo` (`src` data-URL), `preference`, `learn`, `share` / `revoke` / `invite`
- `POST /api/trips` creates a trip with:
  - `city`, `date`, `duration` (1–7), `members` (1–15 distinct names), `budget` (₹)
  - `pace`: Relaxed | Balanced | Packed
  - `interests` ⊆ Food, History, Heritage, Craft, Shopping, Nature
  - `group`, and optionally `mode`, `start`, `end` and `origin_id`
- Community:
  - `GET /api/community/<city>` lists posts. Each post has `kind`, `title`, `text`, `date`, `capacity`, `host`, `place?`, `mine`, `status`, `applicants`.
  - `POST /api/community` creates a post; `POST /api/community/<id>` takes `request`, `Accept` / `Decline` with `key`, `report`, `block` or `delete`.

## Photos and maps

- Only the eight images in `web/public/*.webp` exist (city artwork plus `lake.webp` and `lakeside-miniature.webp`). Real photos come later, after the owner approves the download, and only `app/photos.js` changes then. **Do not download anything.**
- No map library or tile service may be added without the owner's OK. The Map screen draws its own map in SVG from the places' coordinates.

## How to work

1. **Your worktree may lack `node_modules`.** If `npm run build` cannot resolve `react`, link the main checkout's copy:
   `cmd //c mklink /J node_modules C:\\Users\\Aditya\\Projects\\TripTribe\\node_modules`
2. Build with `npm run build`.
3. Run your own server on your assigned port with a throwaway database. Never use 8765 (the owner's server) or 8766 (the UI checks):
   `TRIPTRIBE_DATA=$(mktemp -d) python -m uvicorn backend.app:app --host 127.0.0.1 --port <yours>`
4. Look at your screens with Playwright at 390×844, device scale 2. Seed data through the API first, for example: set a profile with `POST /api/profile` and create a trip with `POST /api/trips`.
   - Compare each screen with the mockup PNG and iterate until it matches the reference.
   - Unmocked screens should feel like the same app.
   - Check that the page has no console errors.
5. Keep `python -m unittest discover -s tests` and `npm run test:web` passing.
   - Put pure logic (formulas, ranking, projection maths) in a `.js` file with a `node:test` file beside it, named `*.test.js`.
   - The backend builder adds Python tests.
6. Commit on your worktree's branch with clear messages, ending each with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
   - **Never stage `web/public/app.js`.**
   - Don't merge, push, or touch other branches.

## Ownership (stay inside your files)

Create and edit only the files your assignment lists. Read anything.

Never edit:
- `web/src/main.jsx`, `web/src/kit/*`, `web/src/app/*`
- `web/public/tt.css`, `web/public/tt/*.css` outside `tt/screens/<yours>.css`
- `tools/ui_check.py`, `package.json`
- another builder's files

If you need a change in a shared file, a new route, or a backend field that isn't listed, say so in your final report and work around it meanwhile.

## Your final report

Keep it short:
- what you built, screen by screen
- the files
- the commits
- screenshots you took, with their paths
- anything the integrator must do (shared-file changes, routes, backend fields)
- what you could not finish
