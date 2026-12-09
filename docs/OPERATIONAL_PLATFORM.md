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
- **Quality holds**: a held lot cannot be received onto the shelf; the dealer may reject it. Under rule set 2 (see below) a hold, or a failed QC result, also follows the goods onto a dealer shelf: shelf stock remembers its lots, and goods from a held or flagged lot stay in the dealer's count but cannot be booked or collected until QC clears the lot.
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

## Officer seats: the RajSSO access refinement

The sandbox is now a dedicated gateway (`#/access`, `view-access.js`, `gateway.css`) with its own layout: no operations sidebar, no evaluator chrome, a plain statement that this is a **Syntheon simulation of a proposed RajSSO integration** and not the State's sign-on. Anonymous access is unchanged: the primary call to action is "Look around without signing in", nothing is stored until a seat is chosen, and no field of any kind exists on the page.

Eight **fictional officer seats** (`officers.js`, `URV.officers`), one per persona, each with a bilingual name, designation, unit, a `SYN-SEAT-nn` reference, an assigned jurisdiction, the application it opens, what it may do and what it may not:

| Seat | Application | Jurisdiction |
| --- | --- | --- |
| State | State Operations Desk | Rajasthan, all twelve synthetic districts |
| District | District Operations Desk | Sikar only |
| Warehouse | Warehouse Console | Sikar depot WH-SIK |
| Dealer | Dealer Counter | Own shop DL-SIK-1 |
| Quality control | Quality Control Desk | State-wide lots and corridors |
| Agronomist | Agronomy Workbench | State-wide, read only |
| Farmer | Kisan Seva (opens in Hindi) | Own holding CASE-SIK-001 |
| Evaluator | Evaluator overview | Everything, read only |

**Work mode.** Once a seat enters, the interface is that officer's daily application: it opens directly on the seat's home, shows an officer header with live briefing figures recomputed from shared state, uses a short role-specific navigation, and drops the evaluator mode switch, workspace dropdown and guided tours. The district is locked to the seat's jurisdiction; tasks, the search index and the dealer and farm lists are limited to it. The identity card says "Signed in (simulated)" and offers "Switch officer", which returns to the gateway. The evaluator seat keeps the evaluator experience.

**Jurisdiction is enforced in the interface layer, not the engine.** `ctx.act` consults `officers.scopeCheck` before dispatching; an out-of-jurisdiction action is refused with a plain message, writes nothing, and returns nothing. The engine's permission table still decides what a *role* may do and stays the backstop. The scripted replay path (`actAs`) is deliberately unscoped. The dealer seat hides the legacy dispatch and receive permissions from its display (`hideCan`); the engine keeps them so logs recorded by earlier builds replay.

**Shared state and switching.** Choosing a seat writes nothing to the event log. Seats share one simulation: the district authorises, the warehouse dispatches, the dealer receives, the farmer books, each from its own application, and exiting keeps the state.

### Changed assertions (access refinement)

No assertion was weakened; each moved because the control it named no longer exists in work mode.

1. `#roleSel` checks after entering a persona now read `URV_APP.ctx.role`, and the sandbox test additionally asserts `#roleSel` is absent. A signed-in officer has no workspace dropdown by design.
2. In the touch-phone test the `access` route checks `#sso-back` instead of `#op-search`, since the gateway has no search.
3. The sidebar identity check is `/simulated/i` (the card now reads "Signed in (simulated)").

New checks: `tests/officers.test.cjs` (11 Node tests) and `tests/browser-v6.cjs` (gateway content and honesty, anonymous access, direct entry for all seats, jurisdiction refusal, seat switching across four seats, Hindi, phone).

### Action-level jurisdiction audit

`officers.js` declares, for every engine action, the parameter that names what it touches (`ACTION_TARGETS`); `tests/officers.test.cjs` fails if an action is added without a row. Targets are looked up from shared state: district (plan destination, transit destination, allocation, dealer, case, anomaly), shop, holding, and **depots** (transfer origins and destinations, allocation depot, counted node). Rules:

- A depot seat acts on a transfer by the depots it touches: it may dispatch a transfer it is party to (origin or destination), receive only transfers into its depot, dispatch or close allocations from its depot, and reconcile only its own depot's count. The depot rule replaces the district rule for those actions, so it may send stock to another district but cannot touch a transfer between other depots. The engine models a transfer dispatch as one action over all legs; this is the simulation's simplification, stated here.
- A district seat acts on its own district only, including alerts: an alert with no district is out of scope for a bound seat.
- A dealer seat acts on its own shop only; a farmer seat on its own holding.
- **Depot stock counts belong to the warehouse seat.** The engine had left `reconcile_count` on the dealer role; it now also permits the warehouse role (an addition, so no old log changes). The dealer seat hides it, with the other legacy warehouse permissions and the evaluator offline-queue demonstration (`hideCan`), and an action a seat hides is refused in the interface (`NOT_FOR_SEAT`) even if called directly.
- The "may act" list on the gateway and in the workspace, the controls, the task list and the action guard all use the same functions (`permitted`, `scopeCheck`, `taskInScope`, `ownsTask`), so a listed action is never always refused and a control never invites a refused one. Notifications and alert lists are scoped the same way.

### Rule set 2 and history

The store stamps every event it appends with `rules: 2`. The engine applies a rule only to events that carry its stamp; earlier events carry none and replay under the earlier rules, so a stored log keeps its recorded outcomes. Rule set 2 is the shelf quality hold above. Shelf provenance (`s.lm.shelfLots`) is kept for every log and changes no outcome by itself. `tests/shelf-hold.test.cjs` replays the same events stamped and unstamped and asserts the different outcomes, and that an unstamped log still loads.

### Third-party loading

The only third-party loads are OpenStreetMap tiles (map and twin views) and, on explicit request, an OSRM route. Tiles now attach after the window `load` event and update when panning stops; if none arrives within 12 s the map says "unavailable" and shows the graticule instead of "loading" for ever. The acceptance harness waits for `domcontentloaded` plus the app's own ready marker instead of the `load` event, and a navigation timeout (and only that) gets one fresh retry that is written into the results file (`retriedAfter`); any assertion failure is final.

### Changed assertions (jurisdiction audit)

1. `tests/officers.test.cjs`: the dealer `hideCan` assertion now lists five hidden actions (was two) and the dealer `cannot` text names counting.
2. `tests/browser.cjs`: navigation waits and one logged retry, as above. No check was removed or loosened.
3. `tests/run-all.cjs` registers `officers.test.cjs` and `shelf-hold.test.cjs` and fails if any `tests/*.test.cjs` file is unregistered. The earlier acceptance run (304) had omitted the officer tests from its Node totals.

### Limits of this refinement

- A seat is a demonstration of role routing and jurisdiction, **not authentication**. Jurisdiction is applied in the browser, so a determined user of the page can bypass it; there is no server-side access control, and none is claimed.
- Officer names, units and references are fictional; no real person, office, rank, emblem or credential appears.

## Limits stated plainly

- No physical Safari, iPhone, WhatsApp or microphone testing. WebKit under Playwright is the engine, not the device.
- The Hindi has been checked mechanically and by reading; it has not had a professional translator's review. The Hindi farmer page is long on a phone.
- A persona is a demonstration of role routing. It is not authentication and not access control.
- Rule set 2 applies to events recorded from this release on. Earlier events replay under the earlier rules, so a hold that followed a booking in an older log does not retroactively undo it.
- Warehouse cover (which drives risk and transfer plans) still counts warehouse stock only, so authorising stock for a dealer lowers it. Network cover (warehouse plus dealer shelves, less goods on hold) is shown beside it and is not used for planning.
- All records are fictional. No government credential, approval, partner claim or model accuracy is implied.

## Verification record (source harness)

Run by `node tests/run-all.cjs` on a clean tree; `evidence/test-report.json` carries the exact commit.

- Node and Python suites: 5 legacy-logic, 34 engine, 12 allocation, 7 FarmGraph, 9 assistant, 7 voice relay, 14 last-mile, 6 live replay, 6 shell, 9 RajSSO, 16 officer seats, 8 shelf-hold, 1 registration guard, 9 release gates (143 in total).
- Browser: 96 checks on Chromium and 96 on WebKit (192 in total; consolidated report 335/335 at `9cf0531`) (desktop 1440/1280, tablet 1024/768, touch phone 390), including eleven journeys in `tests/browser-v5.cjs` and eleven officer-seat, depot-count, shelf-hold and network-cover journeys in `tests/browser-v6.cjs`. English and Hindi are both exercised.
- Screenshots: `handover/operational-platform-screenshots/` (sandbox, evaluator workspace, dealer last-mile view, live replay mid-run and at start, view-error state, phone in English and Hindi) and `evidence/screenshots/`.
- Scope: this is the source harness. The deployed-preview and public-domain checks are separate files (`evidence/live-check-*.json`) and are recorded only after they are run.

`tests/browser.cjs` gained an `allowConsole` option: one test (the deliberate render-failure check) tolerates exactly one named console message. Every other test still fails on any console error.
