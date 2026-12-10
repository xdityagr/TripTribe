# Accounts, people and the Tribe feed — design

Status: approved by the owner in conversation on 10 Dec 2026 ("Sure go on", "yes go ahead, install and build").

## Why

TripTribe is moving from a one-browser demo to a product people use together. Today every browser is its own anonymous profile (the `tt_session` cookie is the profile id). The owner wants:

- sign-up and sign-in;
- a beautiful first open;
- customisable profiles with photos;
- a real hosted database;
- people you can find by ID and add to trips;
- a social Tribe page with photo posts, likes, comments, trip sharing and stories.

## Constraints (owner's decisions)

- **Free tiers only.** No billing for SMS or anything else.
- **Hosting is Vercel** (Hobby). The front end and the FastAPI backend deploy together.
- **Sign-in is Firebase Authentication** on the free Spark plan, with **Google** and **email link**.
  - Phone OTP needs paid SMS on every provider, so it is built but switched off (`auth.phone: false`) until the owner enables billing.
- **The database is Neon Postgres** (free, created from the Vercel dashboard). Local development and tests keep SQLite. One code path supports both.
- **Images go to Vercel Blob** in production (free 1 GB storage and 10 GB transfer a month; Hobby stops rather than bills when over). Locally they go to `data/media/`.
- **Existing local data keeps working.** The owner's `data/trips.sqlite3` and today's guest cookies must survive the upgrade.
- **The bar is unchanged:**
  - the design quality bar, motion, photos and guided UX;
  - phone first;
  - the first-load JS budget of 140 KB gzipped. The Firebase SDK loads only in the sign-in chunk.

## Approaches considered

1. **Firebase Auth + Neon + Vercel Blob (chosen).** Every piece is free, and Google and email sign-in need no domain or SMTP. The backend stays FastAPI and SQL. Each image upload is one REST call to Blob.
2. **Supabase for everything.** Its built-in email only reaches the project's team unless you add custom SMTP, which needs a domain. Phone sign-in would need Twilio. Free projects pause after a week idle.
3. **Firebase for everything.** Firestore would mean rewriting the trip backend, and Cloud Storage now needs the Blaze plan.

## Accounts and sessions

- **Users and guests.** A *user* is today's `profiles` row (id unchanged). A guest is a user with no linked Firebase account.
- **Session cookie.**
  - The cookie holds a *session token* stored in a `sessions` table that maps it to a user.
  - A legacy cookie (a token equal to a profile id, with no sessions row) is adopted on first sight.
  - The token is rotated on sign-in and sign-out.
  - Flags: HttpOnly, SameSite=Strict, and Secure on https.
- **`POST /api/auth/firebase {idToken}`.** The backend verifies the Firebase ID token:
  - in production, RS256 against Google's securetoken certs, checking aud = project id, iss, exp and sub;
  - against the emulator, unsigned tokens are accepted only when `FIREBASE_AUTH_EMULATOR_HOST` is set and not in production.

  Then:
  - if the Firebase uid is new, it is linked to the current guest, so their trips simply become the account's;
  - if the uid already has an account, the current guest's data (trip access, seats, posts, saved prefs, dna) merges into that account, and the guest row is retired.

  Returns `{account, merged}`.
- **`POST /api/auth/signout`** starts a fresh guest session.
- **`POST /api/auth/dev {name, username, email?}`** is for tests and local building only. It exists only when `TT_DEV_AUTH=1` and never on Vercel. It links or creates an account without Firebase.

## Profile

`/api/home` keeps every field it has today and adds:

```js
account: null | { username, email, provider: "google"|"email"|"phone"|"dev", avatar, cover, bio,
                  languages: [..], privacy: { discoverable: "everyone"|"tribe"|"nobody",
                                              add_to_trips: "everyone"|"tribe"|"nobody" } },
auth: { firebase: {apiKey, authDomain, projectId, appId} | null, emulator: "http://127.0.0.1:9099" | null,
        providers: ["google","email"], phone: false },
unread: 0   // activity items not yet seen
```

- **`POST /api/profile`** also takes `username`, `bio`, `languages`, `cover` and `privacy`.
  - `username` is for accounts only. It is 3–20 characters of `[a-z0-9._]`, cannot start or end with a dot, is unique case-insensitively, and a reserved list is refused.
  - `bio` is up to 160 characters.
  - `cover` is the name of a city in the photo set.
- **`GET /api/username?u=`** returns `{available, reason?}`.
- **`POST /api/avatar`** takes a raw image body (at most 4 MB):
  - the server applies the EXIF orientation, strips all metadata, centre-crops to a square, and writes a 256 px WebP;
  - it returns `{avatar}`;
  - `{remove:true}` clears it.

## People and the tribe

- **Your tribe** is the people you travel with: mutual connections made by a request and an accept. Anyone you have shared a trip with appears under "suggested".
- **`GET /api/people?q=`** is for signed-in users only, needs at least 2 characters, and returns up to 20 results matching username or name prefix.
  - It respects `discoverable` and blocks.
  - Each result is `{username, name, avatar, home, relation}`, where `relation` is `self|tribe|requested|incoming|none`.
- **`GET /api/users/{username}`** returns the public profile: name, avatar, cover, bio, home, style, languages, counts (trips, tribe, posts), relation, `can_add`, and recent public posts.
- **`GET /api/tribe`** returns `{members, incoming, outgoing, suggested}`.
- **`POST /api/tribe {username, op: request|accept|decline|cancel|remove}`** changes a connection.
- **`POST /api/trips/{tid}/add {username}`** sends a trip invite. It needs edit access to the trip and respects the invitee's `add_to_trips`. The invitee sees it in Activity; accepting grants access and offers a seat.
- **`POST /api/invites/{id} {op: accept|decline}`** answers an invite.
- **Profile links.** Every profile has a shareable link `/#user/<username>` and a QR code of it. A phone's camera app scans it, so the app needs no scanner.

## Activity

- **`GET /api/activity`** returns `[{id, kind, actor{username,name,avatar}, target, at, read}]`. The kinds are:
  - `tribe_request`, `tribe_accept`
  - `trip_invite`, `trip_accept`
  - `like`, `comment`
  - `join_request`, `join_accept` (the existing day-out joins)
- **`POST /api/activity/read`** marks everything seen.
- The entry point is a bell with an unread dot on Home's header and on Tribe's header.

## Tribe feed

- **Posts.** Existing posts (day out, hidden gem, story, buddy, ride, safety) keep their kinds and endpoints. Every post gains:
  - photos: `[{url, thumb, w, h}]`, up to 6;
  - `likes` and `liked`;
  - `comments`;
  - author `{username, name, avatar}`;
  - `visibility`: `city` or `tribe`.
- **New kinds:**
  - `photo`: photos with a caption, tagged to a city or place.
  - `trip`: a snapshot of a shared trip (city, days, stops, cover photo).
- **`POST /api/media`** takes a raw image body (at most 4 MB). The client first shrinks the photo to 1600 px WebP.
  - The server re-encodes it, strips metadata, and writes 1600 px and 640 px versions.
  - It returns `{id, url, thumb, w, h}`.
  - Only the uploader can attach the media to a post.
- **`GET /api/feed?city=&scope=city|tribe&cursor=`** returns pages of 20 posts, newest first, excluding blocked users.
  - `scope=tribe` returns posts by your tribe from any city.
  - `/api/community/{city}` keeps working.
- **Post endpoints:**
  - `GET /api/posts/{id}` returns the post and its comments;
  - `POST /api/posts/{id}/like {on}`;
  - `POST /api/posts/{id}/comments {text}` (moderated by `moderate.py`);
  - `POST /api/comments/{id} {op:"delete"}` deletes your own comment, or any comment on your own post.
- **`POST /api/trips/{tid}/share {text, visibility}`** creates a `trip` post.
- **`POST /api/posts/{id}/copy`** creates the viewer's own trip from the snapshot (city, duration, interests, pace) and returns `{id}`.
- **Stories.** A row of oval bubbles sits at the top of Tribe, showing shared trip stories from your tribe and the current city.
  - "Your story" comes first: it picks one of your trips and shares its story, using the existing Journal story op.
  - `GET /api/stories?scope=` lists them.
  - Bubbles open the existing full-screen story player at `#story/<key>`.

## First open

- **Splash** (`Splash.jsx`, plus a matching static boot splash in `index.html` so nothing flashes): the logo mark and wordmark on the brand surface with a short, iOS-like reveal. Reduced motion is respected. A retry appears on failure.
- **Welcome** (`#welcome`), shown to a first-time guest:
  - full-screen real city photos crossfading with a slow drift, a serif headline and a line of copy;
  - **Continue with Google**, **Continue with email**, and Phone only when `auth.phone`;
  - a quiet **Look around first**, which continues as a guest. Guests can do everything they can today, and sign up later from Profile, a post, or a share.
- **Email link sign-in:** enter your email, then a "Check your inbox" state; opening the link completes sign-in in `onBoot`.
- **Onboarding** after sign-in:
  - name, prefilled from Google;
  - @username, with a live availability check;
  - an optional profile photo;
  - home city;
  - travel style.

  Guests get the shorter version: name, home and style.

## Hosting

- `vercel.json` plus a Python entry point serve the FastAPI app as a function at `/api/*` and `/media/*`, and `web/public` as static files.
- Environment variables:
  - `DATABASE_URL` (Neon)
  - `BLOB_READ_WRITE_TOKEN`
  - `FIREBASE_PROJECT_ID`, `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_APP_ID`
- The deployment itself waits for the owner's Vercel and Firebase accounts.

## Not in this build

- Phone OTP turned on.
- Direct messages.
- Push notifications.
- Video.
- Automatic image moderation. Report and block cover it for now.
- A native app.
