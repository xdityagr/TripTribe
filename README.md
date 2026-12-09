# TripTribe

A local multi-destination travel planner with a React frontend, a Python FastAPI backend and SQLite persistence. The included production browser bundle and artwork run without a Node installation or API keys.

## Run locally

From the project root:

```sh
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8765
```

Open http://127.0.0.1:8765. The local API reference is at /docs. To rebuild the browser bundle after editing web/src, install the dependencies with npm install and run npm run build. Run backend tests with python -m unittest discover -s tests.

## Design system and checks

The app is being redesigned screen by screen; the plan is in docs/superpowers/specs/2026-12-10-design-overhaul-design.md. Open http://127.0.0.1:8765/#kit in a phone-sized window to see the new design system: type, colours, icons, buttons, chips, segmented controls, stepper, calendar, photo melt, sheet and toast. New styles live in web/public/tt/ and use `tt-` class names; the old stylesheets load into a lower CSS layer through web/public/legacy.css, so the new styles always win.

- `npm run test:web` runs the browser-logic unit tests (calendar, routes, motion, photo melt).
- `python tools/ui_check.py all` builds nothing; run `npm run build` first. It starts its own server on port 8766 with a throwaway database, drives Chromium through Playwright at phone size, and checks keyboard use, the navbar, reduced motion and transparency, back and forward, and swipe back. Screenshots go to tools/shots/. Install Playwright once with `python -m pip install playwright` and `python -m playwright install chromium`.

## Try a complete trip

On Explore, choose a city from the photo strip. Open **Area map** on mobile or use **Area preview** beside the featured destination on desktop. Select a neighbourhood to inspect its places, compare two areas, then choose **Start my trip here** to carry the first listed landmark into the planner. The illustrated guide works offline after loading. **Street map** opens an online OpenStreetMap view centred on the landmark.

1. Open **Plan a trip** for the guided planner, or browse a destination and choose **Plan this trip**. Pick the start date on the calendar, set the trip length, add companions, and choose interests, pace and transport. **Fine-tune your itinerary** includes the starting point and daily travel window. Draft choices survive a refresh in the same tab. The heart on a destination card saves it in this browser.
2. Open the itinerary, inspect the route diagram, pin a stop and vote. Try a new stop from Discover. Move a stop earlier, remove it or compare mode estimates.
3. In Today, mark a visit, simulate rain or a delay, preview the revised day and apply or undo. Check the forecast, ask the assistant or find a visit that fits a free window including the return journey.
4. Use People to copy an editor invite into a second browser profile. Give group members preferences and balance a day using interests and votes. Use Community to propose a shared day, buddy outing, carpool, discovery or story. Hosts can accept or decline requests.
5. Record an expense for selected participants. The ledger preserves exact paise and calculates settlements. Save a note or photo in Journal, create a shareable snapshot, and save pace preferences for the next trip. The itinerary downloads as an offline text file.

## Data, integrations and operating scope

The 42 starter places have indicative hours, durations, fees and descriptions. The five transport estimates use coordinates, mode-specific speeds and cost assumptions. The schematic connects actual catalogue coordinates. Directions open in Google Maps. Opening-day exceptions, current venue prices, road conditions, live traffic, transit timetables and verified accessibility need provider or editorial data. Promotional destination artwork is AI-generated.

Weather uses the public Open-Meteo endpoint when reachable. Check commercial licensing before a public launch. Optional local AI uses Ollama on 127.0.0.1:11434. Set TRIPTRIBE_OLLAMA_MODEL to an installed model name before starting the server. Commands fall back to local intent rules when the model is unavailable. Both paths generate previews through the same planner. Speech input and audio narration depend on browser support.

This instance uses browser-bound profiles, private photo storage inside SQLite, revocable story links and bearer invitations. Collaborators share trip editing access. Replacing an invite stops new joins through the previous link. Existing memberships persist. Browser cookies identify profiles, so use separate browser profiles to try collaboration. Loopback links work on the machine running the server.

Public posts are scoped to this instance. Safety reports and reported posts are held for local review. Run python -m backend.moderate list, then python -m backend.moderate approve POST_ID or python -m backend.moderate remove POST_ID after review. For public operation the social and ride features need verified identities, staffed moderation and escalation, transport-specific review and production account recovery.

Trip data lives in data/trips.sqlite3. Override the directory with TRIPTRIBE_DATA. Keep the database private. The local MVP supports single-destination trips across six cities. Multi-city connections within one itinerary, live booking/payment processing, continuous GPS, native mobile clients and background push are future work.
