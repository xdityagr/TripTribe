# Google Maps and Places setup

The map draws Google's base map in the browser and asks Google Places for what's around, search,
place details and photos through the TripTribe server. You need one Google Cloud project with
billing and two API keys. It takes about fifteen minutes.

Keep the keys out of chat, issues, screenshots and commits. Paste them only into `.env` and
into Vercel.

## 1. Create a project

1. Open https://console.cloud.google.com and sign in.
2. In the project picker at the top, choose **New project**. Name it `TripTribe` and click **Create**.
3. Make sure the new project is selected in the picker before you go on.

## 2. Add billing

1. Open **Billing** in the menu and click **Link a billing account**, then **Create billing account**.
2. Choose **India** as the country, enter your Indian address, and add a payment method.
3. Link the billing account to the `TripTribe` project.

An India billing address gets Google Maps Platform's India pricing and its free monthly usage
(section 7).

## 3. Turn on the two APIs

1. Open **APIs & Services → Library**.
2. Search for **Maps JavaScript API**, open it, and click **Enable**.
3. Search for **Places API (New)**, open it, and click **Enable**. Don't enable the older
   "Places API" without "(New)".

## 4. Create the two keys

Open **APIs & Services → Credentials**. For each key, click **Create credentials → API key**, then
**Edit API key** (or the key's name) to restrict it, and **Save**.

**Browser key** (the app gives it to browsers for the base map):

- Name: `TripTribe browser`
- Application restrictions: **Websites**. Add these three:
  - `http://localhost:8765/*`
  - `http://127.0.0.1:8765/*`
  - `https://<your-vercel-domain>/*`, for example `https://triptribe.vercel.app/*`
- API restrictions: **Restrict key**, tick **Maps JavaScript API** only.

**Server key** (stays on the server):

- Name: `TripTribe server`
- Application restrictions: **None**. Vercel has no fixed IP address to restrict it to.
- API restrictions: **Restrict key**, tick **Places API (New)** only.

## 5. Set daily quotas

Quotas stop Google from answering at all past a limit, even if the app were misused.

1. Open **APIs & Services → Enabled APIs & services**, click **Places API (New)**, then
   **Quotas & System Limits**.
2. For each request type, tick it, click **Edit**, and set a per-day limit a little above the
   app's own daily caps (where only a per-minute limit is listed, lower that one instead):
   - Search Nearby and Search Text: `1,000` per day each
   - Get Place (place details): `6,000` per day (the app's free photo lookups count here too)
   - Get Photo Media: `4,500` per day
3. Do the same for **Maps JavaScript API**: set **Map loads per day** to `2,500`.

The app also keeps its own caps per UTC day: 800 list searches, 500 place details, 4,000 photos
and 5,000 free lookups. Change them with `PLACES_CAP_LIST`, `PLACES_CAP_DETAILS`,
`PLACES_CAP_PHOTO` and `PLACES_CAP_FREE` (see `.env.example`).

## 6. Add a budget alert

1. Open **Billing → Budgets & alerts → Create budget**.
2. Scope: the `TripTribe` project. Amount: **₹2,000** per month.
3. Alert thresholds: **50%**, **90%** and **100%**, emailed to you. Click **Finish**.

A budget only warns you. The quotas in section 5 and the app's caps are what stop spending.

## 7. Free monthly usage (India pricing)

| What | Free each month |
| --- | --- |
| Dynamic Maps (base map loads) | 70,000 loads |
| Nearby Search and Text Search, Enterprise (what's around, search) | 7,000 |
| Place Details, Enterprise + Atmosphere (the place card) | 7,000 |
| Place Details Photos | 7,000 |
| Place Details and Text Search, IDs only | Unlimited |

Linking TripTribe's own picks to Google asks Text Search for each pick's name and position once
and keeps only the place ID; a pick Google doesn't have is asked again after 30 days. Asking for
the name and position may bill as Text Search Pro rather than IDs only, but it happens about once
per catalogue place, so it stays far inside the free usage.

## 8. Put the keys in the app

**Locally:** copy `.env.example` to `.env` in the project folder, remove the `#` in front of
`GOOGLE_PLACES_KEY` and `GOOGLE_MAPS_BROWSER_KEY`, and paste each key after its `=`. Restart
`npm start`. Open http://localhost:8765/api/places/config: it should say `"enabled": true`.

**On Vercel:** open your project, then **Settings → Environment Variables**. Add
`GOOGLE_PLACES_KEY` and `GOOGLE_MAPS_BROWSER_KEY` for Production (and Preview if you use preview
links). Then open **Deployments**, click **⋯** on the latest one, and choose **Redeploy**: new
variables only reach a new deployment.

## 9. Optional: the modern vector map (Map ID)

Without a Map ID, Google draws the map with its older flat renderer in the app's own colours. A
Map ID switches on its vector map: crisp at every zoom, smooth zooming, and styled in Google's
visual editor. Map IDs are free.

1. In Cloud Console open **Google Maps Platform → Map Management** and click **Create Map ID**.
2. Name it `TripTribe`, choose **JavaScript** and **Vector** (leave tilt and rotation unticked),
   and save. Copy the Map ID it shows. It is not a secret.
3. Open **Map Styles** and make two styles, one for light mode and one for dark, each from the
   app's palette: open the style, choose **Customize**, then the **JSON** tab, paste the whole of
   `docs/map-styles/triptribe-light.json` (or `-dark.json`), click **Apply**, then **Save** and
   **Publish**. In the style's map settings, set POI density to the lowest, turn landmarks off and
   buildings to 3D. Attach the light style to the Map ID's light mode and the dark one to its
   dark mode. After a palette change in code, `npm run map-styles` rewrites both files; paste
   them again.
4. Add `GOOGLE_MAPS_MAP_ID=<the id>` to `.env` and to Vercel, as in step 8, then restart or
   redeploy.

To go back to the app's own colours, remove `GOOGLE_MAPS_MAP_ID`.

If places still say they're off, check `/api/places/config` on the live site. If places fail
with "Couldn't reach Google", the server log names the reason Google gave, such as an API that
isn't enabled or a key restricted to the wrong API.
