# TripTribe product and build plan

Build for the person organising a short trip in India who ends up answering the same question on the street that they answered at home. “What can we still fit in today?” Give them a day plan they can trust, a way to change it in seconds, and a record of what their group actually did. Launch the local MVP across Udaipur, Kochi, Jaipur, Panaji, Mysuru and Delhi. Use the same trip engine across all six and review local data separately in each city. Jaipur supplies one worked example below. The current implementation, working features and integration limits are in [the project README](README.md).

## The first trip

Four friends arrive on Friday and leave on Monday afternoon. The organiser enters their arrival point, departure deadline and a ₹25,000 group budget. They choose heritage, food and a relaxed pace. TripTribe asks whether the budget includes the hotel, puts nearby stops together and leaves time between them. The organiser sees what the estimates cover, moves a stop and pins dinner.

On Saturday they spend 40 extra minutes at the fort. A member taps **Running late**. The day view offers a specific change, shows the time recovered and preserves dinner. The organiser accepts. That evening one friend pays ₹1,200 for dinner for three. TripTribe records ₹400 per participant and leaves the fourth friend out. On Monday their story shows the places they marked visited, the photos they chose and a private spending summary. This is the acceptance journey for the beta.

## Where TripTribe can earn its place

| Reference from the chat | What to learn from it | Product decision |
| --- | --- | --- |
| Wanderlog | Its itinerary and map already work together. [Wanderlog](https://wanderlog.com/) | Treat a synchronized list and map as expected. Test whether groups return when the original plan breaks. |
| Tripoto | Travellers already publish trips and media and discover Indian destinations through stories. [Tripoto](https://www.tripoto.com/) | A discovery should show how much time it adds and which day it fits. Prove that with curated places before opening submissions. |
| Google Maps and Tripadvisor | The screenshots identify directions and place research as habits travellers already have. | Hand off navigation to a map app. Own the decision about which stop fits next, including the return journey. |
| Splitwise | Shared trip costs and simplified balances are established features. [Splitwise](https://www.splitwise.com/) | Start an expense from the stop, carry over the day and attendees, and update the remaining trip estimate. |
| TripBFF | Its product centres on travel groups and local hangouts. [TripBFF](https://tripbff.com/) | Eventually let someone request one activity on an itinerary with a host, capacity and meeting window. |

In early interviews, ask organisers to show the last itinerary they actually used, the first moment it went wrong, and what they opened next. Compare their answers with behaviour during the pilot. The hypothesis worth testing is whether travellers trust TripTribe with that second decision.

## Release scope

| Release | Traveller can | Dependency for moving on |
| --- | --- | --- |
| Six-city private beta | Explore a sample, create a trip, simulate and edit days, see routes and estimates, invite known companions, adapt to a delay or forecast, record visits and basic shared costs, finish a private story. | Local field checks and groups using Today while travelling. |
| Regional expansion and intercity planning | Reuse preferences, vote on stops, balance member interests, compare supported modes, record bookings as fixed commitments, see budget alternatives, add curated gems with detour costs and save essential itinerary details for offline reading. | Demonstrate catalogue maintenance in a second city. Add intercity legs after station transfers and arrival buffers work. |
| Community and personalisation | Submit discoveries, attach a story to a place, opt into learning pace and interests, listen to reviewed history, and see an explainable post-trip score. | Editorial review, media rights, removal workflows and sufficient consented trip history. |
| Social and mobile | Request to join a day, match with buddies, receive location-aware suggestions and push alerts on mobile, use voice, and eventually offer shared rides and moderated destination safety reports. | Healthy local participation, staffed moderation, privacy controls and separate operating review for carpooling. |

## Screens and visual direction

Give the public site the feel of a contemporary Indian travel journal. Use carefully cropped destination photographs and generous margins. Pair warm paper (#F7F5EF), charcoal (#202822) and deep green (#245442) for primary actions. Bring terracotta into drawn routes and landmarks. Use **Instrument Serif** for destination titles and **DM Sans** for times, forms and body copy. A traveller standing in daylight should be able to read the next stop at a glance.

**Landing.** A simple masthead contains Explore, My trips and sign in. The hero pairs “A long weekend in Jaipur” with a photograph framed through an arch at Amer Fort. Along its lower edge, an inset itinerary shows three stops connected by a fine route line. **Plan my trip** opens the brief. **Explore the Jaipur trip** opens an editable sample before sign-in. Below the fold, let the visitor delay the sample day and see the revised route. Close with a completed trip story. Every section shows something the product actually does.

**Optional 3D.** Try one matte, folded-paper relief of Jaipur showing the fort, old city and road between them. Use it as the route illustration beside the hero. Start with a prerendered still. Add subtle pointer-driven tilt only if the route stays legible and the page stays fast on an ordinary Android phone. Serve the still for touch and reduced-motion preferences.

| Screen | Desktop | Phone and key interaction |
| --- | --- | --- |
| Trip brief | Destination, timing and group first. Interests, pace, must-sees and budget follow, with a live summary. | Three short steps. Preserve answers on Back. Explain supported cities before someone completes the form. |
| Itinerary | Day tabs above a timeline and map. Each stop shows arrival, visit length and fee range. Each connecting row shows mode and travel time. | Timeline first, full-screen map on demand. Selecting a pin selects the stop. Move a stop via a menu or drag. Pin bookings and must-sees. |
| Simulator | A day strip shows time visiting, in transit and free. Flag the exact conflict and offer a change with a time or rupee difference. | Show the tightest constraint first. Preview “What changes if we skip this?” before committing. |
| Today | Current stop, next commitment, remaining time, directions and one suggested change with a reason. | Large **Visited**, **Skip** and **Running late** controls. With two hours free, offer feasible nearby options with return time included. Timestamp forecasts. |
| Money and people | Group budget, paid expenses, expected remaining costs and balances. Members join through a revocable invite. | Add a cost from a stop, choose payer and attendees, preview each share. Distinguish estimate ranges from recorded amounts. |
| Story | A dated photo narrative from actual visits, traveller notes and selected photos. | Preview the shareable version, choose content and revoke its link. Keep exact lodging, balances and private notes out of the shared story by default. |

Keep the list usable when a map fails. Use visible keyboard focus, outdoor contrast, descriptive photo text and labels alongside route colours. Test the brief and Today at 360 px wide, with large text and a slow connection. Spend motion on a selected pin or a changed stop, where it helps people follow their action.

## The Trip Engine

Keep the planner deterministic for a given brief and data snapshot. A bad itinerary should be reproducible from a test fixture. The first solver can be an ordinary Python module tested independently of the API.

1. **Build the brief.** Capture local dates and time windows, daily start and end points, group type and size, interests, transport, pace, mobility needs, budget basis and fixed commitments. Distinguish group-wide and per-person amounts.
2. **Find eligible places.** Read date-specific hours, last entry, closure exceptions, visit duration ranges, access notes, cost and indoor/outdoor suitability. Unknown accessibility requires a visible qualification. A closed attraction is ineligible for that window.
3. **Construct candidate days.** Group nearby places, shortlist by interest and obtain travel times for those pairs. Insert fixed commitments first. Fit visits, meals, transfer buffers and the final journey into remaining windows. Check both admission and time to finish. For an infeasible brief, show the constraint and offer a shorter day.
4. **Improve and simulate.** Try insertions, swaps and moves across days. Prefer feasible alternatives that reduce backtracking, serve group interests and leave the requested breathing room. Return free minutes, travel minutes, cost range and reasons. Introduce a composite score once its ingredients predict traveller satisfaction.
5. **Adapt the unvisited portion.** Check-ins, manual delays or a fresh forecast trigger a simulation. Preserve completed visits and pins. Present changed stops, time and estimated cost alongside the current version. Apply on confirmation, support undo, and refresh the proposal if another member changed the trip first.
6. **Close the trip.** Assemble the story from actual visits. Ask one question, such as whether the day felt rushed. With consent, carry the answer into the next brief as an editable pace preference. Build richer Travel DNA from repeated observations.

## Data and provider choices

The proposed field-reviewed catalogue for each pilot region eventually has 40–60 places including meal stops, indoor alternatives, accessible options where verified and several short detours. Start with 12. A local reviewer should check routes from a station and a hotel, including the final leg to departure. Place maintenance is a recurring product cost.

| Input | Proposed source and validation | Behaviour when uncertain |
| --- | --- | --- |
| Place facts, history and photos | Editorial records from venue operators, tourism bodies and licensed imagery. Store field-level source, review date, dated exceptions and image rights. Give an editor a correction and expiry queue. | Mark unknown fees or hours explicitly. Offer verified alternatives for tight schedules. |
| Travel time, distance and map | Pilot Google Routes and a compatible map display for walking and driving. Check sample legs on location. Limit matrix requests to plausible pairs. Review storage, attribution and display terms before persisting vendor results. [Routes documentation](https://developers.google.com/maps/documentation/routes/compute_route_matrix) | Handle missing legs individually. Use a local estimate only when defensible. Otherwise flag the gap and keep directions available. |
| Transport and costs | Start with walking and taxi/private-car travel times. Curate fare bands and parking notes separately. Add metro, bus, auto and train comparisons as city-specific operator data pass field checks. | Label transfer buffers, fare bands and fuel assumptions. Offer only supported modes in generated itineraries. |
| Forecast | Evaluate an hourly forecast against local observations. Open-Meteo offers evaluation and commercial plans. Select a suitable licence for launch. [Provider plans](https://open-meteo.com/en/pricing) | Use forecasts inside their valid window. For a distant trip show seasonal guidance. During outages show forecast age and retain manual replanning. |
| Crowds, closures and community signals | Begin with reviewed closure dates and editorial busy-period notes. Later ingest timestamped, moderated reports with expiry and corroboration. | Distinguish typical patterns from current observations. Show uncertainty where it changes a decision. |

Select providers after a Jaipur trial comparing coverage, latency, cost per completed itinerary, licence fit and partial failures. Model monthly cost as fixed hosting and database charges plus trips × measured route, map and forecast usage, media storage and delivery, and editorial hours. Record usage per trip, set quotas and agree a monthly ceiling before public acquisition.

## System design

**Web.** Use React with Next.js App Router and TypeScript. Render the landing page, destination guide and public sample on the server. Use client components for the map, trip brief, timeline editing and proposal previews. Cache public pages independently of private trip views. [Next.js server and client components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

**Backend.** Use Python with FastAPI in one deployable application. Group routes by catalogue, trips, planning, members, expenses and stories. Keep the solver and expense calculations as ordinary Python functions. Publish a versioned OpenAPI contract and generate the web client from it. A later Android or iOS app can use those same operations. [FastAPI application structure](https://fastapi.tiangolo.com/tutorial/bigger-applications/)

**Storage and deployment.** Use managed PostgreSQL for trip and catalogue records, adding spatial indexing as nearby lookups grow. Put photos in private object storage with short-lived upload and read access. Run Next.js and Python behind one public origin, routing /api/v1 to Python. Schedule catalogue and forecast refreshes. Add a worker for long planning runs or media processing when measurements warrant it. Use staging and production environments, migration checks, daily backups and a tested restore.

| Domain | Records and important rules |
| --- | --- |
| Catalogue | Destination, place, location, hours/exception, fee band, visit duration, tags, source/review and transport estimate. Distinguish durable editorial records from licensed provider data. |
| Planning | Trip, brief, membership/role, itinerary revision, day, stop, leg, locked commitment, recommendation and visit event. A proposal references its input revision. Applying it creates one new revision atomically. |
| Costs | Expense, payer, participants, shares and settlement record. Store INR as integer paise. Allocate rounding remainders deterministically. Shares sum to the amount and group balances sum to zero. An actual expense can replace a linked estimate to avoid double counting. |
| Memory and privacy | Media, note, visited stop, story, published snapshot, revocable share token and preference consent. A shared story has its own explicit field list. |

**Main API actions.** Create a trip, generate an itinerary, simulate an edit, propose an adaptation, apply it against a revision, record a visit, add an expense and publish a selected story snapshot. Distinguish owner, editor and viewer. Check membership on each private read and write. Use idempotency keys for retried expense, visit and apply operations. On a conflicting edit, show the newer revision so the member can review their change.

**Trust and operations.** Use verified accounts for saving and inviting. Let guests explore the sample. Keep precise location optional and manual check-in usable. Remove photo location metadata from shared exports, support deletion and link revocation, and keep private details out of analytics. Track planner timings, provider failures, stale data, edit conflicts and cost per saved trip. Give support a revision ID and anonymised diagnostics to reproduce a bad suggestion.

## Delivery plan for one experienced full-stack developer

These are planning estimates for a web private beta with part-time local review, access to test travellers and no booking or payment integrations. Re-estimate after the data trial. Content verification and field testing can determine the launch date even when the software is ready.

| Elapsed time | What ships | Exit test |
| --- | --- | --- |
| Weeks 1–2 | Interview five organisers, curate 12 places, benchmark providers, prototype the homepage, planner and Today at phone width. Draft three reference trips with a local reviewer. | A new tester can explain the route order and recover from a 40-minute delay in the prototype. Record data gaps and unit cost. |
| Weeks 3–5 | Public sample, brief, verified sign-in, catalogue editor/import, Python solver, map and saved itinerary. Expand the catalogue. | A two-day brief yields a feasible, editable plan that survives reload and opens directions to the selected stop. |
| Weeks 6–8 | Simulator, pinned stops, versioned proposals, forecast handling, Today, visit tracking, invite permissions and undo. | A delay, closure or rain yields a feasible alternative or a concrete explanation. Retrying or racing an apply action preserves the itinerary. |
| Weeks 9–10 | Group ledger, projected costs, photos, recap and share preview. Add instrumentation and recovery paths. | The four-friend journey works on two phones. Verify subset expenses, retry behaviour, story access and revoked links. |
| Weeks 11–12 | Run supervised pilots across the six destinations, correct local estimates, test on mid-range phones, restore a backup, review usage and cost. | Decide whether to expand, refine Jaipur or narrow scope using field evidence. Extend the pilot if trips have not finished. |

**First implementation backlog.** Capture the three reference trips as reviewed fixtures. Define place and brief schemas. Load the first 12 places and hand-check 20 representative legs. Build a two-day planner with one pinned departure. Connect it to a timeline, then add the synchronized map and mobile layout. Wire the 40-minute delay through preview, apply and undo. Use the same fixture for the landing demo and first end-to-end regression test.

## Quality and launch decision

- **Correctness.** Test closed days, last-entry cutoffs, late arrivals, missing routes, pace settings, departure buffers and a fully pinned day. Test that stale proposals cannot overwrite newer plans and completed visits stay in the past.
- **Usability.** Ask five unfamiliar users to plan and adjust a day unaided. Proposed target: four of five finish both actions and explain the change. Verify keyboard operation, mobile readability, slow loading, forecast failure and failed upload recovery.
- **Field value.** Recruit ten travelling parties on trips of at least two days. Measure how many save a trip, open Today on the travel date, return on a second day and finish a story. A proposed expansion signal is six of ten using Today on a second day, with concrete examples of decisions it helped. Treat the small pilot as directional evidence.
- **Reliability and cost.** Require all reference itineraries to satisfy known hard constraints and all ledger and access tests to pass. Target a first usable plan in five seconds at the 95th percentile on the pilot workload. Measure actual provider and editorial cost per trip before choosing a paid tier or scaling acquisition.

## Expansion beyond the first six cities

Choose the next city with a different transport pattern and an available local reviewer. Use the same schema and planner and document city-specific exceptions. Add community discoveries through a reviewed submission queue, with an **Add to day** preview including the detour. Give groups votes and preference balancing once several members contribute.

Introduce an assistant when its actions exist in the API. “Make tomorrow less tiring” should produce the same revisioned preview as the simulator. Ground answers in the catalogue and current trip. Add multilingual history/audio from reviewed text, then voice input. Add mobile clients when offline availability, camera, push and optional background location materially improve travel days.

For buddy matching and Join a Day, expose approximate areas until a host accepts. Add verification, blocking, reporting and moderation before broad discovery. For safety reports, require timestamps, evidence, review, expiry and an appeal process. Assess carpooling separately for identity, incident response, insurance and regional requirements before offering seats.
