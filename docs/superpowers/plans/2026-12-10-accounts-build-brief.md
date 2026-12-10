# Accounts build brief: four builders in parallel

The owner wants TripTribe to have accounts, findable people, a social Tribe feed and a beautiful first open. Four builders work at the same time. Each works in its own git worktree, on its own files, and the integrator merges them. Read this whole brief before you start.

**The design is the authority:** `docs/superpowers/specs/2026-12-10-accounts-and-tribe-design.md`. Read all of it. It holds the API contract every builder codes against.

**Conventions, quality bar, kit and app APIs:** read `docs/superpowers/plans/2026-12-10-build-all-brief.md`, these sections: "What TripTribe is", "The owner's quality bar", "Conventions", "The kit", "The app layer", "How to work" and "Your final report". They all still apply, with these updates:

- **The old UI is gone.** There is no `style.css` or `legacy.css`, and the generated `/<city>.webp` images are gone too.
- **Photos.** `cityPhoto()` now returns real photos as `{src, small, caption, position, credit, fallback}`.
  - `position` is the photo's focus point for `background-position`.
  - `small` is an 800 px copy, for tiles and thumbnails.
  - `photoCredits()` lists the credits.
- **`app/common.jsx`** has `Avatar({ name, src, size, you })`. Use it for every person: it shows the photo, or the monogram when there isn't one.
- **`app/images.js`** has:
  - `shrinkImage(file, {max, quality})`, which returns a WebP Blob;
  - `uploadImage(path, blob, onProgress)`, which POSTs the raw body to `/api/<path>` and returns the JSON;
  - `fitWithin`.
- **Screens are lazy chunks.** `main.jsx` and `lazy.js` handle this, so you don't need to do anything.
- **The build writes `web/public/app.js` and `web/public/chunks/`.** Never stage either of them.
- **New packages are already installed:** `firebase` (the JS SDK), `uqr` (a QR code as an SVG path or matrix) and `firebase-tools` (local emulator). Don't install anything else without saying why in your report.

**What the owner asked for,** in their words: "add google/mobile number/email authentication… a first time open screen, thats beautiful and asks for user to sign up", "splash screen also looks very weird and ugly, fix that", "more profile customizations, proper database hosting… user base… so we can easily search up id's to add on a trip… for the tribe building thing", "posting… the images, posts, likes, comments, sharing the trip… for the tribe page", "profile pics", and stories on Tribe. They hold a high design bar and will review everything at the end, so make it feel finished, not like a prototype.

## Routes

These are wired in `main.jsx`. Don't edit that file.

- **New routes:**
  - `welcome`
  - `user/<username>`: `UserProfile({username})`
  - `people` and `people/<section>`: `PeopleSearch({section})`
  - `activity`
  - `post/<id>`: `PostDetail({id})`
- **No navbar** on: plan, onboarding, place, story, join, welcome, user, people, activity, post.
- **First run.** `main.jsx` calls `firstRunView(data, root)` from `app/firstrun.js`, which returns `"welcome"`, `"onboarding"` or `null`. It also calls `onBoot({reload, go, notify})` once, before the first `/api/home`. The first-run builder owns this module.
- **Splash.** `main.jsx` renders `Splash({failed, onRetry})` from `screens/Splash.jsx` until `/api/home` arrives.

## Testing with accounts

- **The quick way.** The backend builder adds `POST /api/auth/dev {name, username, email?}`, which is enabled only with the environment variable `TT_DEV_AUTH=1`. Every builder uses it to sign in as test users, and you can make several users from separate browser contexts. Until the backend branch is merged, build the UI and logic against the contract; once it lands, merge it to test for real.
- **Real Firebase flows.** The first-run builder runs `npx firebase emulators:start --only auth --project demo-triptribe`, using its own config with UI disabled, and starts the backend with these environment variables:
  - `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:<port>`
  - `FIREBASE_PROJECT_ID=demo-triptribe`
  - `FIREBASE_API_KEY=demo-key`
- **The integrator merges each branch into `design-overhaul`.** When the backend branch is merged, the others are told so. Then run `git merge design-overhaul` in your worktree, keeping clear of other people's files.

## Ports

Never use 8765 (the owner's server) or 8766 (the UI checks).

| Builder | App | Emulator |
|---|---|---|
| BACKEND | 8780 | — |
| FIRST-RUN | 8781 | auth on 9199, hub 4499, logging 4599 (UI disabled) |
| PEOPLE | 8782 | — |
| FEED | 8783 | — |

## Assignments

### BACKEND: accounts, people, feed, media, Postgres, Vercel

**You own** `backend/**`, `tests/**`, `requirements.txt`, `firebase.json`, `.firebaserc`, `vercel.json`, any Vercel entry point (for example `api/`), `.gitignore`, the `scripts` block of `package.json` (scripts only), and a new "Accounts and deploying" section of `README.md`.

Build in this order and commit after each step, because the other builders are waiting on the earlier steps:

1. **Store, accounts and profile.**
   - Store: a small data layer that works on SQLite locally and on Postgres when `DATABASE_URL` is set.
     - Rows come back as dicts. Write placeholders and upserts once, for both databases.
     - The `user` column is reserved in Postgres, so quote it or rename it with a migration.
     - Existing SQLite databases, including the owner's `data/trips.sqlite3`, must migrate in place without losing data.
   - Sessions, accounts and the auth endpoints, including dev auth, as the spec describes.
   - The new `/api/home` fields.
   - Profile fields, the username check and the avatar.
   - Media storage: local files under `DATA/media` served at `/media/<key>` with long caching, and Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set.
   - Images:
     - Pillow guards against decompression bombs.
     - Every image is re-encoded, which strips EXIF and GPS.
     - Uploads are limited to 4 MB.
2. **People, tribe, trip invites and activity.**
3. **Feed:** media upload, photo and trip posts, likes, comments, delete, copy a trip, `/api/feed`, `/api/stories`, and activity for likes and comments.
4. **Postgres for real.** `pip install pgserver`, a pip-installable Postgres that works on Windows, and run the whole Python suite against it (for example `TT_TEST_DATABASE_URL`). Fix every difference.
5. **Vercel.** Add `vercel.json` and an entry point so `/api/*` and `/media/*` reach FastAPI and `web/public` is served as static files.
   - Read the `vercel:vercel-functions` and `vercel:vercel-storage` skills, plus Vercel's FastAPI docs, for current conventions.
   - Add `psycopg[binary]` and `PyJWT[crypto]` (or what you chose) to `requirements.txt`.
   - Nothing on Vercel may write to local disk outside `/tmp`.
   - **Do not deploy or create any account.**

Requirements across all the steps:

- Check authorisation on every endpoint: no reading or changing another user's trips, posts, comments, media or invites.
- Cap text lengths, rate-limit posting and comments per user (a simple limit), and moderate text with `moderate.py`.
- Keep every existing endpoint and test working, and write Python tests for every new endpoint and rule, including the guest-to-account merge and the privacy settings.

### FIRST-RUN: splash, welcome, sign-in and onboarding

**You own:**
- `web/src/screens/Splash.jsx`, `Welcome.jsx` and `Onboarding.jsx`
- `web/src/screens/welcome/**`, plus a new `web/src/screens/onboarding/**` if you want one
- `web/src/app/auth.js`, which you create, and `web/src/app/firstrun.js`
- the boot splash markup and inline critical CSS in `web/public/index.html`, and nothing else in that file
- `web/public/tt/screens/welcome.css` and `onboarding.css`
- the `.tt-splash*` rules in `web/public/tt/screens/app.css`, which you may move into `welcome.css`

**Splash and boot.**
- Make the splash beautiful: the logo mark (from `web/public/icons/`, or redrawn as SVG) and the wordmark, with a short, iOS-like reveal.
- The static boot splash in `index.html` must look identical, so there is no flash between the HTML loading and React taking over.
- Respect reduced motion, and show a retry on failure.

**Welcome.**
- Full-screen real city photos that crossfade with a slow drift, a serif headline and a short line.
- Glass or solid buttons: Continue with Google, Continue with email, and Phone only when `data.auth.phone`.
- A quiet "Look around first", which sets the guest flag.
- When the welcome is opened on purpose, for example from Profile's "Create your account", it shows the sign-in options and "Not now" instead.

**`app/auth.js`.**
- Load `firebase/app` and `firebase/auth` with dynamic `import()`, so the SDK stays out of the first load.
- Read the configuration from `data.auth`, and call `connectAuthEmulator` when `data.auth.emulator` is set.
- Google uses a popup and falls back to a redirect if the popup is blocked.
- Email uses a link that returns to `/#welcome`, with the email remembered in localStorage.
- Exchange the ID token at `POST /api/auth/firebase`, then sign the Firebase client out, because the backend session is what counts.
- Show helpful errors, and add tests for any pure logic.

**`firstrun.js`.**
- `firstRunView` returns:
  - `"welcome"` for a fresh guest: no account, no home, and the guest flag not set;
  - `"onboarding"` when the profile is incomplete. For an account that means no username or home; for a guest, no home.
- Shared links (join, story, post, user) always open.
- `onBoot` completes an email link if there is one, then cleans the URL.

**Onboarding.**
- Redesign it so it is beautiful and guided.
- Accounts: name (prefilled from Google), @username (live availability check, with suggestions when the name is taken), an optional photo (`shrinkImage` then `uploadImage("avatar", …)`), home city, then travel style.
- Guests: name, home and style.
- Keep what the current onboarding does well: home city search with airport codes, and the travel styles.

### PEOPLE: profile, people search, tribe, trip invites and activity

**You own:**
- `web/src/screens/Profile.jsx` and `web/src/screens/profile/**`
- `UserProfile.jsx`, `PeopleSearch.jsx` and `Activity.jsx`, plus a new `web/src/screens/people/**`
- `web/src/screens/trip/PeopleTab.jsx` and `web/src/screens/trip/people-*`
- `web/src/screens/home/Header.jsx`, for the bell only
- `web/public/tt/screens/profile.css`, `people.css` and `account.css` (put the bell's styles in `account.css`)

**Profile.**
- The account header: the cover photo (`cityPhoto(cover)`), avatar, name, @username, bio, languages, and stats for trips, tribe and posts.
- **Edit profile**, at `profile/edit`:
  - photo upload with a preview, and remove;
  - a cover picker using the city photos;
  - name, @username with live availability, bio (160 characters with a counter), home, and language chips;
  - privacy, using the kit's Segmented or custom controls.
- Settings:
  - the email you signed in with;
  - Sign out;
  - "Photo credits", a sheet built from `photoCredits()` with authors, licences and links.
- Guests get a beautiful "Create your account" card that calls `go("welcome")`.
- Keep the passport, stamps and saved sections, tuned for accounts.

**People** (the `people` route).
- Search by @username or name, with results that use the Avatar component and show the relation.
- Incoming requests (accept or decline) and your tribe, with suggestions from people you have travelled with.
- "Show my code": a QR code of your profile link, drawn as SVG with `uqr`.
- Share your profile link with `navigator.share`, copying it as a fallback.

**User profile** (`user/<username>`).
- Cover, avatar, name, @username, bio, home, the travel-style stamp and stats.
- Actions: Add to tribe / Requested / In your tribe; "Add to a trip", which opens a sheet of your trips; Share.
- A grid of their recent posts that opens `post/<id>`.
- States for a private profile and an unknown user.

**Trip People tab.**
- Add people by @username: a search sheet with tribe members you can add in one tap.
- Pending invites, with states, plus everything the tab already does (seats, UPI, rename).

**Activity.**
- Grouped by "New" and "Earlier".
- Actions inline: accept or decline tribe requests and trip invites; tapping a like or comment opens the post.
- Mark everything read when the screen opens.

**Home header.** A bell with an unread dot (`data.unread`) that opens `activity`.

### FEED: the Tribe feed, posts, comments, stories and trip sharing

**You own:**
- `web/src/screens/Tribe.jsx` and `web/src/screens/tribe/**`
- `PostDetail.jsx`, plus a new `web/src/screens/feed/**`
- in `web/src/screens/trip/shell-parts.jsx`, only the ⋯ sheet, where you add "Share to Tribe"
- `web/public/tt/screens/tribe.css` and `feed.css`

**Tribe header.** A bell with an unread dot (opens `activity`), a people search (opens `people`), and compose.

**Stories row.** Oval photo bubbles.
- The first is "Your story", which picks one of your trips and shares its story.
- The others come from your tribe and your city, and open `story/<key>`.

**Scope.** City / Your tribe, with the city chips.

**Post cards.**
- The author's Avatar and name link to `user/<username>`.
- Photos: a swipeable carousel with dots.
- Double-tap to like, with a heart burst.
- A like button with a springy count, comments (open `post/<id>`), and share (`navigator.share` of `/#post/<id>`).
- The ⋯ menu stays.

**Trip cards.**
- A photo, the days, and the first stops.
- "Copy this trip" calls `/copy`, then `go("trip/<id>")`.

**Composer.**
- A new photo post: pick up to 6 photos, shrink each with `shrinkImage`, and upload it to `media`, showing progress per photo.
- A caption, a city or place tag, and visibility (city / tribe).
- Every existing post kind keeps working.

**Post detail.**
- The full post with its comments: avatars, time, and delete for your own (or anything on your post).
- A sticky comment bar.
- Empty, loading and error states.

**Share to Tribe** in the trip's ⋯ sheet opens the composer with the trip attached. Pass it through `sessionStorage["tt.tribe.share"] = {trip: id}`, then `go("community")`.

**Pagination.** Infinite scroll with the cursor, and pull-to-refresh only if you can make it feel native.

## Ownership

Create and edit only your own files. You can read anything.

**Never edit:**
- `web/src/main.jsx` or `web/src/kit/*`
- `web/src/app/*`, except the files you were given
- `web/public/tt.css`, or anything in `web/public/tt/*.css` outside your own screens
- `tools/ui_check.py`
- `package.json`, apart from the backend builder's scripts
- another builder's files

If you need something from a shared file, say so in your report and work around it in the meantime.

## Your final report

Short:
- what you built, screen by screen or endpoint by endpoint
- the files and the commits
- test counts
- screenshot paths
- anything the integrator must do
- what you could not finish
