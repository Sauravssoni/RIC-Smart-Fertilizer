# Product experience transformation

Internal engineering note. Not shipped to the public site (`scripts/build-public-demo.cjs` allowlists only the dashboard and its API). It supplements `docs/EVALUATOR_EXPERIENCE.md` (the earlier increment) and does not replace it.

## Starting point and goal

Release `55e107d` was complete but read like a very detailed presentation: the first screen offered the map, six capabilities, a source legend, a control centre, role selection and twelve navigation items at once. This change keeps every working module and changes the **structure of attention**: what a visitor meets first, what they can reach in one click, and what is held back until asked for.

## Three experiences in one app

| Experience | Opens at | Purpose |
| --- | --- | --- |
| Evaluator (default for a first-time visitor) | `#/home`, then `#/story` | Understand the problem, the proposition and the working system in about 90 seconds. Hindi first, English one tap away. |
| Operations Centre | `#/command` (or the role's own workspace) | The complete working application. Navigation is grouped into State intelligence; Farm and nutrient intelligence; Supply and distribution; Stakeholder services; Integration and assurance. |
| Technical evidence | `#/rails` | Existing systems, sources, models and science, evidence graph, pilot and governance, assurance. |

The mode switch is in every header and footer. Technical evidence and Operations share the same pages; only the grouping differs.

## The first ten seconds

`view-home.js`. A synthetic-simulation pill that expands to the provenance explanation, the Hindi headline with the English line, one supporting sentence, the problem and what URVARA adds in two lines, then two actions: **90 सेकंड में कार्यशील प्रणाली देखें** and **पूर्ण संचालन डैशबोर्ड खोलें**. Both sit above the fold at 390 px, 768 px and desktop. A district constellation is drawn from live state (approximate public coordinates, dots only, no boundaries). Preview metadata and a 1200×630 card (`assets/og-card.png`) make the link render properly when shared.

## The 90-second journey

`view-story.js` replaces the old overlay guide. Five scenes, each with one visual, one explanation and one action:

1. **The systems that already exist.** Eight existing systems around the URVARA layer; dashed lines because none is connected.
2. **From Rajasthan to one farm.** The map moves to Sikar, then to a synthetic farm; crop, soil, weather, rule and demand appear one by one from `E.farmGraph`.
3. **A real event, traced step by step.** A real `SALES_VELOCITY` envelope (+40%, DAP, Sikar) goes through ingestion. Seven stages (source update, validation, FarmGraph update, forecast change, shortage detection, allocation recommendation, officer task) are read from the envelope's recorded pipeline and from metric snapshots taken immediately before and after. Stages 1 to 6 are labelled automatic; stage 7 is labelled a human decision.
4. **Where the stock can come from.** The optimiser's own plan: source, destination, quantity, protected reserve, unmet demand. Automatic recommendation, district recommendation and state approval are separate rungs; the last two are scripted and labelled simulated.
5. **Reached the district warehouse, every step on record.** Dispatch and receipt through the existing role actions; warehouse stock before and after (the engine's own figures); the farmer's view, which is the same text the farmer screen shows for a received transfer ("recorded as received … ask your dealer"), labelled simulated and not sent; the dealer-reported stock for the district, shown unchanged, with a plain statement that a warehouse receipt does not put stock on dealers' shelves; the audit rows. No farmer-collection event is simulated because the engine holds no dealer-shelf event for this transfer. The scene ends with three next steps (FarmGraph, operational intelligence, technical evidence), then ₹79.50 lakh, 90 days, Jaipur-first.

State is never invented: the journey holds only progress (scene, elapsed time, two metric snapshots, the envelope id). Jumping ahead (skip, or a scene dot) first executes the real prerequisites through the engine. Every approval is `actAs(..., scripted: true)`.

Isolation: starting calls `store.stash()` (the visitor's own simulation is saved under a separate key and a clean seed begins); **Restore my simulation** is always offered; **Replay** archives the run and restarts from a clean seed without touching the stash; **Exit** keeps the saved session; a reload resumes the same scene; leaving for a dashboard page leaves a "Return to the tour" bar.

## Digital twin

`view-twin.js`. Map-centred. Default view shows only districts, availability and the pilot. Layers are grouped into five categories; individual layers are under "Advanced layers". Choosing a district (map or list) switches on farms, soil and warehouses and fills a four-question panel (What is this? What evidence supports it? What does URVARA derive? What decision does it enable?). Choosing a synthetic farm shows its evidence state and an honest statement that no dose is produced without an approved rule. The 19-node evidence graph stays available as the technical view.

## Existing systems as an ecosystem

`view-rails.js`. Eight cards arranged around a URVARA hub that says "8 systems, none connected". Each rail opens a four-step chain (already exists, evidence needed, what URVARA derives, operational outcome). The contract, authorisation and integration status, and the synthetic adapter record, are collapsed until asked for. "Send this synthetic envelope" still dispatches exactly one real envelope.

## Hindi

Hindi is the default language for a first-time visitor and the journey is written in plain language: the P50 is "मध्य अनुमान", the protected reserve is "सुरक्षित भंडार", automatic and human steps are named. A test fails if the Hindi journey shows any of: allocation, donor, reserve, optimiser, envelope, validation, forecast, evidence graph. The assistant, typed Hindi, and optional voice are unchanged; voice is not in the journey's critical path.

## Retired and kept

- Retired: the evaluator hero and control centre on the Operations page, the floating "Guided tour" button, and the five-stage three-minute overlay path. Their browser tests were replaced by `tests/browser-v4.cjs`, which checks the same properties (real actions, labelled scripted approvals, isolation, restoration) on the new journey.
- Kept: the eleven-stage detailed walkthrough, launched from the Operations Centre ("Detailed workflow") and still covered by its original test.
- Kept unchanged: engine, store, adapters, relay, deployment allowlist, all earlier regression tests. The regression suites run with the interface pinned to English; the new suite runs as a first-time visitor.

## Classification (unchanged)

PUBLIC REFERENCE · SYNTHETIC SIMULATION · FUNCTIONALLY IMPLEMENTED · LIVE SERVICE · PROPOSED INTEGRATION · PLANNED / RESEARCH. Nothing here connects a restricted system, claims endorsement, or reports field accuracy.

## Limits stated plainly

- No physical Safari, iPhone or iPad and no physical microphone; WebKit under Playwright is the engine, not the device.
- The Hindi was written for plainness and checked mechanically; it has not had a professional translator's review.
- The journey's scripted approvals are for demonstration. They are not access control and no real approval is implied.
- Locations are approximate public reference points and synthetic anchors, never official boundaries.
- The twin and journey use OpenStreetMap tiles when online and degrade to dots otherwise.
