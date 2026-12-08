# Post-SLIC evaluator increment — handover

**Public URL:** https://urvara.syntheontech.com/dashboard/ (use the trailing slash)
**Deployed commit:** `55e107d31a55386fcadd18689fce2b5bb2b1c6f1` on `slic-2026-12-07-assurance` (fast-forward from `360a6d3`; no force push, no history rewrite)
**Rollback reference:** `360a6d3d3030ddd37b9372150fcb3cf2f32b311d` (previous verified release); to roll back, push a revert of the range `360a6d3..55e107d` to the release branch.
**Development branch:** `dev/post-slic-evaluator` (carries this note, the live evidence and the screenshots; the release branch was deliberately left at `55e107d` so the deployed commit equals the tested commit).

## What an evaluator now gets

- Landing (command centre): RAJ-URVARA AI, the Hindi subtitle, the one-line description, a Rajasthan map, shortage signals, six connected capabilities, a source-label legend, the language selector, and the Hindi control centre — no splash, login, dialog or state change on opening.
- Three paths: a 60-second overview computed from live state, a five-stage three-minute path, and the eleven-stage detailed walkthrough. Each stage: Hindi/English text, what you see, why it matters, one next action, progress, previous/next/exit. They use the real simulation actions; scripted approvals are labelled.
- Isolation: starting a path stashes the visitor's own simulation under a separate storage key and runs on a clean seed; **Restore my session** is offered on every screen; a reload mid-path never restarts it.
- Existing systems workspace (eight rails), automation timeline (ten-step chain, automatic vs human lanes), FarmGraph explainer and layer explanations, engines explainer with a live DemandCast breakdown, 90-day roadmap with responsibilities and a clearly labelled longer-term vision.
- One voice system: the farmer view opens the shared RAJ-NUTRI assistant (consent → Oracle relay → editable transcript). The older separate browser-speech microphone was removed.
- Relay: hourly caps (30 per IP, 240 total) and a `Sec-Fetch-Site` same-origin requirement on top of the existing per-minute caps. This is abuse mitigation, not authentication.
- Faster first paint: scripts are deferred and a static skeleton paints first (desktop first paint ≈110 ms locally; ≈1.3 s under 1.6 Mbps / 4× CPU throttling versus ≈4.8 s before).

## Evidence (current revisions only)

| Scope | Result | Where |
| --- | --- | --- |
| Source harness at `e5199bc` (code identical to the deployed commit) | 179/179: unit and engine suites, Python release gates, 96 browser checks × (Chromium, WebKit) | `evidence/test-report.json`, `evidence/browser-results-source-harness.json` |
| Protected preview of `55e107d` | 13/13 HTTP checks | `evidence/live-check-preview.json` |
| Public domain at `55e107d` | 96/96 browser checks, plus anonymous 200, private-path 404s, relay capabilities, cross-origin 403, one real relay call | `evidence/browser-results-live-deployment.json`, `evidence/live-check-public-55e107d.json` |

Earlier reports (for `360a6d3` and before) are history, not evidence for this revision.

Screenshots: before = `handover/screenshots/`, after = `handover/post-slic-screenshots/` (and `evidence/screenshots/` for every viewport, Chromium and WebKit, at 1440/1280/1024/768/390).

## Known limitations (stated plainly)

- No physical Safari/iPad/iPhone and no physical microphone testing. WebKit under Playwright is the engine, not the device.
- The Oracle ASR returns an unverified machine transcript; Hindi often comes back in Roman or Urdu script. The assistant resolves the tested cases, and the user can always edit or type. No Oracle speech-synthesis endpoint exists, so spoken answers use the browser's own voices when installed.
- All eight government rails are synthetic fixtures against our assumed schema; none is connected. Role previews are not access control.
- The relay's rate limits are per function instance; same-origin checks are not authentication.
- Synthetic backtests say nothing about real Rajasthan accuracy. LightGBM, RAJ-NUTRI and approved agronomic rules are proposed or planned, not implemented.
- Test-runner evidence reports remain in English by design.
