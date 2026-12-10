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

The design is in docs/superpowers/specs/2026-12-10-design-overhaul-design.md. Open http://127.0.0.1:8765/#kit in a phone-sized window to see the design system: type, colours, icons, buttons, chips, segmented controls, stepper, calendar, photo melt, sheet and toast. Styles live in web/public/tt/ (tokens in tokens.css, one file per screen in screens/) and use `tt-` class names.

- `npm run test:web` runs the browser-logic unit tests (calendar, routes, motion, photo melt, the map's maths and ranking, and more).
- `python tools/ui_check.py all` builds nothing; run `npm run build` first. It starts its own server on port 8766 with a throwaway database, drives Chromium through Playwright at phone size, and checks keyboard use, the navbar, reduced motion and transparency, back and forward, and swipe back. Screenshots go to tools/shots/. Install Playwright once with `python -m pip install playwright` and `python -m playwright install chromium`.

## Try a complete trip

1. **First open.** The welcome offers Google, an email link, or **Look around first** as a guest. Onboarding asks your name, a username (with an account), your home city and a travel style.
2. **Home.** The photo header follows where you are (the round locate button), or any city you pick by tapping the city name; otherwise your next trip, your home city, or the season's pick. Type "Plan 2 days in Jaipur" in the ask box, or start from a chip, a mood or a weekend idea.
3. **Plan a trip** (the + in the navbar): where, when, who, the vibe and a daily budget, then the plan.
4. **The trip.** Plan shows the days and stops and what to book. Today says what's next, how to get there and lets you change the day (running late, rain, a lighter day) with a before and after. Money splits bills and settles up. People has the invite link and seats. Journal keeps notes, photos and a shareable story.
5. **Map.** Search anything in India, turn on one layer (sights, food, cafés, stays, nature, shopping, transport, essentials), see Tribe picks, or show a trip's day as numbered stops joined by the route. A place card has Directions (Google Maps), Share, Save and, for places in our guide, Add to trip.
6. **Tribe and people.** City feeds and your tribe's posts, stories, likes and comments. Find people by username or QR code and build your tribe; add them to trips.
7. **Profile.** Your traveller passport, travel style, saved places and settings.

Collaboration needs two identities: use a second browser profile (or a second account) to join a trip or a tribe.

## Data, integrations and operating scope

The 42 starter places have indicative hours, durations, fees and descriptions. The five transport estimates use coordinates, mode-specific speeds and cost assumptions. The schematic connects actual catalogue coordinates. Directions open in Google Maps. Opening-day exceptions, current venue prices, road conditions, live traffic, transit timetables and verified accessibility need provider or editorial data. Promotional destination artwork is AI-generated.

The Map draws OpenFreeMap vector tiles (OpenStreetMap data, no key) with MapLibre GL, which loads only when the Map opens. Search and "what's around" go through this server to komoot's free Photon service (no key, a generic User-Agent, nothing about the person): answers are cached for everyone, a day for search and a week for places around (an hour when empty), each person is throttled, and all visitors together send Photon at most 1,500 questions an hour. Map data © OpenStreetMap contributors.

Weather uses the public Open-Meteo endpoint when reachable. Check commercial licensing before a public launch. Optional local AI uses Ollama on 127.0.0.1:11434. Set TRIPTRIBE_OLLAMA_MODEL to an installed model name before starting the server. Commands fall back to local intent rules when the model is unavailable. Both paths generate previews through the same planner. Speech input and audio narration depend on browser support.

This instance uses browser-bound profiles, private photo storage inside SQLite, revocable story links and bearer invitations. Collaborators share trip editing access. Replacing an invite stops new joins through the previous link. Existing memberships persist. Browser cookies identify profiles, so use separate browser profiles to try collaboration. Loopback links work on the machine running the server.

Public posts are scoped to this instance. Reporting a post needs an account and hides it for the person who reported it straight away; once three accounts report it, it is hidden for everyone and held for review. Run python -m backend.moderate list, then python -m backend.moderate approve POST_ID or python -m backend.moderate remove POST_ID after review. For public operation the social and ride features need verified identities, staffed moderation and escalation, transport-specific review and production account recovery.

Trip data lives in data/trips.sqlite3. Override the directory with TRIPTRIBE_DATA. Keep the database private. Trips are planned for the six guide cities (Delhi, Jaipur, Kochi, Mysuru, Panaji, Udaipur); Home, the Map and profiles know more cities than that. Multi-city connections within one itinerary, live booking/payment processing, continuous GPS, native mobile clients and background push are future work.

## Accounts and deploying

Guests can still plan without an account. Signing in with Google or an email link keeps everything they made: a guest's trips, posts and photos move into the account, including an account first made in another browser. An account adds a username, profile photo and cover, people search, the tribe, adding people to trips by username, photo posts, likes and comments.

The server signs in through the triptribe-auth Firebase project out of the box. Its public web config is in backend/firebase_web.json. In the Firebase console under Authentication, enable the Google and Email link providers, and list every domain the app is served from under Authorized domains (localhost is there by default).

To try sign-in with throwaway accounts, use the Firebase Auth emulator. It needs no Firebase login, because demo- projects never reach Google:

```sh
npm run emulators        # the Auth emulator on 127.0.0.1:9099 (project demo-triptribe)
npm run start:emulator   # this server on 127.0.0.1:8765, using the emulator, with its data in data/emulator
```

`python -m backend.dev --port 8780` runs the second one on another port. For scripts, TT_DEV_AUTH=1 enables `POST /api/auth/dev {name, username}`, which signs in without Firebase. Dev sign-in stays off on Vercel whatever the setting.

Tests: `npm run test:py` runs the Python suite on SQLite. `npm run test:pg` runs it on a throwaway Postgres, which comes from one of three places: `pip install pgserver` (Python 3.12 or older), TT_PG_BIN pointing at a folder with initdb and pg_ctl, or TT_TEST_DATABASE_URL naming an empty database.

| Variable | What it does |
| --- | --- |
| DATABASE_URL | Postgres connection string; use the pooled one. Required on Vercel. Without it the server uses SQLite in data/. |
| BLOB_READ_WRITE_TOKEN | Vercel Blob store (public) for profile and post photos. Without it, photos go to data/media locally, and uploads are refused on Vercel. |
| FIREBASE_PROJECT_ID, FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_APP_ID | Override backend/firebase_web.json. If FIREBASE_PROJECT_ID names another project, none of the file's values are used. |
| FIREBASE_AUTH_EMULATOR_HOST | Accept tokens from the Auth emulator at this host. Ignored in production. |
| TT_DEV_AUTH | 1 enables dev sign-in (never on Vercel). |
| TT_AUTH_PHONE | 1 tells the app to offer phone sign-in. |
| TT_ENV | production makes a server outside Vercel refuse emulator tokens too. |
| TRIPTRIBE_DATA | Local data folder (default data/, or /tmp/triptribe on Vercel). |
| GOOGLE_PLACES_KEY, GOOGLE_MAPS_BROWSER_KEY, GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_MAP_ID | Google Places (server key) and the Maps base map (browser key); the third stands in for either; the optional Map ID switches on Google's vector map. Without a server key /api/places answers 503. Locally these and the caps may also go in .env. See docs/google-maps-setup.md. |
| PLACES_CAP_LIST, PLACES_CAP_DETAILS, PLACES_CAP_PHOTO, PLACES_CAP_FREE | Daily caps on calls to Google per UTC day (defaults 800, 500, 4000, 5000). |

### Deploying to Vercel

vercel.json builds the front end with `npm run build` and serves web/public from Vercel's CDN. api/index.py runs the FastAPI app as one Python function for /api/* and /media/*, in Singapore (sin1), next to the database. Before the first deploy:

1. Add a Postgres database (Neon from the Vercel Marketplace, in Singapore, sets DATABASE_URL; leave Managed Better Auth off, since sign-in is Firebase) and a public Blob store (it sets BLOB_READ_WRITE_TOKEN). The tables are created on first start. If the database is ever moved, move `regions` in vercel.json with it.
2. To bring local data along, first open the local app and sign in, in the browser you planned in, so your guest trips attach to your account (a guest is only a cookie, and that cookie won't reach the new domain). Then stop the server and run `python -m backend.store copy data/trips.sqlite3 "postgresql://..."` against the empty database. Photos saved under data/media stay local: profile and post photos whose address starts with /media/ won't show on the deployment, so upload those again there. Trip and journal photos live in the database and come along. The copy is one-way and can't be undone from Postgres, so keep data/trips.sqlite3 as your backup.
3. Add the deployment's domain to Firebase's authorized domains.

Vercel's disk doesn't keep files, so the function won't start without DATABASE_URL and refuses photo uploads without Blob. .vercelignore keeps local data, tests, docs and the large files in the repo root out of the upload.

Every browser that opens the app becomes a guest, at most 120 new guests an hour from one network address (only a keyed hash of the address is kept). Once an hour the server forgets guests unseen for 7 days who saved nothing; `python -m backend.accounts prune` does it now. A signed-in session ends after 180 days without use, and Settings has "Sign out of all devices". Uploads are limited to 4 MB, under Vercel's 4.5 MB request limit. With DATABASE_URL set, `python -m backend.moderate list`, `approve ID` and `remove ID` work on the live database, for both posts and comments.
