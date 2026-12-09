/* Browser acceptance checks for the RajSSO officer-seat refinement: the dedicated access gateway, fictional officer seats with assigned
 * jurisdictions, direct entry into differentiated working applications, jurisdiction refusal, and seat switching on one shared simulation.
 * Loaded by tests/browser.cjs, which supplies the harness. Everything here is SYNTHETIC; no credential is typed anywhere. */
'use strict';
const FRESH = { fresh: true }, TOUCH = { touch: true };
const SEATS = { state: 'Kavita Mehra', district: 'Rajendra Saini', warehouse: 'Sunita Yadav', dealer: 'Harish Jangid', qc: 'Neha Bhatt', research: 'Anil Verma', farmer: 'Ramkishan Gurjar' };
const APPS = { state: 'State Operations Desk', district: 'District Operations Desk', warehouse: 'Warehouse Console', dealer: 'Dealer Counter', qc: 'Quality Control Desk', research: 'Agronomy Workbench', farmer: 'Kisan Seva' };
const HOMES = { state: 'work', district: 'work', warehouse: 'work', dealer: 'work', qc: 'work', research: 'work', farmer: 'farmer' };
const S = p => p.evaluate(() => { const s = URV_APP.store.getState(); return { n: URV_APP.store.getEvents().length, lm: s.lm, plans: Object.values(s.plans).filter(x => !x.seed).map(x => ({ id: x.id, st: x.status, d: x.districtId })), last: s.audit[s.audit.length - 1] }; });
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
const hash = p => p.evaluate(() => location.hash.split('?')[0]);
const conserved = p => p.evaluate(() => URV.engine.conservation(URV_APP.store.getState()).ok !== false);
const enter = async (p, r) => { await p.evaluate(() => { location.hash = '#/access'; }); await p.waitForSelector('main.view-access'); await p.click('#sso-' + r); await p.waitForSelector('main.view-' + HOMES[r]); await p.waitForTimeout(120); };
const toGateway = async p => { await p.click('#nav-switch'); await p.waitForSelector('main.view-access'); };

module.exports = async function ({ T, eq, truthy, go, play }) {
  await T('RajSSO gateway: a dedicated institutional page with eight fictional officer seats, jurisdictions and the plain statement that it is a Syntheon simulation', 'desktop1440', async (p, c, o) => {
    const reqs = []; p.on('request', r => reqs.push(r.method() + ' ' + r.url()));
    await go(p, 'access'); truthy(await p.evaluate(() => document.body.classList.contains('gateway')), 'gateway layout is used');
    eq(await p.$('nav.side, #roleSel, .ctxbar'), null, 'no operations sidebar, workspace dropdown or context bar on the gateway');
    const warn = await p.textContent('#sso-warn'); truthy(/not Rajasthan.s official single sign-on/i.test(warn) && /no SSO ID, password, OTP or Aadhaar/i.test(warn) && /fictional/i.test(warn), 'the simulation notice names what is absent: ' + warn.slice(0, 120));
    truthy(/Syntheon/.test(await p.textContent('.gw-hero')) && /proposed integration/i.test(await p.textContent('.gw-hero')), 'identifies itself as a Syntheon demonstration of a proposed integration');
    eq(await p.$$eval('#sso-cards > li.oc', e => e.length), 8, 'eight seat cards');
    for (const [r, name] of Object.entries(SEATS)) {
      const t = await p.textContent('#sso-cards > li[data-persona=' + r + ']');
      truthy(t.includes(name) && t.includes('Opens: ' + APPS[r]) && /SYN-SEAT-0\d/.test(t) && /Jurisdiction/.test(t) && /Fictional seat/.test(t) && /cannot do/.test(t), r + ' card shows name, jurisdiction, fictional seat reference, opening app and limits: ' + t.slice(0, 160));
    }
    truthy(/Sikar district only/.test(await p.textContent('li[data-persona=district]')) && /Own shop only/.test(await p.textContent('li[data-persona=dealer]')) && /Own holding only/.test(await p.textContent('li[data-persona=farmer]')), 'bound seats show their jurisdiction');
    eq(await p.$$eval('.gw input, .gw textarea, .gw select', e => e.length), 0, 'no field of any kind: nothing to type, nothing to impersonate'); eq(await p.$$eval('.gw svg, .gw img:not(.logo)', e => e.length), 0, 'no emblem or stock imagery');
    const logo = await p.$eval('.gw-top .logo', e => { const b = e.getBoundingClientRect(); return b.width > 20 && b.height > 20; }); truthy(logo, 'the brand mark is drawn');
    await o.shot('gateway-desktop-en'); await p.evaluate(() => window.scrollTo(0, 900)); await o.shot('gateway-cards-desktop-en');
    eq(reqs.filter(r => /^POST /.test(r) || /sso|auth|login|token/i.test(r)).length, 0, 'nothing left the browser while viewing the gateway');
    const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'no horizontal overflow');
  });

  await T('RajSSO gateway keeps anonymous access: the evaluator can look around with no seat, and nothing is stored until a seat is chosen', 'desktop1280', async (p, c, o) => {
    await go(p, 'access'); eq(await p.evaluate(() => localStorage.getItem('urvara.sso.v1')), null, 'visiting the gateway creates no session'); truthy(/No persona selected/.test(await p.textContent('#sso-status')), 'status says no seat is selected');
    truthy(/without signing in/i.test(await p.textContent('#sso-anon')), 'the primary call to action is to look around without signing in');
    await p.click('#sso-anon'); await p.waitForSelector('main.view-command'); eq(await p.evaluate(() => URV_APP.ctx.role), 'all', 'anonymous access is the read-only evaluator role'); eq(await p.evaluate(() => localStorage.getItem('urvara.sso.v1')), null, 'still no session');
    truthy(await p.isVisible('#roleSel'), 'the evaluator keeps its workspace selector'); await go(p, 'access'); await p.click('#sso-all'); await p.waitForSelector('main.view-command'); eq(await p.$$eval('main [data-do]:not([disabled])', e => e.length), 0, 'the evaluator seat has no enabled action control');
  });

  await T('direct entry: every seat opens its own named working application, with its officer header and the right controls, not the evaluator presentation', 'desktop1440', async (p, c, o) => {
    await play(p, 'demand_surge');
    for (const r of Object.keys(SEATS)) {
      await enter(p, r); const off = SEATS[r];
      truthy(await p.evaluate(() => document.body.classList.contains('work-mode')), r + ': work mode'); eq(await hash(p), '#/' + HOMES[r], r + ': lands directly on its home');
      eq(await p.$('#roleSel'), null, r + ': no evaluator workspace dropdown'); eq(await p.$('nav.modesw'), null, r + ': no evaluator mode switch'); eq(await p.$('[data-tour], #tour-list'), null, r + ': no guided-tour entries in the daily application');
      truthy((await p.textContent('#app-sub')).includes(APPS[r]), r + ': header names the application: ' + (await p.textContent('#app-sub')));
      truthy((await p.textContent('#nav-id')).includes(off) && /simulated/i.test(await p.textContent('#nav-id')), r + ': sidebar shows the officer and "simulated"');
      if (r !== 'farmer') { const head = await p.textContent('#wk-head'); truthy(head.includes(off) && head.includes('SYN-SEAT'), r + ': officer header present'); truthy((await p.$$eval('#wk-brief > *', e => e.length)) >= 1, r + ': briefing tiles'); }
      const routes = await p.$$eval('nav a[href^="#/"]', e => e.map(a => a.getAttribute('href').slice(2).split('?')[0])); const allowed = await p.evaluate(x => URV.officers.OFFICERS[x].nav, r);
      truthy(routes.length >= 1 && routes.every(x => allowed.includes(x)), r + ': navigation limited to ' + allowed.join(',') + ' (saw ' + routes.join(',') + ')');
      if (['district', 'dealer', 'farmer', 'warehouse', 'qc'].includes(r)) await o.shot('seat-' + r);
    }
    await enter(p, 'dealer'); eq(await p.$$eval('[data-do=dispatch], [data-do=dispatch_dealer], [data-do=receive][data-transit]', e => e.length), 0, 'the dealer counter offers no warehouse dispatch or transfer receipt');
    await enter(p, 'warehouse'); eq(await p.$$eval('[data-do=allocate_dealer], #lm-allocate', e => e.length), 0, 'the warehouse console cannot authorise allocations');
    await enter(p, 'district'); eq(await p.$$eval('#lm-allocate', e => e.length), 1, 'the district desk can authorise allocations');
  });

  await T('jurisdiction: a district seat is locked to Sikar and its search, tasks and actions refuse anything outside it, leaving state unchanged', 'desktop1440', async (p, c, o) => {
    await play(p, 'bad_lot'); await enter(p, 'district');
    eq(await p.$('#f-district'), null, 'no district selector for a Sikar-bound seat'); truthy(/Sikar/.test(await p.textContent('#f-district-lock')), 'a locked Sikar chip is shown'); eq(await p.evaluate(() => URV_APP.ctx.sel.district), 'SIK');
    await p.evaluate(() => URV_APP.ctx.select('district', 'JAI')); eq(await p.evaluate(() => URV_APP.ctx.sel.district), 'SIK', 'the selection cannot be moved to another district');
    const tasks = await p.evaluate(() => Object.values(URV_APP.store.getState().tasks).filter(t => t.status === 'OPEN').map(t => ({ d: t.districtId, in: URV_APP.ctx.inScope(t) }))); truthy(tasks.every(t => t.in === (!t.d || t.d === 'SIK')), 'task scope follows the jurisdiction');
    const before = await S(p);
    const r1 = await p.evaluate(() => URV_APP.ctx.act('allocate_dealer', { dealerId: 'DL-JAI-1', grade: 'DAP', qty: 5 })); eq(r1, null, 'an out-of-district action returns nothing');
    eq((await S(p)).n, before.n, 'and writes nothing to the simulation log'); const toast = await p.textContent('#toast'); truthy(/Outside your assigned jurisdiction/.test(toast) && /Nothing was changed/.test(toast), 'the refusal toast says so plainly: ' + toast);
    eq(await p.evaluate(() => URV_APP.ctx.act('allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 12 }).outcome), 'ACCEPTED', 'the same action inside Sikar is accepted'); eq((await S(p)).n, before.n + 1);
    await p.fill('#op-search', 'Jaipur'); await p.waitForTimeout(150); const hits = await p.$$eval('#op-results li', e => e.map(x => x.textContent)); truthy(hits.every(x => !/Jaipur/i.test(x)), 'search does not reveal records outside the jurisdiction: ' + hits.join(' | ').slice(0, 120));
    await p.fill('#op-search', ''); await p.keyboard.press('Escape');
    await enter(p, 'dealer'); const b2 = await S(p); eq(await p.evaluate(() => URV_APP.ctx.act('reconcile_shelf', { dealerId: 'DL-SIK-2', counted: 1 })), null, 'a dealer cannot count another dealer’s shelf'); eq((await S(p)).n, b2.n);
    await enter(p, 'farmer'); const b3 = await S(p); eq(await p.evaluate(() => URV_APP.ctx.act('book', { dealerId: 'DL-SIK-1', grade: 'DAP', farmerRef: 'CASE-SIK-002', bags: 1 })), null, 'a farmer cannot book for another holding'); eq((await S(p)).n, b3.n);
    await enter(p, 'state'); eq(await p.$('#f-district-lock'), null, 'the State seat is not locked to a district'); truthy(await p.isVisible('#f-district'), 'and keeps the district selector');
    await p.fill('#op-search', 'Jaipur'); await p.waitForTimeout(150); truthy((await p.$$eval('#op-results li', e => e.filter(x => /Jaipur/i.test(x.textContent)).length)) >= 1, 'the same search finds Jaipur for the State seat, so the Sikar seat result above is a real filter, not an empty index'); await p.fill('#op-search', '');
  });

  await T('seat switching on one shared simulation: district authorises, warehouse dispatches, dealer receives, farmer books, each from its own application', 'desktop1440', async (p, c, o) => {
    await enter(p, 'district'); const n0 = (await S(p)).n;
    await p.selectOption('#lm-dealer', 'DL-SIK-1'); await p.fill('#lm-qty', '12'); await p.click('#lm-allocate'); await p.waitForTimeout(150); const a = Object.values((await S(p)).lm.allocs)[0]; truthy(a && a.qty === 12 && a.status === 'AUTHORISED', 'the district desk authorised 12 t');
    await toGateway(p); truthy(/Working as/.test(await p.textContent('#sso-status')) && /Rajendra Saini/.test(await p.textContent('#sso-status')), 'the gateway shows the current seat'); await p.click('#sso-warehouse'); await p.waitForSelector('main.view-work');
    eq((await S(p)).lm.allocs[a.id].status, 'AUTHORISED', 'switching seats keeps the shared state'); await p.click('[data-do=dispatch_dealer][data-alloc-id=' + a.id + ']'); await p.waitForTimeout(150); const dt = (await S(p)).lm.dtransit[0]; truthy(dt && dt.qty === 12, 'the warehouse console dispatched it');
    await p.evaluate(() => URV_APP.store.dispatch({ type: 'CLOCK', minutes: 7 * 60, role: 'all' }));
    await toGateway(p); await p.click('#sso-dealer'); await p.waitForSelector('main.view-work'); await p.waitForTimeout(100); truthy((await p.textContent('#wk-brief')).includes('1'), 'the dealer briefing shows one delivery to receive'); await o.shot('seat-dealer-delivery');
    await p.click('[data-dt=' + dt.id + '] [data-do=receive_dealer]'); await p.waitForTimeout(150); eq(await p.evaluate(() => URV.engine.shelfOf(URV_APP.store.getState(), 'DL-SIK-1', 'DAP')), 12, 'the dealer’s traced shelf holds what was received');
    await toGateway(p); await p.click('#sso-farmer'); await p.waitForSelector('main.view-farmer'); await p.waitForTimeout(100);
    await p.selectOption('#fm-dealer', 'DL-SIK-1'); await p.fill('#fm-bags', '3'); await p.click('#fm-do-book'); await p.waitForTimeout(150);
    const bk = Object.values((await S(p)).lm.bookings); eq(bk.length, 1, 'the farmer booked from the real shelf'); eq(bk[0].farmerRef, 'CASE-SIK-001', 'for their own holding only'); truthy(await conserved(p), 'quantity is conserved across all four seats');
    truthy((await S(p)).n > n0 + 3, 'every step is a recorded event'); await toGateway(p); await p.click('#sso-exit'); await p.waitForSelector('main.view-command'); eq(Object.keys((await S(p)).lm.bookings).length, 1, 'exiting the session keeps the shared simulation');
  });

  await T('depot counts belong to the warehouse seat: the dealer seat neither sees nor can perform a stock-count reconciliation, and the warehouse seat is limited to its own depot', 'desktop1440', async (p, c, o) => {
    const mismatch = n => p.evaluate(x => URV_APP.store.dispatch({ type: 'ENVELOPE', envelope: URV.adapters.makeEnvelope({ id: 'ENV-CNT-' + x, sourceId: 'IFMS_DBT', kind: 'STOCK_COUNT', payload: { nodeId: x, grade: 'DAP', qty: 100, unit: 't' }, asOfMin: 0 }) }), n);
    await mismatch('WH-SIK'); await mismatch('WH-JAI'); const open = await p.evaluate(() => Object.values(URV_APP.store.getState().tasks).filter(t => t.type === 'COUNT_RECONCILE' && t.status === 'OPEN').map(t => t.refId)); truthy(open.some(x => x.startsWith('WH-SIK')) && open.some(x => x.startsWith('WH-JAI')), 'two count mismatches exist: ' + open.join(','));
    await enter(p, 'dealer'); await go(p, 'inbox'); eq(await p.$$eval('[data-do=reconcile_count]', e => e.length), 0, 'the dealer seat has no depot-count control'); eq(await p.$('#wk-offline, #toggleOffline'), null, 'and no evaluator offline-queue toggle');
    const n0 = (await S(p)).n; eq(await p.evaluate(() => URV_APP.ctx.act('reconcile_count', { nodeId: 'WH-SIK', grade: 'DAP' })), null, 'the dealer seat is refused'); truthy(/does not perform that action/.test(await p.textContent('#toast')), 'with a plain message: ' + await p.textContent('#toast')); eq((await S(p)).n, n0, 'and nothing is written');
    await enter(p, 'warehouse'); await go(p, 'inbox'); const cards = await p.$$eval('[data-do=reconcile_count]', e => e.length); eq(cards, 1, 'the warehouse seat sees only its own depot’s count (WH-SIK), not WH-JAI');
    const n1 = (await S(p)).n; eq(await p.evaluate(() => URV_APP.ctx.act('reconcile_count', { nodeId: 'WH-JAI', grade: 'DAP' })), null, 'another depot is refused'); eq((await S(p)).n, n1);
    await p.click('[data-do=reconcile_count]'); await p.waitForTimeout(150); eq((await S(p)).last.action, 'reconcile_count'); eq((await S(p)).last.outcome, 'ACCEPTED', 'the warehouse seat reconciles its own depot'); eq(await p.evaluate(() => URV.engine.onHand(URV_APP.store.getState(), 'WH-SIK', 'DAP')), 100, 'the ledger now equals the counted stock');
  });

  await T('quality hold reaches the dealer shelf: QC holds a lot after receipt, the dealer sees it on hold, the farmer cannot book it, and clearing restores sale', 'desktop1440', async (p, c, o) => {
    await enter(p, 'district'); await p.selectOption('#lm-dealer', 'DL-SIK-1'); await p.fill('#lm-qty', '12'); await p.click('#lm-allocate'); await p.waitForTimeout(150); const a = Object.values((await S(p)).lm.allocs)[0];
    await toGateway(p); await p.click('#sso-warehouse'); await p.waitForSelector('main.view-work'); await p.click('[data-do=dispatch_dealer][data-alloc-id=' + a.id + ']'); await p.waitForTimeout(150); const dt = (await S(p)).lm.dtransit[0];
    await p.evaluate(() => URV_APP.store.dispatch({ type: 'CLOCK', minutes: 7 * 60, role: 'all' })); await toGateway(p); await p.click('#sso-dealer'); await p.waitForSelector('main.view-work'); await p.click('[data-dt=' + dt.id + '] [data-do=receive_dealer]'); await p.waitForTimeout(150);
    eq(await p.evaluate(() => URV.engine.shelfOf(URV_APP.store.getState(), 'DL-SIK-1', 'DAP')), 12, 'twelve tonnes are on the shelf'); eq(await p.evaluate(() => URV_APP.store.getEvents().slice(-1)[0].rules), 2, 'the event carries its rule set');
    await toGateway(p); await p.click('#sso-qc'); await p.waitForSelector('main.view-work'); await p.fill('#ws-qreason', 'Moisture fail on retest (synthetic)'); const lot = dt.lots[0].id;
    await p.evaluate(l => URV_APP.ctx.act('hold_lot', { lotId: l, reason: 'Moisture fail on retest (synthetic)' }), lot); await p.waitForTimeout(120); eq(await p.evaluate(l => URV_APP.store.getState().lotStatus[l].status, lot), 'HELD', 'QC held a lot that is already on the shelf');
    await toGateway(p); await p.click('#sso-dealer'); await p.waitForSelector('main.view-work'); await p.waitForTimeout(100); truthy(/On quality hold/.test(await p.textContent('#wk-brief')) && /do not sell/i.test(await p.textContent('main')), 'the dealer counter shows the goods on quality hold'); await o.shot('seat-dealer-shelf-hold');
    await toGateway(p); await p.click('#sso-farmer'); await p.waitForSelector('main.view-farmer'); await p.waitForTimeout(100); truthy(/On quality hold: not for sale/.test(await p.textContent('[data-avail=DL-SIK-1]')), 'the farmer sees the shop as on hold, not as having stock'); eq(await p.textContent('[data-avail=DL-SIK-1] td.num'), '0', 'zero bags can be booked');
    const nB = (await S(p)).n; await p.selectOption('#fm-dealer', 'DL-SIK-1'); await p.fill('#fm-bags', '2'); await p.click('#fm-do-book'); await p.waitForTimeout(120); eq((await S(p)).last.reason, 'LOT_HOLD', 'the engine refuses the booking'); eq(Object.keys((await S(p)).lm.bookings).length, 0);
    await toGateway(p); await p.click('#sso-qc'); await p.waitForSelector('main.view-work'); await p.evaluate(l => URV_APP.ctx.act('clear_lot', { lotId: l, note: 'Re-sampled, within limit (synthetic)', sampleRef: 'SMP-SYN-31' }), lot); await p.waitForTimeout(120);
    await toGateway(p); await p.click('#sso-farmer'); await p.waitForSelector('main.view-farmer'); await p.selectOption('#fm-dealer', 'DL-SIK-1'); await p.fill('#fm-bags', '2'); await p.click('#fm-do-book'); await p.waitForTimeout(120); eq(Object.keys((await S(p)).lm.bookings).length, 1, 'after QC clears the lot the booking succeeds'); truthy(await conserved(p), 'quantity conserved throughout');
  });

  await T('network cover is shown beside warehouse cover for the State and district seats, and the evaluator workspace table too', 'desktop1440', async (p, c, o) => {
    await play(p, 'demand_surge'); await enter(p, 'state'); truthy(/Network cover/.test(await p.textContent('#wk-state')) && /Warehouse cover/.test(await p.textContent('#wk-state')), 'the State table has both columns');
    const nums = await p.$$eval('#wk-state tbody tr', e => e.map(r => { const c = r.querySelectorAll('td.num'); return [c[0].textContent, c[1].textContent]; })); truthy(nums.length > 0 && nums.every(x => !isNaN(+x[0]) && !isNaN(+x[1]) && +x[1] >= +x[0] - 1e-9), 'network cover is never below warehouse cover: ' + JSON.stringify(nums.slice(0, 3)));
    await enter(p, 'district'); const tiles = await p.textContent('main'); truthy(/Warehouse cover \(days\)/.test(tiles) && /Network cover \(days\)/.test(tiles) && /warehouse \+ dealer shelves/.test(tiles) && /On dealer shelves/.test(tiles), 'the district desk separates the two measures'); truthy(/Sikar network cover/.test(await p.textContent('#wk-brief')), 'and the briefing names both');
  });

  for (const lang of ['en', 'hi']) {
    await T('gateway and seats on a touch phone (' + lang + '): no overflow, tap targets large enough, notice and seat details readable', 'mobile390', async (p, c, o) => {
      await p.evaluate(l => URV_APP.ctx.setLang(l), lang); await go(p, 'access'); await p.waitForTimeout(150);
      let m = await overflow(p); truthy(m.sw <= m.iw + 1, lang + ' gateway overflow ' + m.sw + '>' + m.iw); await o.shot('gateway-phone-' + lang);
      const small = await p.$$eval('.gw button, .gw a', e => e.filter(x => { const b = x.getBoundingClientRect(); return b.width > 0 && b.height < 36; }).map(x => x.id || x.textContent.slice(0, 20))); truthy(small.length === 0, lang + ' small tap targets: ' + small.join(','));
      truthy((await p.textContent('#sso-warn')).length > 60, lang + ' notice present'); if (lang === 'hi') truthy(/[ऀ-ॿ]/.test(await p.textContent('li[data-persona=district] h3')), 'Hindi officer name is shown');
      for (const r of ['district', 'dealer', 'farmer']) { await p.evaluate(x => URV_APP.ctx.startPersona(x), r); await p.waitForTimeout(200); m = await overflow(p); truthy(m.sw <= m.iw + 1, lang + ' ' + r + ' overflow ' + m.sw + '>' + m.iw); if (r === 'district') await o.shot('seat-district-phone-' + lang); await go(p, 'access'); }
    }, Object.assign({}, TOUCH, { locale: lang === 'hi' ? 'hi-IN' : 'en-IN', keepLang: true, fresh: true }));
  }

  await T('gateway in Hindi on desktop: bilingual title, Devanagari officer names and designations, no clipped text', 'desktop1440', async (p, c, o) => {
    await p.evaluate(() => URV_APP.ctx.setLang('hi')); await go(p, 'access'); await p.waitForTimeout(150);
    for (const r of Object.keys(SEATS)) { const t = await p.textContent('li[data-persona=' + r + '] h3'); truthy(/[ऀ-ॿ]/.test(t), r + ' name in Devanagari: ' + t); }
    truthy(/यह राजस्थान का आधिकारिक एकल साइन-ऑन पोर्टल नहीं है/.test(await p.textContent('#sso-warn')), 'Hindi notice states it is not the official portal');
    const clipped = await p.$$eval('.oc h3, .oc-des, .oc-open', e => e.filter(x => x.scrollWidth > x.clientWidth + 2).length); eq(clipped, 0, 'no horizontally clipped text'); await o.shot('gateway-desktop-hi');
  }, Object.assign({}, FRESH, { keepLang: true }));
};
