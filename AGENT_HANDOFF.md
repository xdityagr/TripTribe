# TripTribe agent handoff

**As of 10 December 2026.** TripTribe is a working local web MVP for planning and adapting trips in India. The latest completed work is the mobile-first Explore screen and its neighbourhood selection, comparison and planner handoff. Aditya’s latest design feedback prioritises the quality of that interaction and wants the same level of finish throughout the app. The redesign is available for his review. His approval of the new design is still pending.

**Start here.** Open [the local app](http://127.0.0.1:8765/). On a phone-sized viewport, choose **Kochi → Area map → Mattancherry → Compare**. Compare it with Fort Kochi, return to Mattancherry and tap **Start my trip here**. Finish the planner and open the saved itinerary. The starting landmark should be **Mattancherry Palace**. On desktop, the area preview sits beside the featured destination. This short walkthrough covers the most recent work.

## What the owner asked for

- Build an India-first MVP from the PDF and the LLM chat screenshots. Keep the full feature vision in scope over successive releases. Support multiple destinations from the outset. Jaipur is one example.
- Keep it running locally so the owner can inspect progress. Use a Python backend and a React-family frontend. Mobile is the primary experience, with a deliberate desktop layout.
- Design custom controls, including a date picker, proper SVG icons and smooth transitions between planning decisions. Use glass sparingly where imagery shows through it. The owner rejected the oversized “Your next Indian escape” headline, beige palace diorama and box-heavy forms. He specifically liked the neighbourhood preview in the video.
- The 13-page product brief describes a loop that starts with preferences, simulates a feasible trip, adapts the remaining day while travelling and turns actual visits into memories and future preferences. The most useful product question is what the group can realistically do next with its remaining time, budget and commitments. [Original product PDF](TripTribe_Complete_Product_Vision_and_Overview.pdf)

## What the six original chat screenshots contain

These are excerpts of a previous LLM’s competitor analysis. Some text is cropped or covered by the phone UI. The descriptions below attribute the claims to that conversation. They are historical product input, and any public market claim would need fresh research.

| Original screenshot | Visible content and implication |
| --- | --- |
| [10.41.39 PM](<WhatsApp Image 2026-12-09 at 10.41.39 PM.jpeg>) | The user asks for a proper competitive analysis. The reply says established products already cover individual features, and proposes combining them around Indian travel. It introduces seven competitor categories. The preceding fragment mentions assessing the APIs and data needed before choosing the architecture. Only part of the table is visible. |
| [10.41.40 PM](<WhatsApp Image 2026-12-09 at 10.41.40 PM.jpeg>) | **Splitwise.** The chat lists groups and trips, equal, unequal and percentage splits, shares, balances, debt simplification, recurring expenses, multiple currencies and payments. The proposed TripTribe advantage is travel context. A traveller recording dinner should already have the trip, day and people available. This list describes the comparator’s scope. TripTribe currently implements equal INR splits among selected people. |
| [10.41.40 PM-1](<WhatsApp Image 2026-12-09 at 10.41.40 PM-1.jpeg>) | **TripBFF.** The discussion covers nearby travellers, groups, hangouts, upcoming trips, similar interests and meeting before arrival. It identifies people discovery as the strength and suggests connecting people through an actual itinerary. A request to join one scheduled outing is a practical expression of that idea. |
| [10.41.41 PM](<WhatsApp Image 2026-12-09 at 10.41.41 PM.jpeg>) | **Competitive verdict.** The earlier LLM names Wanderlog for itinerary planning, Tripoto for Indian travel community, Tripadvisor and Google Maps for information and reviews, Splitwise for expenses and TripBFF for companions. It says it found no single product covering the entire concept and sees an opportunity around the India-first journey. The answer to the final “Biggest risk?” prompt is obscured. |
| [10.41.42 PM](<WhatsApp Image 2026-12-09 at 10.41.42 PM.jpeg>) | **Wanderlog.** The chat highlights polished itinerary UX, maps, day reordering for route efficiency, collaboration, reservations, mobile apps, AI, offline use and opening the next stop in Google or Apple Maps. Its proposed direction for TripTribe extends to decisions during travel. For design work, use selecting a stop, inspecting its route and changing the day as the benchmark. |
| [10.41.43 PM](<WhatsApp Image 2026-12-09 at 10.41.43 PM.jpeg>) | **Tripoto.** The chat highlights itineraries, traveller photos, stories, profiles, connections and offbeat destinations. Travellers can discover trips by interest, destination, duration and cost. The product implication is to connect a first-hand discovery to the day it could fit, including its detour. |

## What the later visual references mean

The numbered images pasted later in chat are a separate set. Numbers repeat across messages. These descriptions let the next agent use them even without access to the original clipboard paths.

| Reference | What to carry forward |
| --- | --- |
| Tripadvisor desktop screens | A query for Nehru Enclave leads to a persistent assistant, interest and travel-time choices, results beside a map, then a detailed food-tour view. Keep the relationship between the question, map selection and detail visible. The booking prices and ratings were example content. |
| Mobile itinerary, transport and camping examples | The Dubai itinerary uses a compact day strip, readable time windows and a boarding card. The transport examples group comparable journey options. The camping example turns a conversational request into an editable trip card. Use these patterns for a person checking the next stop with one hand. |
| Favourite resort, travel-card and outdoor references | The resort example pairs compact typography with a translucent search surface, stacked destination photos and a floating dock. The later story-strip example uses small photo previews and a compact composer. The dark Waymark example gives one destination image and action prominence. Keep typography, crop, spacing and touch targets consistent. |
| Mirante video | Around 0–4 seconds, a Lisbon map shows highlighted areas and nearby stay results. Around 5–7 seconds, two options appear side by side. Around 7–11 seconds, one opens into a detailed stay and trip view. TripTribe adapts this sequence to neighbourhoods, nearby landmarks, then a starting point. The clip establishes the interaction reference. Its commercial availability is unverified. [Watch the local MP4](7bca060dd9438cb084b209cb88f7e2f1.mp4) |

The earlier [build plan](TripTribe_Build_Plan.md) still contains useful product reasoning, acceptance journeys and field-testing ideas. Its Jaipur hero, optional 3D relief, Next.js and managed PostgreSQL sections describe earlier proposals. Use the current implementation and the owner’s later design feedback when continuing.

## What works and what remains

| Area | Implemented in the local MVP | Remaining work toward the vision |
| --- | --- | --- |
| Explore and area selection | Six cities, 19 selectable editorial areas and 42 places. Search cities, areas and landmarks, save cities, preview nearby stops, compare costs and visiting time, and carry a selected landmark into planning. Mobile has Spotlight and Area map views. Desktop shows both. Locally bundled DM Sans and SVG icons are in use. | Area shapes are illustrative. The optional OpenStreetMap embed is centred on a landmark. Survey the actual phone experience and improve geographic boundaries and list/map selection together. Current destination artwork is AI-generated. Review imagery and rights if replacing it with photography. |
| Trip brief, routes and simulation | Full-page three-step planner with a custom calendar, group, interests, pace, budget, transport, daily hours and optional catalogue origin. Drafts survive a same-tab refresh. The engine checks visit hours and return time. Users can edit, pin, vote, view route diagrams, compare mode estimates and open directions. | One destination per trip. Travel legs use coordinate-based estimates. Add date-specific closures, last entry, fixed commitments, verifiable transport and accessibility data, arbitrary arrival/departure points and intercity legs. A booking entry is currently a note. |
| Today, weather, hidden gems and assistant | Mark visits or skips. Preview, apply and undo changes for rain, delays, lower cost or a lighter day. Forecast lookup uses Open-Meteo when reachable. Radar can insert curated stops that fit. Free-window suggestions account for getting back. Optional Ollama and local intent rules feed supported actions. Browser speech depends on device support. | Add current routing and disruption data, richer place history and reviewed narration, and a path from a reviewed community discovery into the catalogue. Broader assistant requests need corresponding planner operations. Review forecast freshness and failure states on real trips. |
| Groups and money | Invite collaborators, rotate invite links, vote, record member interests and balance a day. Record expenses in paise, split equally across chosen attendees, calculate balances and suggest settlements. | Add verified accounts, recovery and finer roles for public use. Link actual spend to the stop and estimate it replaces. Add budget projections and quantified alternatives. Weighted splits, payment processing and live bookings have no implementation here. |
| Memories and personalisation | Notes, private photos, visited places, a shareable story snapshot, link revocation, a basic trip score and explicit pace/interest feedback for a later trip. Text itinerary export is available. | Richer trip stories, video, explainable scoring and consented learning across several trips. Full offline trips, native Android/iOS, push and background GPS remain future work. |
| Community and safety | Local posts for buddy outings, joining a day, carpools, discoveries, stories and safety reports. Request/host responses, capacity handling, reporting and a local moderation command exist. | Compatibility matching, reliable identity checks, staffed moderation, evidence and expiry for safety reports, appeals and operational support for rides. Treat current social workflows as local pilots. |

## Run and navigate the code

Run these from the repository root. The Python server serves both the API and the bundled frontend. A separate frontend dev server is unnecessary for the current setup.

```powershell
python -m pip install -r requirements.txt
python -m uvicorn backend.app:app --host 127.0.0.1 --port 8765
```

Open [TripTribe](http://127.0.0.1:8765/) or [the API docs](http://127.0.0.1:8765/docs). After editing JSX, run `npm run build` and refresh the browser. Install the Node dependencies with `npm install` on a fresh checkout. Run `python -m unittest discover -s tests -v` for the backend suite. SQLite state defaults to `data/trips.sqlite3`. Set `TRIPTRIBE_DATA` to a separate directory for disposable demo or test data. Use separate browser profiles to test invitations. See the [README](README.md) for optional AI, moderation and integration details.

| Where to work | Entry points |
| --- | --- |
| Explore, selected area, comparisons and map | [discover.jsx](web/src/discover.jsx), [areas.jsx](web/src/areas.jsx), [discover.css](web/public/discover.css) |
| Routing, shared controls, city guide and trip creation | [main.jsx](web/src/main.jsx), [ui.jsx](web/src/ui.jsx), [explore.jsx](web/src/explore.jsx), [journey.jsx](web/src/journey.jsx), [calendar.jsx](web/src/calendar.jsx) |
| Itinerary, Today, money, people, journal and community | [workspace.jsx](web/src/workspace.jsx), [planning.jsx](web/src/planning.jsx), [community.jsx](web/src/community.jsx) |
| Catalogue, trip engine, persistence, APIs and assistant | [catalog.py](backend/catalog.py), [engine.py](backend/engine.py), [app.py](backend/app.py), [assistant.py](backend/assistant.py) |
| Verification and build | [Backend tests](tests/test_mvp.py), [frontend build](build.cjs). Edit JSX under `web/src`, then rebuild the generated `web/public/app.js`. |

**Verification record.** At handoff, the local homepage returned HTTP 200 and all five backend tests passed. They cover feasible routes in every destination, privacy/sharing/expenses, proposals/undo/preferences/free-window options, radar insertion/undo and social capacity/private safety reports. The preceding design pass exercised all 19 area selections in Chromium, confirmed the bundled font rendered, checked horizontal overflow at 320, 390, 768, 1024 and 1440 px, and verified that the Mattancherry flow persisted `origin_id = kochi-2`. Those browser checks were ad hoc. Physical-device usability and provider-backed route accuracy are still unverified.

## Recommended plan from this point

| Order | Deliverable | Acceptance check |
| --- | --- | --- |
| **1. Finish one mobile journey** | Carry Explore’s type, spacing, imagery and navigation into the area details, planner, itinerary and Today. Start with Kochi and repeat in Delhi to catch assumptions. Add one repeatable browser test for the area-to-trip handoff. | At 360–390 px, select a neighbourhood, compare two, go back, inspect a landmark and build a trip. The city and starting point survive. The first day and next action are easy to find. Repeat at desktop width and have the owner review the actual flow. |
| **2. Make the plan dependable on the street** | Review landmark coordinates, area boundaries, costs, hours and real travel times in two contrasting cities. Record sources and review dates. Add closure exceptions, fixed departure times and clearer assumptions about transport. Keep offline estimates usable. | For each pilot city, hand-check a feasible day, a closed stop and a tight departure. A 40-minute delay should yield a feasible preview or an explanation. Applying and undoing it must preserve completed stops and pinned commitments. |
| **3. Complete the group trip loop** | Connect day/stop context to expenses and bookings, reconcile estimated and actual spend, improve shared-story preview and make preference reuse visible on the next trip. | Use two browser profiles. Four people travel, three split a ₹1,200 dinner, one owes zero. Refresh and verify balances. Publish a visited-place story, revoke it and check the previous link. Start another trip with the saved pace. |
| **4. Run a private field pilot** | Continue supporting all six city catalogues. Gather observations from actual trips about route errors, last-minute changes, daylight readability, connectivity and whether people return to Today. | Document where a traveller changed a decision using the app, where the advice failed, and which data or interaction caused the failure. Use this evidence to prioritise content coverage and any production provider. |
| **5. Expand toward the PDF vision** | Introduce reviewed community-to-itinerary submissions, deeper personalisation and intercity transport. Sequence verified accounts and moderation ahead of public buddy, ride and safety discovery. Add native/offline/push capabilities against demonstrated field needs. | A reviewed discovery can be inserted with an explained detour. A multi-city itinerary respects its transfer and departure window. Validate public social workflows and mobile offline recovery independently before release. |

**First task for the next agent:** run the Kochi walkthrough at phone width, capture Explore, area comparison, planner and first itinerary day, then address the largest break in continuity the owner would encounter. Keep that path usable in the local preview while you work.
