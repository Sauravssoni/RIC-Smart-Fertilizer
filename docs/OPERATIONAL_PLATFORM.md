# Operational platform transformation

Internal engineering note. Not shipped to the public site (`scripts/build-public-demo.cjs` allowlists only the dashboard and its API). It supplements `docs/PRODUCT_EXPERIENCE.md`, which describes the evaluator journey, and does not replace it.

## Goal

Earlier releases read like a guided presentation. This increment makes the application behave like an agricultural operations platform: an institutional shell, stakeholder workspaces that differ in information architecture and controls, a last-mile chain from warehouse to farmer, and a live replay that drives the real engine. The pitch scenes remain, as an optional tour.

Everything runs on one deterministic, event-sourced engine. The seed identifier is unchanged, so logs recorded by earlier builds still replay.

## Institutional shell

- Compact header: brand, global context (district, crop, fertiliser, season), operational search, task inbox, notification centre, data-freshness indicator, identity and workspace switcher, language, preferences.
- Grouped sidebar; the former overlay tours are an optional "Guided" section.
- Navy, ivory and teal; Devanagari set with a dedicated font stack and larger line height.
- Notifications, freshness and task counts are **derived from engine state** (`shell-data.js`), never stored or invented. Search covers districts, facilities, farms, lots, plans, allocations and bookings in both languages.
- Preferences (language, text size, density, context) persist locally; hostile or stale stored values fall back to defaults.

## RajSSO Integration Sandbox

Title: "RajSSO Integration Sandbox — राजस्थान एकल साइन-ऑन का प्रस्तावित प्रदर्शन".

- States on the page that it is **not** the official sign-on. It has no input field of any kind, no government logo, and sends nothing anywhere.
- Eight fictional personas (`DEMO-*` identifiers): State Agriculture Administrator, District Agriculture Officer, Warehouse Manager, Fertilizer Dealer, Quality Control Officer, Agronomist / Research Officer, Farmer, Independent Evaluator (read only).
- The proposed production flow (official sign-in, signed assertion, signature verification and role mapping, server-side checks with audit) is shown in a separate section and every step is marked *proposed*.
- A "session" is a role choice kept in the browser. Exit forgets the choice and keeps the shared simulation; Restore brings the last persona back; Reset restores the seed. The visitor can use the whole application without ever opening the sandbox.
- The engine's permission table, not the persona, decides what an action may do. The evaluator persona cannot change state (`tests/sso.test.cjs`).

## Stakeholder workspaces

One `work` route, a different workspace per role (`work-ws.js`, `view-work.js`):

| Role | Information and controls |
| --- | --- |
| State | Statewide shortage map and table, protected reserves, plans register, approvals |
| District | Block coverage, dealers, recommendations, **dealer allocation** |
| Warehouse | Lot stock, approved dispatches, dispatches to dealers (partial allowed), receipts |
| Dealer | Own shelf, authorised deliveries, receipt (accept all, part or none, with reasons), shelf count, bookings |
| QC | Inspection queue, lots in transit with hold and **clear** (clearing needs a review note and a sample reference), audit history |
| Agronomist | Soil evidence, requirement calculator with uncertainty. Read only |
| Farmer | Availability by dealer, booking, collection, grounded help |
| Evaluator | Read-only overview of every route |

A `warehouse` role is new; the earlier dealer permission to dispatch and receive warehouse transfers is kept so existing logs replay.

## Last-mile chain

warehouse stock → dealer allocation → dealer dispatch → dealer receipt → shelf → farmer booking → farmer collection (`s.lm` in the engine).

- **Conservation** is checked over a ledger that includes goods in dealer transit and on the shelf.
- **Partial fulfilment**: an allocation can be sent in several deliveries; the remainder defaults to what is left.
- **Duplicate protection**: one open booking per farm and grade; a delivery cannot be received twice.
- **Rejected receipts**: a short or rejected receipt needs a written reason; rejected tonnes return to the warehouse.
- **Quality holds**: a held lot cannot be received onto the shelf; the dealer may reject it. Holds do **not** reach goods already on a shelf (stated on the page).
- Farmer bookings draw only on the **traced shelf**, never on the dealer-reported figure. The assistant keeps three numbers apart: warehouse stock, dealer-reported stock, traced shelf.

## Live operational replay

`#/live`. Nothing starts until the evaluator presses Start. Fourteen steps, each a real engine event: time, sales report, bookings, recommendation, approval, dispatch, arrival, receipt, allocation, dealer dispatch, dealer arrival, dealer receipt, booking, collection. Controls: start, play, pause, advance, replay, reset, exit. Steps taken on behalf of a person are dispatched with `scripted: true` and appear as such in the audit trail. Before and after values are recomputed from state. Starting stashes the visitor's own simulation; Exit restores it.

## Guided working day

An optional strip inside the real application (`view-day.js`). It highlights the real control for the current step, never navigates by itself, never covers the screen, completes a step when the shared state shows the work was really done, and can be stopped at any time.

## Hindi and the assistant

The RAJ-NUTRI assistant is unchanged in transport (same-origin relay, consent, editable transcript, typed fallback, honest speech status). It now answers from the current workspace and district and says which workspace it answered for.

## Changed assertions (regression record)

No assertion was weakened. Two earlier steps in `tests/browser.cjs` now act as the new `warehouse` role instead of `dealer`, because dispatch belongs to the warehouse:

1. The inbox dispatch click (still asserts the plan reaches IN_TRANSIT).
2. The quality-hold blocker check on the dispatch card (still asserts the LOT_HOLD blocker is shown and the dispatch control is disabled).

The legacy dealer permission is retained, so old logs still replay. The `--only` filter now also accepts several names separated by `|`.

Test hygiene fixed in this increment: duplicate element ids (the delivery table and the task card shared ids; the sandbox status line and the "State" persona button both used `sso-state`) and a stale typed value that overrode the new suggested remainder after a partial dispatch.

## Limits stated plainly

- No physical Safari, iPhone, WhatsApp or microphone testing. WebKit under Playwright is the engine, not the device.
- The Hindi has been checked mechanically and by reading; it has not had a professional translator's review. The Hindi farmer page is long on a phone.
- A persona is a demonstration of role routing. It is not authentication and not access control.
- Quality holds do not reach goods already on a dealer shelf.
- District "cover days" counts warehouse stock only, so authorising stock for a dealer lowers it.
- All records are fictional. No government credential, approval, partner claim or model accuracy is implied.

## Verification record (source harness)

Run by `node tests/run-all.cjs` on a clean tree; `evidence/test-report.json` carries the exact commit.

- Node and Python suites: 5 legacy-logic, 34 engine, 12 allocation, 7 FarmGraph, 9 assistant, 7 voice relay, 14 last-mile, 6 live replay, 6 shell, 9 RajSSO, 9 release gates.
- Browser: 85 checks on Chromium and 85 on WebKit (desktop 1440/1280, tablet 1024/768, touch phone 390), including eleven new journeys in `tests/browser-v5.cjs`. English and Hindi are both exercised.
- Screenshots: `handover/operational-platform-screenshots/` (sandbox, evaluator workspace, dealer last-mile view, live replay mid-run and at start, view-error state, phone in English and Hindi) and `evidence/screenshots/`.
- Scope: this is the source harness. The deployed-preview and public-domain checks are separate files (`evidence/live-check-*.json`) and are recorded only after they are run.

`tests/browser.cjs` gained an `allowConsole` option: one test (the deliberate render-failure check) tolerates exactly one named console message. Every other test still fails on any console error.
