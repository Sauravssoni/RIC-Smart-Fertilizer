# RAJ-URVARA SLIC production-like simulation (`/dashboard/`)

One static application. No build step, no server, no secrets. Everything in it is **synthetic**; no government system is connected.

## What it is
A deterministic, event-sourced simulation of the future live system. State = `reduce(seed, events…)`. The event log stores intents (source envelopes, clock ticks, role actions); the reducer computes outcomes and writes the audit trail, so replaying the log reproduces the exact state. Shared storage key `urvara.slic.sim.v1` (localStorage, cross-tab via `storage` events). Nothing resets silently: incompatible stored data is kept untouched and the user must archive-and-reset explicitly.

| Area | Where |
|---|---|
| Preserved logic (18 checks, OLS benchmark 94/26/26 + 10 censored, WAPE 3.50% vs 18.85%, synthetic only) | `dashboard/src/legacy-core.js`, copied verbatim from `dashboard/legacy/index.html` by `scripts/extract-legacy-core.cjs` (`--check` verifies) |
| Seeded fictional network (12 districts, warehouses, dealers, anonymised cases) and dated public aggregate | `dashboard/src/seed.js` |
| Source adapters (iFMS/DBT, FFS, SHC/STCR, AgriStack/DCS, RajDharaa/LGD, IMD/DES, RajAgriQC, Sewa Dwaar/SSO): envelope, source id, as-of, units, validation, dedup, stale/conflict quarantine | `dashboard/src/adapters.js` |
| Engine: FarmGraph join, nutrient balance, demand P10/P50/P90, FlowOpt reserve-safe plans, plan lifecycle, holds, offline queue, witness | `dashboard/src/engine.js` |
| Replays: normal, demand surge, late truck, stale soil, bad lot, low reserve, duplicate receipt, scripted walkthrough | `dashboard/src/scenarios.js` |
| Hindi/English dictionary (one `[en, hi]` pair per key; missing keys render `⟦key⟧`) | `dashboard/src/i18n.js` |
| Hindi/Hinglish farmer NLU with abstention | `dashboard/src/nlu.js` |
| Views | `dashboard/src/view-*.js`, shell `dashboard/src/app.js` |

## Workflow (explicit human actions)
`source envelope → validate/dedup/staleness → FarmGraph join → nutrient + demand recompute → FlowOpt → district task` · `district recommends → state approves → (QC clears holds) → dealer dispatches → dealer confirms receipt` → stock reconciles, risk and farmer answers update, case witness becomes downloadable. Replays only inject *simulated source envelopes*. The scripted walkthrough performs role actions and labels each one "simulated approval" in the audit. The evaluator role cannot act; role switching is an evaluator preview with no authentication.

## Safety rules enforced by the engine
Donor keeps ≥ 7 days of its own P50 demand; destination target 8 days of P90; ≤ 3 legs; held/flagged lots and unreconciled lower counts excluded; approval is a fingerprint snapshot (24 simulated hours; any donor stock or lot-state change, including a QC hold followed by clearance, makes it stale and requires the state planner to revalidate); lot or route holds block dispatch and receipt; receipt is idempotent; stock is conserved at every step.

## Map
Leaflet 1.9.4 (vendored, BSD-2) with OpenStreetMap raster tiles (© OpenStreetMap contributors, ODbL). **No administrative boundaries are drawn.** District markers are approximate HQ-town points; warehouses and dealers are synthetic positions. Straight dashed links are schematic; road routes come from the public OSRM demo only when a user presses the button and are indicative. If tiles cannot load, the status says so and a lat/lon graticule is shown.

## Voice
Browser speech recognition is optional, consent-gated, Hindi-pinned, 8-second timeout, with text always available. It is **unverified on physical devices**. BHASHINI/approved Oracle endpoints are **not configured**.

## Audit hash
The SHA-256 on witnesses and audit exports is a *local integrity snapshot* of a synthetic event log. It is not a digital signature and has no trusted timestamp.

## Rollback
The previous console is preserved byte-for-byte at `/dashboard/legacy/`. To roll back, restore `dashboard/legacy/index.html` to `dashboard/index.html` (or redeploy the previous Vercel deployment).

## Tests
`node --test tests/legacy-checks.test.cjs tests/engine.test.cjs`, `python3 -m pytest tests/test_release_gates.py`, and `cd tests && npm ci && node browser.cjs` (Chromium + WebKit at 1280/1024/768/390). `node tests/run-all.cjs` runs everything and writes `evidence/test-report.json`. Source-harness, live-deployment, physical-Safari and microphone results are reported separately and never merged.
