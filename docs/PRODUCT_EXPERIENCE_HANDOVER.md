# Product experience release: handover

Internal note, not shipped. Design rationale is in `PRODUCT_EXPERIENCE.md`; the earlier increment is in `EVALUATOR_EXPERIENCE.md`.

| | |
| --- | --- |
| Public URL | https://urvara.syntheontech.com/dashboard/ |
| Code commit (tested, latest) | `0c45498909e3b921f1b2401fe6b60012cbc84dd8` (earlier: `31370af`, `50777b2`) |
| Deployed commit (`build.json`) | `f8b2ba354dd7e2fcefd4358b6350016284417a04` (adds evidence files only; earlier `b8878ba`, `175a76d`) |
| Previous verified releases | `175a76d`, `b8878ba`, `55e107d`, `360a6d3` (SLIC release) |
| Rollback | revert on `slic-2026-12-07-assurance`; no history rewrite. `55e107d` is the last release before the product-experience work |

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

### Narrow phones in English (found by emulating a real touch phone)

In English the stage bar's mode switch was 396 px wide inside a 390 px screen. A real phone then widens its layout viewport (413 px), zooms out, and the fixed journey controls fall off the bottom of the screen. Hindi, the default, was unaffected, and width-only tests had only measured Hindi. The switch now shrinks and wraps below 560 px; eight new checks cover Hindi and English at 360 and 390 px on the home, every journey scene, twin, rails and operations (verified to fail without the fix).

### Results after the final pass

- Source harness: 231/231 at `0c45498` (74 Node, 148 browser checks per run on Chromium and WebKit; the previous 207 are all still there, 24 added).
- Preview deployment: 13/13, files identical to the repository (65/65).
- Public URL: 148/148 browser checks. An earlier run of the same commit had one `page.goto` timeout on the share-metadata test (network); the test passed twice on rerun and the full suite then passed 148/148. See `evidence/live-check-public-f8b2ba3.json`.
- Public URL on an emulated touch phone (Android Chrome user agent with a WhatsApp token), both languages: no overflow, controls tappable. WhatsApp-style crawler fetch: metadata complete, image 200 `image/png`, 92,711 bytes, no redirect.
- Screenshots: `handover/final-pass-screenshots/` (public, touch-phone emulation, both languages).
- Not verified: the real WhatsApp app on a device, physical Safari/iPhone, a professional Hindi review.
