# Product experience release: handover

Internal note, not shipped. Design rationale is in `PRODUCT_EXPERIENCE.md`; the earlier increment is in `EVALUATOR_EXPERIENCE.md`.

| | |
| --- | --- |
| Public URL | https://urvara.syntheontech.com/dashboard/ |
| Code commit (tested) | `31370af482afd99a8ea50a42e477129fa8759646` |
| Deployed commit (`build.json`) | `b8878bad0825d680d708c050f6308828c766b6c4` (adds evidence files only) |
| Previous verified releases | `55e107d` (current before this), `360a6d3` (SLIC release) |
| Rollback | revert `31370af`..`b8878ba` on `slic-2026-12-07-assurance`; no history rewrite |

## Test results (this release)

- Node suites: 74/74. Combined run-all report: 207/207 at `31370af` (source-harness).
- Browser, source harness: 124/124 (Chromium and WebKit; viewports 390, 768, 1024, 1280, 1440).
- Preview deployment: 13/13 live checks; deployed files byte-identical to the repository (64/64).
- Public URL, after release: 124/124 browser checks (Chromium and WebKit) and the HTTP allowlist checks in `evidence/live-check-public-b8878ba.json`.
- No earlier test was weakened. Regression suites run with the interface pinned to English and start from the Operations Centre; the retired overlay-guide tests are replaced by `tests/browser-v4.cjs` (first-time visitor, three viewports, real-engine journey, isolation, Hindi wording, twin, rails, viewport fit).

## Screenshots

`handover/product-experience-screenshots/` (after): home, five journey scenes, twin overview and farm, rails, operations, each at 1440, 768 and 390. Before: `handover/screenshots/` and `handover/post-slic-screenshots/`.

## Limitations

- No physical Safari, iPhone, iPad, WhatsApp in-app browser or microphone; WebKit under Playwright is an engine, not a device.
- Hindi is written for plainness and checked mechanically; no professional translator has reviewed it.
- The journey's approvals are scripted and labelled simulated; they are not access control.
- The brand mark is the existing outline logo; at small sizes it reads as a pale disc.
- The unreachable three-stage code path in `view-guide.js` and the Activity view's separate layout (it does not yet use `flowUI`) are known tidy-ups.
- Nothing connects to a government system; all data is synthetic; budget, duration and pilot figures are unchanged (₹79.50 lakh, 90 days, Jaipur-first).

## Final quality pass (after `b8878ba`)

Surgical changes only; engine, store, adapters, relay and the deployment allowlist are unchanged.

- **Brand mark.** Root cause: `app.css` draws every `.logo` on a near-white disc; the mark is white, so on the stage bar it vanished. Fixed by making the logo background transparent on the stage bar (as the operations header already did) and adding a heavier small-size cut, `assets/syntheon-mark-small.svg` (same geometry, thicker strokes). The original asset is kept.
- **Confirmations.** Scripted-action confirmations in the journey are announced to assistive technology but not drawn on screen, so they can never cover the controls.
- **Exact states.** The journey no longer simulates a farmer collecting the fertiliser: the engine has no dealer-shelf event for the transfer. It shows district-warehouse receipt and stock (engine figures), the dealer-reported stock for the district (unchanged), and the farmer's view using the farmer screen's own wording ("ask your dealer"). Rungs and scene title say "district warehouse".
- **Hindi.** Plainer administrative wording (भेजने वाला ज़िला instead of दाता, योजना इंजन instead of अनुकूलक, स्थानांतरण throughout, "दुकानों में खाद खत्म होने से पहले", समीक्षा instead of पड़ाव). Tests now also reject the old jargon.
- **Next steps.** The last scene ends with FarmGraph (digital twin), operational intelligence (Operations Centre) and technical evidence, each one tap.
- **Share metadata.** Added canonical, locale, image type/alt, site name and Twitter title/description/image; description is short and bilingual. Image is a 1200×630 PNG, 92 KB.
- **Tests.** Existing assertions are unchanged except two in the journey test that encoded the old behaviour (action count 5 → 4, and the farmer-acknowledgement action is now asserted absent). Added checks cover: exact receipt/dealer/farmer states, toasts never overlapping the controls, the three next steps, logo contrast, share metadata, and Hindi jargon.
- **Still open.** The separate 11-stage detailed walkthrough still has a farmer step whose engine action is labelled "I collected it"; it is a farmer self-report in that view and is unchanged.
