# RAJ-URVARA AI — Morning handover (SLIC, 8 Dec 2026)

All data in the app is **synthetic**. No government system is connected. Role switching is an evaluator preview, not authentication. The audit hash is a local integrity snapshot, not a signature.

## 1. Public URL and exact commit

- **Public URL:** https://urvara.syntheontech.com/dashboard/ (anonymous HTTP 200, no Vercel login)
- **Deployed commit:** `360a6d3d3030ddd37b9372150fcb3cf2f32b311d` on branch `slic-2026-12-07-assurance`. `https://urvara.syntheontech.com/dashboard/build.json` shows it.
- **Code under test:** `a5634c4` (the full test report was generated there). The deployed commit adds only the evidence files on top; no code differs.
- **This handover** lives on branch `dev/slic-final-mvp` only, so adding it did not change what the domain serves.
- **Rollback release:** commit `f7ecd5dfee5c6310f2d5d2150f2339d52bbebb45`, Vercel deployment `ric-smart-fertilizer-djgreri5m-okiol.vercel.app` (it served the domain before this work).

## 2. What was built (all working in the deployed app)

- **FarmGraph workspace** (nav item 2): Rajasthan → district → block → synthetic farm. It has a Leaflet/OpenStreetMap map with 12 toggleable layers, a 19-node evidence graph in 7 layers, a context drawer, and search. Every node shows source, as-of time, access status, dependencies and downstream effect. Rule-based insights link to the owning role. No official boundaries are drawn; farm shapes are synthetic hexagons.
- **Distinct stakeholder workspaces** ("My workspace" is the home of each role): State planner, District officer, Warehouse/Dealer, Quality officer, Agronomist/Research (read-only), and Farmer (Hindi, mobile-first). The Can / Cannot lists come from the engine's own permission table.
- **Source → intelligence → action chain:** simulated source envelopes are validated, de-duplicated or quarantined, join the shared state, recompute the P10/P50/P90 forecast and raise tasks. Plans go PROPOSED → district recommends → State approves → dispatch → receipt. A quality hold makes an approval stale until it is revalidated. Allocation is conflict-aware (shared donors, reserve floor, partial fulfilment shown honestly).
- **Scenarios (11):** the original 7 plus weather event, new crop survey, competing shortages and duplicate/inconsistent records. Scenarios only inject simulated source data; they never approve anything.
- **Guided 8-minute demo** (button bottom-left, 11 steps, Reset included). Buttons marked "scripted" run real actions flagged `scripted` in the audit trail; the same steps can be done by hand.
- **RAJ-NUTRI assistant** (button bottom-right, every view): Hindi, English and Hinglish, tolerant of speech-recognition drift. Answers are computed from the live state and change when it changes. It abstains on dose questions and asks which district when it is ambiguous.
- **Voice:** consent → microphone (Safari-compatible MP4/M4A preferred, WebM fallback, 18 s cap) → same-origin relay → Syntheon Oracle ASR → an editable transcript → the grounded assistant → optional browser speech output.
- **Integration health console** (Sources and events): per source system, the contract and freshness SLA, latest event, accepted / duplicate / quarantined counts, freshness, downstream result and production authorisation ("not authorised: synthetic adapter").
- **Preserved:** the 18 legacy checks, the synthetic benchmark, the NutrientTwin / Nutrient Discovery Lab separation, the audit export with SHA-256 and the case witness, and the `scripts/build-public-demo.cjs` allowlist.

## 3. Screenshots of every stakeholder view (live public site, final commit)

In `handover/screenshots/` (1440 px unless noted):

| File | View |
|---|---|
| `01-command-state-overview.png` | Command centre / state overview |
| `02-farmgraph-jaipur-bassi.png` | FarmGraph, Jaipur pilot block Bassi, farm CASE-JAI-001 |
| `03-sources-integration-health.png` | Sources + integration health after a demand surge |
| `04-role-state-planner.png` | State planner workspace (after competing shortages) |
| `05-role-district-officer.png` | District officer workspace |
| `06-role-warehouse-dealer.png` | Warehouse / dealer workspace |
| `07-role-quality-officer.png` | Quality officer workspace |
| `08-role-agronomist-research.png` | Agronomist / research (read-only) |
| `09-role-farmer-hindi.png` | Farmer, Hindi |
| `10-farmer-hindi-mobile.png` | Farmer, Hindi, 390 px phone |
| `11-stock-and-lots.png` | Stock, lots, allocation |
| `12-models-nutrient-forecast.png` | Models / nutrient / forecast |
| `13-assurance-audit.png` | Assurance and audit |
| `14`–`16-ipad-webkit-*.png` | WebKit at iPad size 1024×768: FarmGraph, state workspace, command centre |
| `17-mobile-farmgraph.png` | FarmGraph at 390 px |
| `18-guided-demo-step8-quality-exception.png` | Guided demo mid-run |

I looked at the screenshots for FarmGraph, the state, district, dealer and quality workspaces, the mobile farmer view, the iPad FarmGraph and the guided demo, and fixed what I saw (a blank logo, a clipped guide panel, mobile overflow, workspace defaults). Not every screenshot was inspected pixel by pixel.

## 4. Oracle voice integration and audio-test evidence

- The live capabilities endpoint (`GET https://seva.syntheontech.com/api/v1/voice/capabilities`) reported `ORACLE_LOCAL_WHISPER`, an 18 s limit, a 2,500,000-byte limit, consent required and temporary audio only. The contract is `POST /api/v1/voice/transcribe?consent=true&lang=…` with a multipart `file` field.
- The Oracle's CORS allowlist is an environment setting that does not include this site, so a browser cannot call it directly. I added a **constrained same-origin relay**: `api/voice/transcribe.js` and `api/voice/capabilities.js`. It uses one fixed upstream URL and rebuilds the query from a whitelist. It requires the same origin and explicit consent. It accepts audio types only and caps uploads at 2.5 MB. It applies per-IP and global rate limits plus one in-flight request per instance, and reduces the response to fixed fields. No credentials are involved and no audio is stored. It is not a general proxy. Function timeouts are set in `vercel.json`.
- Real audio through the real Oracle, with the audio produced by macOS text-to-speech. The relay was exercised locally and on the deployed site (English clip through the deployed relay: HTTP 200 in about 9–10 s):

| Clip | Oracle text | Assistant outcome |
|---|---|---|
| Hindi (m4a), "Sikar mein DAP ka kitna stock" | "Sea Kar Me Dha Pika Ki Tna Stalk" | answered Sikar DAP stock (STOCK) |
| Hindi (wav), "Jaipur mein khaad ki maang kitni hai" | Urdu script, Jaipur misheard as "جیکور" | asked which district (CLARIFY) rather than guessing |
| English (m4a) | "which districts need immediate redistribution." (exact) | redistribution list |
| Hindi, `auto` language | Urdu script | answered Sikar DAP stock |

- Relay guard checks: foreign origin 403, missing origin 403, no consent 422 (query and header), unsupported language 422, non-audio type 415, GET 405, empty body 422, oversize 413. Full record: `evidence/oracle-voice-evidence.json` and `tests/voice-relay.test.cjs`.

## 5. Test results (local vs deployed; they are not merged)

- **Local source harness**, `evidence/test-report.json`, **142/142** at code commit `a5634c4`:
  - legacy logic 5/5
  - engine / adapters / i18n / NLU / audit / witness 34/34
  - allocation and scenarios 12/12
  - FarmGraph 7/7
  - assistant grounding 8/8
  - voice relay 5/5
  - Python release gates 9/9
  - browser flows 31/31 on Chromium and 31/31 on WebKit
  - The browser flows include layout at 1440, 1280, 1024, 768 and 390 px and the FarmGraph, workspace, guided-demo and assistant checks.
- **Deployed, public domain** (`evidence/browser-results-live-deployment.json`): the same browser flows, **62/62**, on Chromium and WebKit against `https://urvara.syntheontech.com` at `360a6d3`. This includes real OpenStreetMap tiles. (The assistant check stubs the capabilities probe; the relay itself was checked separately, see section 4.)
- **Deployed, protected preview** of the same commit (`evidence/live-check-preview.json`): **13/13** HTTP checks, including 51/51 deployed files byte-identical to the repository and build stamps.
- **Public-path checks** (curl, anonymous): `/` and `/dashboard/` return 200. `/docs/`, `/tests/`, `/evidence/`, `/scripts/`, `/services/`, `/.git/config` and `/vercel.json` return 404. `/api/voice/capabilities` returns 200. The relay returns 403 for a foreign origin and 200 for a same-origin real clip.

## 6. Remaining limitations (please read before presenting)

- **Not tested:** a physical microphone, real human or dialect speech, Safari/iPad MediaRecorder on a device, and browser speech output. The microphone path was exercised only with a synthesized MediaStream in Chromium (the WebKit attempt was inconclusive and is not claimed). Real `getUserMedia` hangs in headless Chromium here.
- **Hindi ASR quality is weak on synthetic voices**: the Oracle returns Roman or Urdu-script text. The UI therefore always shows an editable "unverified" transcript. English was exact. Latency was 8–18 s per clip. No native dialect accuracy is claimed.
- **No Oracle text-to-speech endpoint exists.** "Speak answers" uses the browser's speech synthesis where the device has a voice; that was not tested on a device.
- **Relay rate limits are per serverless instance** (in memory). The Oracle enforces its own queue and 8/min limit. This is not a global limit.
- **Role previews are not authentication or RBAC.** Pilot coordinates are approximate synthetic anchors. No official boundaries.
- **Forecast presentation** is the existing P10/P50/P90 chart, table and drilldown; I did not build a separate history / assumptions / interventions screen. The **visual refresh** kept the existing navy/teal system with fixes; it is not a full redesign.
- The FarmGraph map shows the state-level view while the toolbar defaults to Jaipur until something is selected.
- `/dashboard/index.html` redirects (308) to `/dashboard/`.
- The legacy export discrepancy noted earlier could not be reproduced.

## 7. The 8-minute demo sequence (use the in-app guide; times are approximate)

1. **State overview** (0.5 min): command centre, calm districts.
2. **FarmGraph** (1.25 min): Jaipur → Bassi → a synthetic farm, switch layers, click nodes (source, time, access, dependencies, downstream).
3. **Incoming source event** (0.75 min): press "Play: Sikar demand surge" and watch validated feeds and the recomputed forecast.
4. **Nutrient intelligence** (0.75 min): a Sikar farm with soil evidence versus the one with none, which abstains.
5. **Predictive demand** (0.5 min): P10/P50/P90, cover days, shortage reasons.
6. **Competing allocation** (0.75 min): press "Play: competing shortages"; see lowest cover first, the reserve floor and honest partial fulfilment.
7. **Officer approval** (0.75 min): district recommends, State approves (scripted buttons or by hand in the inbox).
8. **Quality exception** (0.75 min): the quality officer holds a lot; the approval goes stale.
9. **Warehouse / dealer delivery** (0.75 min): revalidate → approve → dispatch → receive; stock conserved; duplicate receipts are rejected.
10. **Hindi farmer confirmation** (0.75 min): ask in Hindi, then the farmer confirms receipt.
11. **Evidence export** (0.5 min): export the audit file, then verify it on the Assurance page.

## 8. How to reset

In the guide press **Reset demo** and confirm. Or go to **Assurance and audit → reset**. State is kept in the browser's local storage; resetting archives and clears it.

## 9. Check on a physical iPad (not done by me)

- Load https://urvara.syntheontech.com/dashboard/ in Safari in landscape and portrait: FarmGraph map pan/zoom, graph scrolling, the layer panel, the guide panel and the assistant panel, with no horizontal overflow.
- Tap the microphone: allow the permission prompt, tick consent, record about 5 s in Hindi and English, then check that the transcript appears and is editable.
- Check "Speak answers" produces audio in the Hindi and English voices installed on the device.

## 10. Rollback instructions

- **Fast rollback of the domain:** in the Vercel dashboard (project `ric-smart-fertilizer`, team `okiol`), open deployment `ric-smart-fertilizer-djgreri5m-okiol.vercel.app` and re-assign the domain `urvara.syntheontech.com` to it. Or run `vercel alias set ric-smart-fertilizer-djgreri5m-okiol.vercel.app urvara.syntheontech.com`. I did not test this command.
- **The domain follows the branch.** Pushing to `slic-2026-12-07-assurance` moved it automatically, so the source-level rollback is to reset the release branch to `f7ecd5d`. That is a force-push and I did not do it; it is your call.
- No DNS, GoDaddy, MX, other project or Vercel protection setting was touched.

## Offline demonstration package

`handover/urvara-offline-demo.zip` is the allowlisted public build plus a short README. Unzip it and open `dashboard/index.html`; it works with no network. I checked this by opening it from a file:// path with the browser set offline and running the guide. Map tiles and the voice relay need a network. See `handover/README-OFFLINE.txt`.
