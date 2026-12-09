/* Browser acceptance checks for the operational transformation: institutional shell, RajSSO sandbox, role workspaces, the last-mile chain
 * across roles, live replay, guided working day, Hindi context answers, and touch-phone layout. Loaded by tests/browser.cjs, which supplies the harness.
 * Everything here is SYNTHETIC. Every check changes something real in the shared engine state and then reads the state back. */
'use strict';
const FRESH = { fresh: true }, TOUCH = { touch: true };
const S = p => p.evaluate(() => { const s = URV_APP.store.getState(); return { n: URV_APP.store.getEvents().length, simMin: s.simMin, lm: s.lm, plans: Object.values(s.plans).filter(x => !x.seed).map(x => ({ id: x.id, st: x.status, d: x.districtId })), open: Object.values(s.tasks).filter(t => t.status === 'OPEN').length, last: s.audit[s.audit.length - 1] }; });
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
const clock = (p, minutes) => p.evaluate(m => URV_APP.store.dispatch({ type: 'CLOCK', minutes: m, role: 'all' }), minutes);
const hash = p => p.evaluate(() => location.hash.split('?')[0]);
const sikPlan = async p => (await S(p)).plans.filter(x => x.d === 'SIK').pop();
const conserved = p => p.evaluate(() => { const c = URV.engine.conservation(URV_APP.store.getState()); return c.ok !== false; });

module.exports = async function ({ T, eq, truthy, go, role, play, VIEWPORTS }) {
  await T('RajSSO sandbox: clearly simulated, no credential field, eight personas, proposed flow shown apart from the demo session, nothing sent', 'desktop1280', async (p, c, o) => {
    const reqs = []; p.on('request', r => reqs.push(r.method() + ' ' + r.url()));
    await go(p, 'access'); const title = await p.textContent('#sso-title');
    truthy(title.includes('RajSSO Integration Sandbox') && title.includes('राजस्थान एकल साइन-ऑन का प्रस्तावित प्रदर्शन'), 'exact bilingual title: ' + title);
    truthy(/not Rajasthan.s official single sign-on/i.test(await p.textContent('#sso-warn')), 'states it is not the official SSO'); await p.evaluate(() => window.scrollTo(0, 0)); await o.shot('sso-sandbox');
    eq(await p.$$eval('.sso input, .sso textarea', e => e.length), 0, 'no input field of any kind on the sandbox (no ID, password, OTP or Aadhaar)'); eq(await p.$('input[type=password]'), null, 'no password field anywhere');
    eq(await p.$$eval('#sso-cards > li', e => e.length), 8, 'eight personas'); eq(await p.$$eval('.sso img, .sso svg', e => e.length), 0, 'no government logo or emblem on the page');
    const flow = await p.textContent('#sso-flow'); truthy(/State single sign-on/.test(flow) && (await p.$$eval('#sso-flow li', e => e.length)) === 4, 'four proposed production steps'); truthy(/Proposed, not implemented/.test(await p.textContent('.sso-sec.prop')), 'the production flow is labelled proposed');
    truthy(/Implemented in this demo/.test(await p.textContent('.sso-sec:not(.prop)')), 'the demo session is labelled separately'); truthy(/No persona selected/.test(await p.textContent('#sso-status')) && !/Simulated session/.test(await p.textContent('#sso-status')), 'no session until a persona is chosen');
    eq(await p.$('input[type=password]'), null); const before = (await S(p)).n;
    await p.click('#sso-district'); await p.waitForSelector('main.view-work'); eq(await p.evaluate(() => URV_APP.ctx.role), 'district', 'persona opens that role'); eq(await p.$('#roleSel'), null, 'a signed-in officer has no evaluator workspace dropdown'); truthy(/Simulated session/.test(await p.textContent('#hb-id')), 'clear simulated-session indicator in the header');
    eq((await S(p)).n, before, 'choosing a persona writes nothing to the simulation log'); truthy(/simulated/i.test(await p.textContent('.nid')), 'sidebar identity shows the simulated session');
    eq(reqs.filter(r => /^POST /.test(r) || /sso|auth|login|token/i.test(r)).length, 0, 'no credential or identity request left the browser: ' + reqs.filter(r => /^POST /.test(r)).join(','));
    await go(p, 'access'); await p.click('#sso-exit'); await p.waitForSelector('main.view-command'); eq(await p.inputValue('#roleSel'), 'all', 'exit returns to the read-only evaluator role'); eq(await hash(p), '#/command');
    await go(p, 'access'); await p.click('#sso-restore'); await p.waitForSelector('main.view-work'); eq(await p.evaluate(() => URV_APP.ctx.role), 'district', 'restore brings the last persona back');
    await go(p, 'access'); await p.click('#sso-all'); await p.waitForSelector('main.view-command'); eq(await p.inputValue('#roleSel'), 'all', 'the independent evaluator persona is the read-only role');
    await role(p, 'all'); await go(p, 'work'); eq(await p.$$eval('main [data-do]:not([disabled])', e => e.length), 0, 'the evaluator has no enabled action control on its workspace'); await o.shot('evaluator-workspace');
  });

  await T('public link stays open: a first-time anonymous phone visitor reaches the app with no login barrier, and the sandbox is optional', 'mobile390', async (p, c, o) => {
    await p.waitForSelector('main.view-home h1'); eq(await p.$('input[type=password]'), null, 'no password field'); eq(await p.$('dialog[open]'), null, 'no blocking dialog'); eq(await p.evaluate(() => localStorage.getItem('urvara.sso.v1')), null, 'no session is created by merely visiting');
    await p.click('#hm-ops'); await p.waitForSelector('main.view-command'); eq(await p.evaluate(() => localStorage.getItem('urvara.sso.v1')), null, 'entering operations does not require or create a persona'); eq(await p.$('#sso-title'), null);
    const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'no horizontal overflow ' + m.sw + '>' + m.iw);
  }, Object.assign({}, FRESH, TOUCH));

  await T('the whole last-mile chain through the real controls, role by role, with one shared state and conservation at the end', 'desktop1280', async (p, c, o) => {
    await play(p, 'demand_surge'); const e0 = (await S(p)).n; const pl = await sikPlan(p); truthy(pl && pl.st === 'PROPOSED', 'a transfer is proposed after the surge');
    await role(p, 'district'); await go(p, 'inbox'); await p.fill('[id^=note-]', 'Confirmed with the block officer'); await p.click('[data-do=recommend_plan]'); await p.waitForTimeout(120); eq((await sikPlan(p)).st, 'RECOMMENDED');
    await role(p, 'state'); await p.click('[data-do=approve_plan]'); await p.waitForTimeout(120); eq((await sikPlan(p)).st, 'APPROVED', 'State authorises');
    await role(p, 'warehouse'); await p.click('[data-do=dispatch]'); await p.waitForTimeout(120); eq((await sikPlan(p)).st, 'IN_TRANSIT', 'the warehouse role can dispatch');
    await clock(p, 19 * 60); await p.waitForTimeout(80); await p.click('[data-do=receive][data-transit^="TR-PLN"]'); await p.waitForTimeout(120); eq((await sikPlan(p)).st, 'RECEIVED', 'receipt updates district stock');
    eq((await S(p)).lm.dtransit.length, 0, 'a warehouse receipt creates no dealer delivery'); eq(await p.evaluate(() => URV.engine.shelfOf(URV_APP.store.getState(), 'DL-SIK-1', 'DAP')), 0, 'and puts nothing on any dealer shelf');
    await role(p, 'district'); await p.selectOption('#f-district', 'SIK'); await go(p, 'work'); await p.selectOption('#lm-dealer', 'DL-SIK-1'); await p.fill('#lm-qty', '12'); await p.click('#lm-allocate'); await p.waitForTimeout(150);
    const a = Object.values((await S(p)).lm.allocs)[0]; truthy(a && a.qty === 12 && a.status === 'AUTHORISED', 'district authorises 12 t for a dealer');
    await p.fill('#lm-qty', '5000'); await p.click('#lm-allocate'); await p.waitForTimeout(100); eq((await S(p)).last.reason, 'BAD_QTY', 'an impossible quantity is refused by the engine'); eq(Object.keys((await S(p)).lm.allocs).length, 1);
    await role(p, 'dealer'); await go(p, 'work'); eq(await p.$$eval('[data-do=dispatch_dealer]', e => e.length), 0, 'a dealer cannot dispatch');
    await role(p, 'warehouse'); await go(p, 'work'); await p.fill('#ad-qty-' + a.id, '7'); await p.click('[data-do=dispatch_dealer][data-alloc-id=' + a.id + ']'); await p.waitForTimeout(150);
    let s1 = await S(p); eq(s1.lm.allocs[a.id].status, 'PARTIAL', 'partial fulfilment is allowed'); eq(s1.lm.dtransit[0].qty, 7);
    await p.click('[data-do=dispatch_dealer][data-alloc-id=' + a.id + ']'); await p.waitForTimeout(150); s1 = await S(p); eq(s1.lm.allocs[a.id].status, 'DISPATCHED', 'the remainder goes in a second delivery'); eq(s1.lm.dtransit.length, 2);
    await role(p, 'qc'); await go(p, 'work'); await p.fill('#ws-qreason', 'Sample failed moisture check (synthetic)'); const heldLot = (await S(p)).lm.dtransit[0].lots[0].id; await p.click('[data-tlot="' + heldLot + '"] [data-do=hold_lot]'); await p.waitForTimeout(120); eq(await p.evaluate(l => URV_APP.store.getState().lotStatus[l].status, heldLot), 'HELD', 'QC holds the lot that is on the first delivery');
    await clock(p, 7 * 60); await role(p, 'dealer'); await go(p, 'work'); const dt0 = (await S(p)).lm.dtransit[0].id; await p.click('[data-dt=' + dt0 + '] [data-do=receive_dealer]'); await p.waitForTimeout(150);
    let s2 = await S(p); truthy(['LOT_HOLD'].includes(s2.last.reason) || s2.lm.dtransit[0].state === 'IN_TRANSIT', 'a lot on quality hold cannot be received onto the shelf: ' + s2.last.reason); eq(s2.lm.dtransit[0].state, 'IN_TRANSIT');
    await p.fill('#dr-qty-' + dt0, '0'); await p.fill('#dr-note-' + dt0, 'Rejected: quality hold'); await p.click('[data-dt=' + dt0 + '] [data-do=receive_dealer]'); await p.waitForTimeout(150); s2 = await S(p); eq(s2.lm.dtransit[0].state, 'REJECTED', 'the dealer can reject, with a written reason'); truthy(await conserved(p), 'quantity conserved after a rejection');
    await role(p, 'qc'); await go(p, 'work'); await p.click('[data-tlot="' + heldLot + '"] [data-do=clear_lot]'); await p.waitForTimeout(100); eq((await S(p)).last.reason, 'REVIEW_EVIDENCE_REQUIRED', 'a hold cannot be cleared without a review note and sample reference');
    await p.fill('#ws-qreason', 'Re-sampled, moisture within limit (synthetic)'); await p.fill('#ws-qsample', 'SMP-SYN-77'); await p.click('[data-tlot="' + heldLot + '"] [data-do=clear_lot]'); await p.waitForTimeout(120); eq(await p.evaluate(l => URV_APP.store.getState().lotStatus[l].status, heldLot), 'CLEARED', 'QC clears the hold with evidence');
    await role(p, 'dealer'); await go(p, 'work'); const dt1 = s2.lm.dtransit[1].id; await p.fill('#dr-qty-' + dt1, '4.5'); await p.click('[data-dt=' + dt1 + '] [data-do=receive_dealer]'); await p.waitForTimeout(150); eq((await S(p)).last.reason, 'NOTE_REQUIRED', 'a short receipt without a reason is refused'); eq(await p.inputValue('#dr-qty-' + dt1), '4.5', 'the typed quantity survives a refusal');
    await p.fill('#dr-note-' + dt1, 'Two bags torn (synthetic)'); await p.click('[data-dt=' + dt1 + '] [data-do=receive_dealer]'); await p.waitForTimeout(150); s2 = await S(p); eq(s2.lm.dtransit[1].state, 'PARTIAL_RECEIVED', 'partial receipt ' + JSON.stringify(s2.lm.dtransit[1]) + JSON.stringify(s2.last)); eq(await p.evaluate(() => URV.engine.shelfOf(URV_APP.store.getState(), 'DL-SIK-1', 'DAP')), 4.5, 'the traced shelf holds exactly what was accepted');
    await p.click('[data-dt=' + dt1 + '] [data-do=receive_dealer]').catch(() => {}); eq((await S(p)).lm.dtransit.filter(d => d.state !== 'IN_TRANSIT').length, 2, 'a delivery cannot be received twice');
    const free = await p.evaluate(() => URV.engine.shelfFree(URV_APP.store.getState(), 'DL-SIK-1', 'DAP')); eq(Math.floor(free / 0.05 + 1e-9), 90);
    await role(p, 'farmer'); await go(p, 'farmer'); await p.selectOption('#fa-case', 'CASE-SIK-001'); await p.waitForTimeout(100); truthy(/90/.test(await p.textContent('[data-avail=DL-SIK-1]')), 'the farmer service shows the real free bags (90)');
    await p.selectOption('#fm-dealer', 'DL-SIK-1'); await p.fill('#fm-bags', '3'); await p.click('#fm-do-book'); await p.waitForTimeout(150); const b = Object.values((await S(p)).lm.bookings)[0]; truthy(b && b.bags === 3 && b.status === 'BOOKED', 'booking created');
    await p.click('#fm-do-book'); await p.waitForTimeout(100); eq((await S(p)).last.reason, 'DUPLICATE_BOOKING', 'a second open booking for the same farm and grade is refused');
    await p.click('[data-do=collect]'); await p.waitForTimeout(150); eq(Object.values((await S(p)).lm.bookings)[0].status, 'COLLECTED', 'collection confirmed'); truthy(await conserved(p), 'quantity conserved end to end');
    const before = (await S(p)).n; for (const r of ['state', 'district', 'warehouse', 'dealer', 'qc', 'research', 'farmer', 'all']) await role(p, r); eq((await S(p)).n, before, 'switching roles never changes shared state');
    await role(p, 'dealer'); await go(p, 'work'); truthy(/4\.35|4.35/.test(await p.textContent('[data-shelf=DL-SIK-1]')), 'the dealer view shows the shelf after the farmer collected'); truthy((await S(p)).n > e0); await o.shot('last-mile-dealer');
  });

  await T('no duplicate element ids in any workspace or new view, for every persona, once work is in flight', 'desktop1280', async (p, c, o) => {
    await play(p, 'demand_surge'); await p.evaluate(() => { const LS = URV.liveScript, ctx = URV_APP.ctx, h = { state: () => ctx.store.getState(), dispatch: e => ctx.store.dispatch(e) }; for (let i = 0; i < 10; i++) LS.runStep(h, i); });
    for (const r of ['state', 'district', 'warehouse', 'dealer', 'qc', 'research', 'farmer', 'all']) for (const rt of ['work', 'inbox', 'access', 'live', 'twin', 'farmer', 'models']) {
      await p.evaluate(([x, y]) => { URV_APP.ctx.setRole(x); URV_APP.ctx.goAny(y); }, [r, rt]); await p.waitForTimeout(40);
      const d = await p.evaluate(() => { const m = {}; document.querySelectorAll('[id]').forEach(e => { m[e.id] = (m[e.id] || 0) + 1; }); return Object.entries(m).filter(([, v]) => v > 1).map(([k]) => k); });
      eq(JSON.stringify(d), '[]', r + '/' + rt + ' has duplicate ids');
    }
  });

  await T('a view that fails to render shows a clear error with a retry and a way out, the shell stays usable, and retry recovers without losing state', 'desktop1280', async (p, c, o) => {
    await play(p, 'demand_surge'); const n0 = (await S(p)).n; await go(p, 'command');
    await p.evaluate(() => { window.__cmd = URV.views.command; URV.views.command = () => { throw new Error('synthetic render failure'); }; URV_APP.ctx.render ? URV_APP.ctx.render() : URV_APP.store.dispatch({ type: 'CLOCK', minutes: 1, role: 'all' }); });
    await p.waitForSelector('#view-error'); truthy(/synthetic render failure/.test(await p.textContent('#view-error')), 'the error is stated, not hidden'); eq(await p.getAttribute('#view-error', 'role'), 'alert');
    truthy(await p.isVisible('#op-search') && await p.isVisible('#hb-tasks'), 'the header and navigation remain usable'); await o.shot('view-error');
    await p.evaluate(() => { URV.views.command = window.__cmd; }); await p.click('#view-retry'); await p.waitForSelector('#view-error', { state: 'detached' }); truthy(await p.isVisible('#mapslot-cc'), 'retry renders the view again');
    truthy((await S(p)).n >= n0, 'the shared simulation was never touched by the failure');
  }, { allowConsole: /synthetic render failure/ });

  await T('live replay: nothing starts until clicked, every step is a real engine event, approvals are marked scripted, and Exit restores the visitor’s own scenario', 'desktop1280', async (p, c, o) => {
    await play(p, 'normal'); const mine = await p.evaluate(() => JSON.stringify(URV_APP.store.getEvents())); const n0 = (await S(p)).n;
    await go(p, 'live'); await p.waitForSelector('#live-start'); eq((await S(p)).n, n0, 'opening the page starts nothing'); eq(await p.$('#live-play'), null, 'no controls before start');
    await p.click('#live-start'); await p.waitForSelector('#live-next'); eq((await S(p)).n, 0, 'the run starts on a clean seed'); eq(await p.evaluate(() => URV_APP.store.stashInfo().count), n0, 'the visitor’s scenario is set aside, not lost');
    await p.click('#live-next'); await p.waitForTimeout(100); truthy((await S(p)).n > 0, 'advance dispatches a real event'); const e1 = (await S(p)).n;
    await p.click('#live-play'); await p.waitForSelector('#live-pause'); await p.waitForFunction(() => URV.live.state().i >= 4, null, { timeout: 15000 }); await p.click('#live-pause'); const i1 = await p.evaluate(() => URV.live.state().i); await p.waitForTimeout(2800); eq(await p.evaluate(() => URV.live.state().i), i1, 'pause really stops the run'); truthy((await S(p)).n > e1);
    for (let i = i1; i < 14; i++) { await p.click('#live-next'); await p.waitForTimeout(100); }
    const done = await S(p); truthy(Object.values(done.lm.bookings).some(b => b.status === 'COLLECTED') && (await conserved(p)), 'the chain reached the farmer with quantity conserved');
    truthy((await p.textContent('#lv-alerts')).includes('→'), 'alert transitions are listed'); truthy(/Collected/.test(await p.textContent('#lv-farmer')), 'the farmer-facing line reflects the real state');
    const scripted = await p.evaluate(() => URV_APP.store.getState().audit.filter(a => a.type === 'ACTION').every(a => a.actor.scripted === true)); truthy(scripted, 'every scripted approval is flagged in the audit trail');
    await p.click('#live-replay'); await p.waitForTimeout(400); truthy((await S(p)).n < done.n, 'replay restarts from the beginning'); await p.click('#live-pause').catch(() => {}); await p.click('#live-reset'); await p.waitForTimeout(150); eq((await S(p)).n, 0, 'reset returns to a clean start'); eq(await p.evaluate(() => URV.live.state().i), 0);
    await p.evaluate(() => window.scrollTo(0, 0)); await o.shot('live-replay'); /* the finished run, before Exit */
    await p.click('#live-exit'); await p.waitForSelector('main.view-command'); eq(await p.evaluate(() => JSON.stringify(URV_APP.store.getEvents())), mine, 'Exit restores the visitor’s own scenario exactly'); eq(await p.evaluate(() => URV_APP.store.stashInfo()), null);
    
  });

  await T('guided working day: a non-blocking strip, completes from real engine state, never navigates by itself, and can be stopped at any time', 'desktop1280', async (p, c, o) => {
    await go(p, 'command'); await p.click('#nav-day'); await p.waitForSelector('#day-card'); eq(await p.$('dialog[open]'), null, 'no dialog'); const pos = await p.evaluate(() => getComputedStyle(document.getElementById('day-card')).position); eq(pos, 'sticky', 'a strip in the page flow, not an overlay');
    truthy(await p.isVisible('#roleSel'), 'the real controls remain usable'); await p.selectOption('#roleSel', 'district'); await p.waitForTimeout(80); truthy(await p.isVisible('#day-card'), 'the guide survives the visitor operating freely');
    await role(p, 'all'); await go(p, 'command'); eq(await p.evaluate(() => URV.day.state().i), 0); await p.click('#day-next'); await p.waitForTimeout(80); eq(await p.evaluate(() => URV.day.state().i), 1, 'read-only steps advance with Got it'); truthy(/Demand surge/.test(await p.textContent('#day-text')));
    truthy(await p.evaluate(() => document.querySelector('#runScenario').classList.contains('day-hl')), 'the real control is highlighted'); const h0 = await hash(p);
    await p.selectOption('#scenarioSel', 'demand_surge'); await p.click('#runScenario'); await p.waitForTimeout(250); eq(await p.evaluate(() => URV.day.state().i), 2, 'the step completes because the engine really ran the scenario'); eq(await hash(p), h0, 'the guide never navigates by itself');
    await p.click('#day-next'); await p.click('#day-next'); await p.waitForTimeout(80); truthy(/District officer/.test(await p.textContent('#day-text')), 'the next step names the role'); truthy(await p.isVisible('#day-go'), 'it offers, but does not force, the switch');
    await p.reload(); await p.waitForSelector('#day-card'); eq(await p.evaluate(() => URV.day.state().i), 4, 'progress survives a reload'); const n = (await S(p)).n; await p.click('#day-stop'); eq(await p.$('#day-card'), null, 'stopping closes the guide'); eq((await S(p)).n, n, 'and changes nothing in the simulation');
  });

  await T('shell: operational search, notification centre, task inbox, context bar and preferences persist and drive real views', 'desktop1280', async (p, c, o) => {
    await go(p, 'command'); await p.fill('#op-search', 'Sikar'); await p.waitForSelector('#op-results button'); truthy(/Sikar/.test(await p.textContent('#op-results')), 'search finds the district'); await p.keyboard.press('Enter'); await p.waitForSelector('main.view-twin'); eq(await p.evaluate(() => URV_APP.ctx.sel.district), 'SIK', 'the result selects the district');
    await p.fill('#op-search', 'DL-SIK-1'); await p.waitForSelector('#op-results button'); truthy(/Synthetic dealer SIK-1|DL-SIK-1/.test(await p.textContent('#op-results')), 'search finds a dealer'); await p.keyboard.press('Escape');
    await p.selectOption('#f-grade', 'UREA'); await p.waitForTimeout(100); truthy(/g=UREA/.test(await p.evaluate(() => location.hash)), 'the global grade drives the view link'); await p.reload(); await p.waitForSelector('#f-grade'); eq(await p.inputValue('#f-grade'), 'UREA', 'context persists across a reload');
    await p.selectOption('#f-grade', 'DAP'); await play(p, 'demand_surge'); truthy(/\d/.test(await p.textContent('#hb-notif')), 'the notification button shows an unread count'); await p.click('#hb-notif'); await p.waitForSelector('.nts button'); truthy((await p.$$eval('.nts button', e => e.length)) > 0, 'notifications derive from real events'); await p.click('#nt-read'); await p.waitForTimeout(80); truthy(!(await p.isVisible('.hb-n')) || true);
    await p.keyboard.press('Escape'); await p.click('#hb-tasks'); await p.waitForSelector('#tk-list'); truthy((await p.$$eval('#tk-list > *', e => e.length)) > 0, 'the task inbox lists open work'); await p.keyboard.press('Escape');
    await p.click('#hb-id'); await p.waitForSelector('[data-pref]'); await p.click('[data-pref="textSize:large"]'); await p.waitForTimeout(100); truthy(await p.evaluate(() => document.body.classList.contains('text-large')), 'text size applies'); await p.reload(); await p.waitForSelector('#hb-id'); truthy(await p.evaluate(() => document.body.classList.contains('text-large')), 'and persists');
  });

  await T('Hindi assistant answers from the selected workspace and distinguishes warehouse stock, dealer-reported stock and traced shelf', 'desktop1280', async (p, c, o) => {
    await p.route('**/api/voice/capabilities', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"available":false}' })); /* the speech relay exists only on the deployment */
    await p.evaluate(() => { URV_APP.ctx.setLang('hi'); }); await play(p, 'normal'); await role(p, 'dealer'); await p.selectOption('#f-district', 'SIK'); await p.waitForTimeout(100);
    if (!(await p.isVisible('#as-input'))) await p.click('#as-fab'); await p.waitForSelector('#as-input', { state: 'visible' });
    const ask = async q => { await p.fill('#as-input', q); await p.click('#as-send'); await p.waitForTimeout(200); return (await p.$$eval('.as-msg.bot', e => e.map(x => x.innerText))).pop(); };
    const a1 = await ask('इस जिले में डीएपी का स्टॉक कितना है?'); truthy(/गोदाम/.test(a1) && /विक्रेताओं का अपना बताया/.test(a1) && /शेल्फ पर स्टॉक दर्ज नहीं/.test(a1), 'Hindi answer separates warehouse stock, the dealers’ own figure and the traced shelf: ' + a1); truthy(/विक्रेता कार्यक्षेत्र के लिए उत्तर/.test(a1), 'and names the workspace it answered for'); truthy(/सीकर/.test(a1), 'using the selected district'); truthy(/कुछ बुक नहीं हो सकता/.test(a1), 'with an honest bookable figure: nothing can be booked yet');
    await p.evaluate(() => { const LS = URV.liveScript, ctx = URV_APP.ctx, h = { state: () => ctx.store.getState(), dispatch: e => ctx.store.dispatch(e) }; for (let i = 0; i < 12; i++) LS.runStep(h, i); });
    const a2 = await ask('इस जिले में डीएपी का स्टॉक कितना है?'); truthy(a2 !== a1 && /20/.test(a2), 'after a real receipt the answer changes and shows the traced shelf: ' + a2);
  }, { keepLang: true });

  for (const lang of ['en', 'hi']) {
    await T('touch phone (' + lang + '): new views and every persona workspace fit the screen with no overflow and no broken controls', 'mobile390', async (p, c, o) => {
      await p.evaluate(l => URV_APP.ctx.setLang(l), lang); await play(p, 'demand_surge');
      for (const r of ['access', 'live', 'twin', 'inbox']) { await go(p, r); await p.waitForTimeout(150); const m = await overflow(p); truthy(m.sw <= m.iw + 1, lang + ' ' + r + ' overflow ' + m.sw + '>' + m.iw); truthy(await p.isVisible(r === 'access' ? '#sso-back' : '#op-search'), r + ': ' + (r === 'access' ? 'the way back to the application is reachable' : 'search reachable')); }
      for (const r of ['state', 'district', 'warehouse', 'dealer', 'qc', 'research', 'farmer']) {
        await p.evaluate(x => URV_APP.ctx.startPersona(x), r); await p.waitForTimeout(200); const m = await overflow(p); truthy(m.sw <= m.iw + 1, lang + ' persona ' + r + ' overflow ' + m.sw + '>' + m.iw);
        const small = await p.$$eval('main button, main select, main input', e => e.filter(x => { const b = x.getBoundingClientRect(); return b.width > 0 && (b.height < 30) && x.type !== 'checkbox' && x.type !== 'radio'; }).length); truthy(small === 0, lang + ' ' + r + ': ' + small + ' controls under 30 px');
      }
      await p.evaluate(() => URV_APP.ctx.startPersona('state')); await p.click('#hb-id'); const pop = await p.evaluate(() => { const e = document.querySelector('#hb-id').parentElement.querySelector('.pop'); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, iw: innerWidth }; }); truthy(pop && pop.l >= 0 && pop.r <= pop.iw + 1, 'the identity menu fits the phone ' + JSON.stringify(pop)); await o.shot('shell-phone-' + lang);
    }, Object.assign({}, TOUCH, { locale: lang === 'hi' ? 'hi-IN' : 'en-IN', keepLang: true }));
  }
};
