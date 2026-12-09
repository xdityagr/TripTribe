# TripTribe design overhaul: design

Date: 10 December 2026
Status: owner's decisions folded in; waiting for approval of the document
Reference mockups: `docs/superpowers/specs/2026-12-10-design-overhaul/`
- `home.png` / `home.html`: Home (full scroll) and the Trips tab
- `plan.png` / `plan.html`: the five-step Plan a trip flow
- `trip.png` / `trip.html`: on the trip (Plan, Today, Money, a place page, Map)

The `.html` files open standalone in a browser. Their CSS is the exact visual spec: sizes, colours, masks, blur values. Where this document and a mockup disagree on a visual detail, the mockup wins. Where they disagree on behaviour, this document wins.

## 1. Intent

TripTribe is an India-first trip planner: plan a trip to an Indian city, run each day on the road, split money with friends, and keep the memories. It works today, but it looks like a prototype. The owner wants it to feel like a polished, finished product that someone would pick over the big travel apps because it is calmer, more beautiful and more alive.

This pass is about how the app looks, moves and guides people. What the app can do stays roughly the same. Planning logic will change a lot later; the design system has to outlive that.

## 2. The owner's seven rules (non-negotiable)

1. Real SVG icons only, drawn to one consistent standard. No emoji or text standing in for icons, nothing that looks AI-generated.
2. Proper typography with a clear hierarchy.
3. Every control custom built: no native-looking selects, date inputs, checkboxes or ranges.
4. iOS-like micro-animations.
5. Acrylic, frosted or liquid glass is welcome.
6. Photos wherever a person would expect one.
7. Intuitive, guided UX. No robotic modals full of fields. Planning should feel alive, and onboarding should help.

## 3. Goals, non-goals, anti-goals

**Goals**
- Every screen in the reference mockups built to match, in the running app, on a phone.
- One design system (tokens, components, motion) that the remaining screens are built from.
- Every capability the app has today still has a home (section 9).
- Light mode first; the tokens are built so dark mode is a token swap later.

**Non-goals**
- New planning intelligence, booking, payments or OCR integrations.
- Rewriting the backend. It changes only where section 10 says so.
- A native app. This stays a web app.

**Anti-goals** (a failure even if it works)
- Anything from the rejected list in section 5.
- Grey boxes, flat bar charts and plain stat tiles. The owner rejected these three times ("too dull, out of aesthetic").
- Fake content presented as real, such as an invented local with a name and a like count.
- Motion that is slow, bouncy for its own sake, or that blocks input.

## 4. Approaches considered

1. **Reskin the current screens.** Swap the CSS and adjust the markup. It looks fastest, but the new design changes structure: one question per screen, photo headers, glass navbar, tickets and receipts. The three existing CSS files (about 3,000 lines that override each other) would keep fighting it. Not chosen.
2. **New design system and rebuilt screens on the same stack, with motion done by hand.** No new dependencies. But swiping, dragging sheets and card-to-page transitions are hard to make feel iOS-smooth by hand.
3. **As 2, plus the Motion animation library** (the `motion` npm package, formerly framer-motion) for springs, gestures and shared-element transitions. One new dependency of roughly 20 to 35 KB gzipped. **Chosen by the owner**, because smooth iOS-style motion is one of the seven rules and gestures are where hand-rolled animation looks cheap.

The stack stays as it is: React 18, esbuild via `build.cjs` into `web/public/app.js`, FastAPI and SQLite. No CSS framework.

## 5. Visual language (decided with the owner)

**Overall**
- Light, white pages. Colour comes from photos, not from tinted backgrounds.
- Loved, and to be reused as the house style: the boarding-pass ticket (v2), postage stamps, the month-by-month year ribbon, neutral frosted mood tiles, the torn-edge receipt, the admission ticket with a photo stub, and glass strips over photos.
- **Rejected; never use:**
  - pastel, peach or sky colour washes, and gradients sampled from photos
  - coloured icon circles
  - stamps in the header, a route arc, an ink skyline, arch or plane-window frames
  - grey stat boxes and plain progress bars

**Photo melt header.** Used on Home, the trip screens and the place page.
- A photo of the place sits at the top.
- A blurred copy is masked in by an eased ramp, so the photo dissolves into white with no visible band.
- A dark scrim keeps the top text legible.
- Exact recipe: `.melt`, `i.soft`, `b.scrim` and `b.wash` in the mockup CSS, built from the 16-stop eased ramp.
- Avoid stacked `backdrop-filter` layers with hard edges. That caused banding before.

**Glass.**
- The navbar is "liquid glass" (`n2` in the mockup CSS):
  - bar: `rgba(255,255,255,.34)` with `blur(12px) saturate(200%) brightness(1.06)`, inset rim highlights and a sheen
  - active tab: a brighter lens with its label
  - the + button: a glass circle with a coral plus
- Glass on photos (`.glass-w`): `rgba(255,255,255,.2)`, `blur(12px) saturate(160%)`, with an inset white rim.
- **Fallback:** where `backdrop-filter` is unsupported, or the user prefers reduced transparency, use the solid "soft pill" navbar instead (white, soft shadow).

**Colour tokens**

| Token | Value | Use |
|---|---|---|
| ink | `#121317` | text, primary buttons |
| ink-2 | `#4d5260` | secondary text |
| mute | `#8f95a1` | labels, meta |
| line | `#e3e5e9` | hairlines, dashed perforations |
| coral | `#ff6a3d` | the single accent: + button, live states, gems, "just answered" |
| coral-text | `#e2552a` | coral used as text |
| open-green | `#2e9c6a` / `#1f7a52` | open now, within budget |
| surface | `#ffffff` | cards |
| surface-2 | `#f4f5f7` | quiet fills |

**Type**
- **Plus Jakarta Sans** (300 to 800) for UI. Headlines pair 300 light with 800 heavy in one line ("Where to **next?**").
- **Instrument Serif** (regular and italic) for the wordmark, place and city names, editorial lines, and big money figures.
- Small uppercase kickers use 800 weight with letter-spacing of about .14em.
- Numbers use tabular figures and Indian grouping (₹14,320, using the existing `money()` helper).
- Both fonts are OFL-licensed and are bundled locally under `web/public/fonts`. DM Sans is retired.

**Scale.** The mockups are drawn on a 300 × 650 phone. A real phone is about 390 wide, so **multiply mockup pixel sizes by 1.3**: mockup 12px body text becomes about 15.5px. Gutters are 16px in the mockup (about 20px real).

**Shapes**
- Cards have 18 to 26px radii (mockup scale), white, with a hairline ring and a long soft shadow.
- Tickets have punched notches (a radial-gradient mask) and dashed perforations.
- Receipts have zigzag top and bottom (a conic-gradient mask).
- Stamps have perforated edges (a radial-gradient mask).
- Avatars are serif-initial monograms in soft tints, never photos of monuments.

**Icons**
- One SVG sprite, 1.6 to 1.8px stroke, round caps, 24px grid.
- The 65 symbols in the reference HTML are the starting set. They replace the current `Icon` paths in `web/src/ui.jsx`, and the `Icon` component API stays the same.

## 6. Motion

Use Motion's `LazyMotion` + `m` components to keep the bundle small. The values below are starting points; tune them on a real phone.

| Moment | Behaviour |
|---|---|
| Press | Anything tappable scales to .97 on a quick spring (about stiffness 500, damping 30). Never a colour flash alone. |
| Tabs and segmented controls | The active lens slides between options as a shared layout element. |
| Screen push | iOS-style slide in from the right, with the previous screen easing 30% left. About 0.4s on curve `[0.32, 0.72, 0, 1]`. On touch, an edge swipe goes back. |
| Card to page | A photo card grows into the next page's photo header (shared element). Used for trip ticket → trip, place card → place page, and mood tile → list. |
| Sheets | Spring up, drag to dismiss using velocity, rubber band at the top. |
| Plan flow | Each answer "lands" on the ticket with a small pop. The progress dot travels along the dotted route. The building screen checks items off one by one while the trip is being created. |
| Money | Big totals count up when a value changes. A new expense prints onto the receipt from the top. |
| Lists | Items enter with a short stagger (≤ 30ms each, capped at 6 items). |
| Reduced motion | When `prefers-reduced-motion` is set, everything becomes a crossfade or an instant change. |

Motion must never block input, and nothing loops forever except the live "now" dot.

## 7. Navigation

**Bottom navbar** (liquid glass, everywhere except the plan flow and full-screen pages):

| Tab | What it shows | Current route |
|---|---|---|
| Home | discovery | `#home` |
| Trips | your trips | `#trips` |
| Map | the active trip's map, or the current city's places if there is no trip | new |
| Tribe | community | `#community` |
| **+** | starts the plan flow | `#plan` |

**Trip screens** use a glass segmented switch: Plan · Today · Money · People · Journal.
- It replaces today's Itinerary · Today · Discover · Money · People · Journal.
- Discover folds into "Add a place" and the Map (section 9).

**Routes.** Keep hash routing and the existing route names where they still make sense (`trip/<id>`, `join/<token>`, `story/<key>`). Add routes for the new screens as the builder sees fit. Join and story links that people have already shared must keep working.

## 8. Screens

### 8.1 Mocked and approved (build to the reference)

**Home** (`home.png`, left)
- The melt header is a photo of the city you're in.
- Top row: "You're in · Jaipur" and the monogram avatar.
- Greeting: "Good evening, Aanya / Where to **next?**".
- One quiet caption line with the weather and what the photo shows (for example "24° Clear · Hawa Mahal"). No clock time. Name the city only once.
- Ask bar ("Plan 2 days in Kochi…") with a mic, plus quick chips.
- Your next trip as a slim card.
- Popular this season: a big photo card.
- Travel by mood: four frosted photo tiles.
- Weekend from your home city: a photo rail.
- Join a day: community events with a date block and a Join button.
- Hidden gems: rows with a + button.
- Your travel style: a stamps card.

**Trips** (`home.png`, right)
- Next trip as the boarding-pass ticket v2: photo window, from and to codes, dates, how ready the plan is, faces, barcode.
- Further trips as slim rows.
- Memories as oval story bubbles that replay a trip.
- The year ribbon: month by month, with photos on the months you travelled and totals underneath.

**Plan a trip** (`plan.png`). One question per screen. The ticket at the top fills in as you answer, with the field just answered in coral.
1. **Where:** search, plus "Good in December" photo tiles.
2. **When:** a custom calendar that marks holidays and highlights long weekends. The button reads "Continue · 2 nights".
3. **Who:** Solo / Couple / Friends / Family tiles, a count stepper, and a "Plan together" invite link.
4. **Vibe:** interest chips and an Easy / Balanced / Packed pace switch.
5. **Building:** the city photo melt, a live checklist, and a skeleton of Day 1.

**Trip: Plan** (`trip.png`, first)
- Melt header with the city in serif, the dates and faces.
- Day cards with photos, each showing its stops and cost per person.
- A ring and one line: "₹863 each today · ₹1,637 under your daily budget".
- A "to book" ticket with the day's paid places, the number of people, the total and a Book button.
- Weather line, then the timeline: time, a photo card, badges (Indoor, Hidden gem, Golden hour), and the way to get between stops (Walk / Auto with time and price).
- "Add a place to Day 1" at the end.

**Trip: Today** (`trip.png`, second)
- Live "Day 1 of 3" pill.
- Headline: "Lunch is **up next.**"
- Progress segments.
- The next stop as a big photo card with ride options (Walk, best / Auto / Cab, each with minutes and price) and Start walking.
- Later today: the Trip Brain suggestion appears as a dashed slot exactly where the free time is ("40 free min at 2:05 · Bada Bazaar fits here", with a + button). Tap + and it becomes a stop. This was the recommended of three Trip Brain options and is in the Today screen the owner signed off on; the owner never picked between the options explicitly (see the call in section 10).

**Trip: Money** (`trip.png`, third)
- The trip photo melts in behind.
- "Spent so far" is large in serif, with a white glass track and glass category chips.
- "You're owed" card: each friend's monogram and amount, then Settle via UPI and Remind.
- The **trip receipt**: torn edges, one dotted-leader line per expense showing who paid and each person's share, a serif total, your share and a barcode.
- Floating "Scan a bill" glass button.

**Place** (`trip.png`, fourth)
- Melt header with a "1 / 12" photo counter, a kicker ("HERITAGE · UDAIPUR"), the name in serif, and an italic one-line tagline.
- Admission ticket: photo stub "ADMIT ONE", the price in serif, open now, and hours, stay length and indoor.
- Audio guide over a photo, with a play button and a waveform.
- Best time on a photo: a glass strip across the opening hours, with the quiet hours under a glass lens.
- A local tip card.
- Inside photo strip.
- Within a short walk: photo cards with a + button.
- Sticky bar: heart, and "Add to your Udaipur trip · Fits best on Day 1 morning".

**Map** (`trip.png`, fifth)
- Glass search and filter chips.
- Photo pins numbered in visit order, a coral "you" dot, an edge marker for off-screen stops, and the walking route.
- A glass sheet at the bottom with the day's stops as cards.

### 8.2 Not mocked yet

These must be mocked in the visual companion and approved by the owner **before** they are built. Each uses only the system above.

- **Onboarding:** first launch. Name and home city (needed in slice 2), then travel style. This replaces the bare profile form.
- **Who: traveller names, and "claim your seat"** for people opening an invite link.
- **Tribe:** community feed, Join a day, a post composer that is a guided flow (not a form), and requests to join, with accept or decline.
- **People tab:** members, invites and share links, roles, preferences, and group voting on stops.
- **Journal tab:** notes, photos (up to 20), the story share, and export.
- **Profile and travel style:** saved places, travel style, stamps, settings.
- **City guide:** what a mood tile or a city card opens.
- **Change-the-day sheet:** the trip assistant. You say what changed (running late, it's raining, want a lighter day), see a before and after, then apply or undo.
- **Add expense (with Add a bill), Book and Settle sheets.**
- **Where you're staying** (the area picker that sets the trip's base).
- **Budget step:** how the plan flow asks for budget. It isn't in the mocked flow, but Money depends on it.
- **Dark mode:** done last, as a token swap, then checked screen by screen.

## 9. Where today's features go (nothing gets lost)

| Today | New home |
|---|---|
| Discover: search, saved places | Home (ask bar and search), Profile (Saved), heart on the place page |
| City guide (`explore.jsx`) | City guide page (8.2) |
| Plan flow: city, days, travellers, interests, pace | Plan flow steps 1–4 |
| Plan flow: getting around (mode) | Defaults to the city's usual mode. Changed per leg from the ride options on Today, and as a trip-wide default in the People tab preferences. |
| Plan flow: group budget | Budget step (8.2) |
| Plan flow: start point, leave at, return by | "Where you're staying" on the Plan tab (8.2). The times sit with it. Sensible defaults until set. |
| Areas sketch (`areas.jsx`) | Where you're staying (8.2) |
| Itinerary tab: visit, skip, pin, move earlier, remove, balance, undo | Plan tab timeline: swipe a stop for actions, long-press to reorder or pin, and an undo toast |
| Votes | People tab plus a small vote chip on the stop card |
| Free time and options (`planning.jsx`, `/options`) | The dashed gap slot on Today and Plan |
| Rain radar and proposals (`/radar`, preview and apply) | Change-the-day sheet, plus a weather hint on the Plan tab's weather line |
| Trip assistant (`/api/assistant`) | Change-the-day sheet; the ask bar on Home for new trips |
| Money: expenses, splits, balances | Money tab, and the Add expense sheet |
| Notes, photos, bookings | Journal tab. Bookings also show on the "to book" ticket as booked. |
| Read aloud (`readAloud`) | The audio guide play button on a place |
| Download / export | Journal tab and the trip's ⋯ menu |
| Share, revoke, invite, join links | People tab; "Plan together" in the plan flow |
| Stories | Memories on Trips, and the story view |
| Learn / preferences (DNA) | Profile and travel style |
| Community: post, request, accept or decline, report, block, delete | Tribe |

## 10. Data and behaviour behind the mockups

Some approved mockup elements have no data behind them today. Decisions below are marked **[call]** when they are the designer's call (the owner can overrule them while reading). The owner approved small backend additions for these (section 13). Every backend change gets a test in `tests/test_mvp.py`; trips already stored keep loading (missing fields get defaults).

**Travellers and "you"** [call]
- The Who step keeps the tiles and the count, then offers optional names as chips ("Friend 2" until named). The organiser is "you".
- Opening a "Plan together" or invite link asks the joiner which traveller they are ("claim your seat"); that links their browser profile to a member. Unclaimed seats stay plain names.
- Money, votes and faces use those members; "you" is the member linked to the current profile. Existing name lists keep working.
- Needs a small backend addition (member ↔ profile link) and a mockup (8.2).

**Home city and "You're in"** [call]
- Onboarding's first part (name and home city) is mocked and built with Home in slice 2, not slice 8.
- Home cities: the 6 catalogue cities plus about 10 metros (Bengaluru, Mumbai, Delhi, Chennai, Hyderabad, Kolkata, Pune, Ahmedabad, Kochi, Jaipur …) as a static table with coordinates and airport code.
- Travel times from home ("3 h by road", "1 h 15 m flight") are estimates from distance (road under about 450 km, flight above) and shown with "about".
- "You're in" comes from browser geolocation, asked in context, snapped to a catalogue city only within about 40 km. Otherwise you're "at home": the header shows your next trip's city ("Udaipur · in 15 days"), or the season's pick if there is no trip, and the caption says so.

**Editorial data** [call]
Written into `backend/catalog.py` and labelled indicative, like the 42 existing places:
- national public holidays for 2026 and 2027, and the long weekends they make
- best months per city (drives "Good in December" and "Popular this season")
- each city's usual way of getting around
- a typical day cost per city ("from ₹2,600 a day")
- what each photo shows, for the real photos (section 13)

**Weather now** [call] The weather endpoint also returns current temperature and condition (Open-Meteo already offers it).

**Getting between stops** [call]
- The engine walks legs under about 1 km and uses the trip's mode for the rest, so a day mixes Walk and Auto as in the mockup. Small engine change with a test.
- The ride options on Today (Walk / Auto / Cab) show time and price for that leg and open directions in that mode. Picking one does not reschedule the day.

**Reorder and the Trip Brain slot** [call] Two small API additions: move a stop to any position (one undo step for the whole move), and add a place at a given position (so + on the gap slot lands exactly there).

**Trip list** [call] `/api/home` returns members, budget and spend per trip, for the ticket, "% ready" and the year ribbon.

**Book, Settle, Scan** [call]
- **Book** opens a sheet listing the day's paid entries. Each can be marked booked (recorded with the existing booking action) and added as an expense in one tap. No outside booking links until the catalogue has them.
- **Settle via UPI** records the payment as settled. If the person being paid has added a UPI ID (optional, on their traveller seat), it also opens the UPI app with the amount filled in. Otherwise the button reads "Mark as settled".
- **Scan a bill** becomes **Add a bill**: a camera or photo picker plus amount entry by hand. There is no text recognition.

**Local tip** [call]
- The tip card shows a real Tribe post linked to this place (a "Hidden gem" or "Travel story" post), with the poster's name and month. There are no "found this useful" counts until such votes exist.
- When there is no post, the card becomes "Good to know", with the place's editorial note and no person.

**Still derived, no new data** [call]
- Best time comes from opening hours (the first one to two hours are "usually quieter") and is labelled as an estimate.
- The audio guide reads the place's note aloud with `readAloud`.
- "Start walking" opens Google Maps directions.
- "Remind" opens the Web Share sheet.
- "% ready" is the builder's formula: days with stops, plus dates, people and budget set.

**Trip Brain** [call] It is the dashed gap slot (option A). This was the recommendation, and it is what the approved Today screen shows.

## 11. Constraints

- Windows dev machine. The project is **not a git repo** yet.
- Build with `npm run build` (`build.cjs`). Serve with `npm start` (uvicorn on 127.0.0.1:8765).
- `tests/test_mvp.py` (Python unittest) must keep passing.
- Each of these needs the owner's explicit OK at the moment it happens, with what, where from, and the size:
  - downloading fonts
  - `npm install motion`
  - any map library or tile source
  - any photo download
  - any certificate or tunnel tool

  They are not pre-approved by this document.
- **Testing** [call]
  - Each slice is reviewed in a phone-sized browser window on the PC. localhost counts as secure, so location and share work there.
  - Trying it on a real phone (which needs HTTPS on the local network) is set up when the owner asks, with their OK for the tool.
  - The app gets a web manifest and safe-area handling so it can be installed to the home screen. The custom edge-swipe back runs only when installed; in a browser tab, the browser's own back gesture is used.
- Accessibility:
  - Every icon-only button has an `aria-label`.
  - Text over photos always sits on a scrim.
  - Touch targets are at least 44px real.
  - Visible focus rings for keyboard use.
  - Reduced motion and reduced transparency are honoured.
- Performance:
  - Keep live `backdrop-filter` layers to about three on screen at once.
  - Lazy-load images below the fold.
  - Keep the JS bundle growth to the Motion library and new code.

## 12. Build order

Each slice ends with the owner trying it in the running app before the next starts. Screens marked "mock first" are mocked and approved before they are built.

1. **Foundations:**
   - fonts, tokens and the icon sprite
   - glass navbar with fallback, app shell, screen transitions
   - base controls: button, chip, segmented switch, stepper, calendar, sheet, toast
   - web manifest and safe areas
2. **Photos round 1** (section 13), then **Home**, plus the first part of onboarding (name, home city) — mock first.
3. **Trips.**
4. **Plan a trip,** including the budget step and traveller names — mock first.
5. **Photos round 2**, then **Trip: Plan, Today and Money,** plus the Add expense, Book and Settle sheets — mock first.
6. **Place page.**
7. **Map.** Its map technology is decided at the start of this slice.
8. **The remaining section 8.2 screens,** each mocked and approved first.
9. **Desktop layout,** as decided in section 13.
10. **Dark mode.**
11. **Clean-up:** remove the old CSS files and dead components.

Old and new screens coexist during the build. The new styles must not depend on the old CSS, which is deleted in the last slice.

## 13. Owner decisions (10 Dec 2026)

1. **Backend scope: small additions approved.** The section 10 additions go ahead, each small and tested, with existing trips still loading. There are no booking, payment or text-recognition services.
2. **Photos: replace the AI artwork with real photos.**
   - The 8 destination images are AI-generated, so they are replaced with real photos under a free licence (for example Wikimedia Commons or Unsplash).
   - Each photo's source, author and licence is recorded in a credits file, and credits are shown in the app where the licence asks for it.
   - Every download batch is asked for first, with the source and size.
   - Round 1, before slice 2: the 6 destination cities and the home-city metros. Round 2, before slice 5: the main places, about 42, plus a few "inside" shots for the places with galleries.
   - Until a real photo exists, the AI artwork may still be used, but never with a landmark caption or in a gallery.
   - Photos are resized to WebP (about 1600px and 800px wide). Files are kept under `web/public/photos/`, one per city and one per place id. Places without their own photo fall back to their city's photo, uncaptioned.
3. **Desktop: phone first, desktop later.** Until then, desktop shows a centred phone-width column. A designed desktop layout is mocked and approved per screen, then built in slice 9.
4. **Running it:** when the build is done, the owner wants it started locally.

## 14. Left to the builder

- Component structure, file layout, state management, and how old and new CSS stay apart during the build.
- Exact spring values, within section 6.
- How the plan flow's ticket and the building screen tie into the existing `POST /api/trips` call.
- Data shapes for the section 10 additions, and how stored trips are given defaults.
- Visual checking: Playwright screenshots at about 390 × 844, compared by eye with the reference.
