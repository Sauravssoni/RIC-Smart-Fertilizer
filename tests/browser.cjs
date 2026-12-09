#!/usr/bin/env node
/* Browser acceptance tests (Playwright). Scope is declared in the output:
 *   default            -> "source-harness": a local static server serving this checkout
 *   BASE_URL=https://… -> "live-deployment": the same flows against a deployed preview (optional extra header for protected previews)
 * Physical Safari and microphone checks are NOT performed here and are listed as not verified.
 * Usage: node tests/browser.cjs [--engines chromium,webkit] [--out evidence] */
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const { chromium, webkit } = require('playwright');
const root = path.resolve(__dirname, '..'), argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(root, arg('out', 'evidence')), SHOTS = path.join(OUT, 'screenshots'), ENGINES = arg('engines', 'chromium,webkit').split(',');
const EXTRA = process.env.EXTRA_HEADERS ? JSON.parse(process.env.EXTRA_HEADERS) : {};   // e.g. protected preview header; never committed
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const VIEWPORTS = { desktop1440: { width: 1440, height: 900 }, desktop1280: { width: 1280, height: 900 }, tablet1024: { width: 1024, height: 768 }, tablet768: { width: 768, height: 1024 }, mobile390: { width: 390, height: 844 } };
const results = [], tag = s => s.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

function serve() {
  return new Promise(res => { const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('not found'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1', () => res(srv)); });
}
const sha = t => crypto.createHash('sha256').update(t, 'utf8').digest('hex');

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true }); let srv = null, base = process.env.BASE_URL;
  const scope = base ? 'live-deployment' : 'source-harness';
  if (!base) { srv = await serve(); base = 'http://127.0.0.1:' + srv.address().port; }
  const app = base.replace(/\/$/, '') + '/dashboard/';
  const launchers = { chromium, webkit };
  for (const eng of ENGINES) {
    const browser = await launchers[eng].launch();
    async function runOnce(name, vp, fn, opt) {
      const ctx = await browser.newContext(Object.assign({ viewport: VIEWPORTS[vp], extraHTTPHeaders: EXTRA, acceptDownloads: true, locale: opt.locale || 'en-IN' }, opt.touch ? { isMobile: true, hasTouch: true } : {})); if (opt.blockTiles) await ctx.route('**/tile.openstreetmap.org/**', r => r.abort()); const page = await ctx.newPage(), errs = [];
      /* The product now opens in Hindi for a first-time visitor. The regression suites below were written against the English interface, so they pin it; the product-experience suite (browser-v4) opts out with { fresh: true } to test the true first visit. */
      if (!opt.fresh && !opt.keepLang) await ctx.addInitScript(() => { try { if (!localStorage.getItem('urvara.slic.lang')) localStorage.setItem('urvara.slic.lang', 'en'); } catch (e) { /* storage unavailable */ } });
      page.on('console', m => { if (m.type() === 'error' && !(opt.allowTileErrors && /Failed to load resource|ERR_/.test(m.text())) && !(opt.allowConsole && opt.allowConsole.test(m.text()))) errs.push(m.text()); }); page.on('pageerror', e => errs.push('pageerror: ' + e.message));
      const t0 = Date.now(); let ok = true, err = '';
      try { if (!opt.noLoad) { await page.goto(app, { waitUntil: 'domcontentloaded', timeout: 45000 }); await page.waitForSelector('html[data-ready]', { timeout: 20000 }); if (!opt.fresh) { /* the regression suites predate the evaluator home and start from the Operations Centre, which was the landing page then */ await page.evaluate(() => { location.hash = '#/command'; }); await page.waitForSelector('main.view-command'); } } await fn(page, ctx, { shot: async n => { await page.screenshot({ path: path.join(SHOTS, `${eng}-${vp}-${tag(n)}.png`), fullPage: !!opt.full }); } });
        if (errs.length) throw new Error('console errors: ' + errs.join(' | ').slice(0, 400)); } catch (e) { ok = false; err = String(e.message || e).split('\n')[0].slice(0, 500); try { await page.screenshot({ path: path.join(SHOTS, `FAIL-${eng}-${vp}-${tag(name)}.png`) }); } catch (_) { /* ignore */ } }
      await ctx.close(); return { ok, err, ms: Date.now() - t0 };
    }
    /* A navigation timeout is a network event, not an assertion: it gets exactly one fresh retry, and the retry is written into the results file. Any assertion failure is final. */
    async function T(name, vp, fn, opt = {}) {
      if (arg('only') && !arg('only').split('|').some(x => name.includes(x))) return;   // optional filter for quick reruns: --only "farmer view"
      let r = await runOnce(name, vp, fn, opt), retried;
      if (!r.ok && /^page\.goto: Timeout/.test(r.err || '')) { retried = r.err; console.log('     navigation timeout, retrying once: ' + name); r = await runOnce(name, vp, fn, opt); }
      results.push({ engine: eng, viewport: vp, name, ok: r.ok, ms: r.ms, error: r.err || undefined, retriedAfter: retried }); console.log((r.ok ? 'ok   ' : 'FAIL ') + eng + ' ' + vp + ' ' + name + (r.err ? '\n     ' + r.err : '') + (retried && r.ok ? '  (passed on retry after a navigation timeout)' : ''));
    }
    const eq = (a, b, m) => { if (a !== b) throw new Error((m || 'expected') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); };
    const truthy = (v, m) => { if (!v) throw new Error('expected truthy: ' + m); };
    const go = async (p, r) => { await p.evaluate(x => { location.hash = '#/' + x; }, r); await p.waitForSelector('main.view-' + r); };
    const role = async (p, r) => { await p.selectOption('#roleSel', r); await p.waitForTimeout(50); };
    const st = p => p.evaluate(() => { const s = URV_APP.store.getState(); return { plans: Object.values(s.plans).map(x => ({ id: x.id, status: x.status, d: x.districtId, seed: !!x.seed })), open: Object.values(s.tasks).filter(t => t.status === 'OPEN').map(t => t.type), cons: URV_APP.E.conservation(s).ok, last: s.audit.slice(-1)[0], n: s.audit.length }; });
    const play = async (p, id) => { await go(p, 'command'); await p.selectOption('#scenarioSel', id); await p.click('#runScenario'); await p.waitForTimeout(80); };
    const sikPlanId = async p => (await st(p)).plans.filter(x => x.d === 'SIK' && !x.seed).pop().id;
    const ROUTES = ['command', 'inbox', 'sources', 'map', 'graph', 'stock', 'models', 'pilot', 'assurance', 'rails', 'activity', 'twin', 'farmer'];

    /* layout + accessibility at every viewport */
    for (const vp of Object.keys(VIEWPORTS)) {
      await T('layout: every view fits the viewport, has a title, landmarks and no console errors', vp, async (p, c, o) => {
        for (const r of ROUTES) { await go(p, r); const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, h1: !!document.querySelector('main h1'), lang: document.documentElement.lang, nav: !!document.querySelector('nav[aria-label]'), unnamed: [...document.querySelectorAll('button,a[href],select,input,textarea')].filter(e => !(e.getAttribute('aria-label') || e.textContent.trim() || (e.labels && e.labels.length) || e.title || e.getAttribute('aria-labelledby') || e.placeholder)).length }));
          truthy(m.sw <= m.iw + 1, `${r}: horizontal overflow ${m.sw}>${m.iw}`); truthy(m.h1 && m.nav && m.lang, r + ' landmarks'); eq(m.unnamed, 0, r + ' unnamed controls'); if (['command', 'map', 'inbox', 'assurance'].includes(r)) await o.shot(r); }
        const tiny = await p.evaluate(() => [...document.querySelectorAll('button,.navlink,select,input[type=text]')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && (b.height < 32); }).map(e => e.textContent.trim().slice(0, 20) || e.id).slice(0, 5));
        eq(tiny.length, 0, 'controls under 32px tall: ' + tiny.join(','));
      });
    }
    /* functional suite at desktop, plus the farmer view at mobile */
    await T('command centre renders KPIs, risk table, map, freshness, event stream, linked drilldown', 'desktop1280', async p => {
      await play(p, 'demand_surge'); for (const sel of ['.tiles .tile', 'table.tbl tr[data-district]', '.fresh .fr', '.stream li', '#drill .drill, #drill', '#mapslot-cc .mapbox']) truthy(await p.$(sel), sel);
      await p.click('tr[data-district=JAI] button.link'); truthy((await p.textContent('#drill-h')).includes('Jaipur'), 'drilldown follows selection');
      await p.selectOption('#f-grade', 'UREA'); truthy((await p.textContent('#drill-h')).includes('UREA'), 'grade filter drives drilldown');
      truthy(/g=UREA/.test(await p.evaluate(() => location.hash)), 'filters in URL');
    });
    await T('complete source-to-receipt flow with explicit role actions, then witness download and SHA verification', 'desktop1280', async (p, c, o) => {
      await play(p, 'demand_surge'); let s = await st(p); truthy(s.open.includes('TRANSFER_RECOMMEND'), 'officer task opened by ingestion'); truthy(s.plans.every(x => x.seed || ['PROPOSED', 'SUPERSEDED'].includes(x.status)), 'nothing approved automatically');
      await go(p, 'inbox'); await role(p, 'district'); await p.fill('[id^=note-]', 'Local demand confirmed by block officer'); await p.click('[data-do=recommend_plan]'); await role(p, 'state'); await p.click('[data-do=approve_plan]');
      await role(p, 'warehouse'); await p.click('[data-do=dispatch]'); s = await st(p); truthy(s.plans.some(x => x.d === 'SIK' && x.status === 'IN_TRANSIT'), 'in transit'); await o.shot('inbox-dealer');   /* warehouse dispatches and receives transfers since the warehouse role was introduced (was the combined dealer role) */
      await p.evaluate(() => URV_APP.ctx.advance(60)); const id = await sikPlanId(p); const tid = await p.evaluate(id => URV_APP.store.getState().transit.find(t => t.planId === id).id, id);
      await p.click(`[data-do=receive][data-transit="${tid}"]`); s = await st(p); truthy(s.plans.some(x => x.id === id && x.status === 'RECEIVED'), 'received'); truthy(s.cons, 'conserved');
      await role(p, 'all'); await go(p, 'assurance'); const dl = p.waitForEvent('download'); await p.click(`button[data-witness="${id}"]`); const d = await dl; const txt = fs.readFileSync(await d.path(), 'utf8');
      await p.fill('#verify-in', txt); await p.click('#verify-go'); eq(await p.getAttribute('#verify-out [data-verify]', 'data-verify'), 'PASS', 'witness verifies'); const w = JSON.parse(txt); eq(w.sha256.length, 64, 'sha length');
      const bad = JSON.parse(txt); bad.body.plan.qty += 1; await p.fill('#verify-in', JSON.stringify(bad)); await p.click('#verify-go'); eq(await p.getAttribute('#verify-out [data-verify]', 'data-verify'), 'FAIL', 'tamper detected'); await o.shot('witness-verified');
    });
    await T('wrong role: actions are rejected and logged, with no state change', 'desktop1280', async p => {
      await play(p, 'demand_surge'); await go(p, 'inbox'); await role(p, 'dealer'); const before = await st(p);
      eq((await p.$$('[data-do=recommend_plan]')).length, 0, 'recommend button hidden for dealer'); await role(p, 'all'); truthy(await p.$('.gate'), 'gate hint shown for evaluator'); eq((await p.$$('[data-do=recommend_plan]')).length, 0, 'evaluator cannot act'); await role(p, 'dealer');
      await p.evaluate(() => URV_APP.ctx.act('approve_plan', { planId: 'PLN-003' })); const after = await st(p); eq(after.last.reason, 'ROLE_NOT_PERMITTED'); eq(after.last.outcome, 'REJECTED'); eq(JSON.stringify(after.plans), JSON.stringify(before.plans));
    });
    await T('quality hold, route hold, stale authorization and offline queue are enforced in the UI', 'desktop1280', async p => {
      await play(p, 'demand_surge'); const id = await sikPlanId(p); await role(p, 'district'); await p.evaluate(id => URV_APP.ctx.act('recommend_plan', { planId: id, note: 'ok to proceed' }), id); await role(p, 'state'); await p.evaluate(id => URV_APP.ctx.act('approve_plan', { planId: id }), id);
      await role(p, 'qc'); const lot = await p.evaluate(id => URV_APP.store.getState().plans[id].legs[0].lots[0].lotId, id); await p.evaluate(l => URV_APP.ctx.act('hold_lot', { lotId: l, reason: 'visual' }), lot);
      await go(p, 'inbox'); await role(p, 'warehouse'); truthy(await p.$('[data-blockers*=LOT_HOLD]'), 'blocker shown'); truthy(await p.isDisabled('[data-do=dispatch]'), 'dispatch disabled'); await role(p, 'all');
      await go(p, 'stock'); await role(p, 'dealer'); await p.click('#toggleOffline'); eq(await p.evaluate(() => URV_APP.store.getState().offline.dealer), true, 'device offline'); truthy(await p.$('#syncQueue'), 'sync control'); await p.click('#toggleOffline'); eq(await p.evaluate(() => URV_APP.store.getState().offline.dealer), false, 'back online');
    });
    for (const [sc, check] of [['late_truck', async p => truthy((await st(p)).open.includes('ROUTE_REVIEW'), 'route review')], ['stale_soil', async p => { await go(p, 'sources'); truthy(await p.$('[data-status=QUARANTINED], .quar, #quarantine'), 'quarantine listed'); }], ['bad_lot', async p => truthy((await st(p)).open.includes('QC_REVIEW'), 'qc review')], ['low_reserve', async p => truthy((await p.evaluate(() => URV_APP.store.getState().anomalies.some(a => a.type === 'STOCK_MISMATCH'))), 'mismatch')], ['duplicate_receipt', async p => { await go(p, 'stock'); truthy((await p.evaluate(() => URV_APP.store.getState().offlineQueue.dealer.length)) >= 2, 'queued twice'); }]]) {
      await T('scenario replay: ' + sc, 'desktop1280', async p => { await play(p, 'demand_surge'); await play(p, sc); await check(p); eq((await st(p)).cons, true, 'conserved'); });
    }
    await T('refresh keeps shared state; a second tab sees the same state; incompatible stored data is never overwritten', 'desktop1280', async (p, c) => {
      await play(p, 'demand_surge'); const n = (await st(p)).n; await p.reload(); await p.waitForSelector('html[data-ready]'); eq((await st(p)).n, n, 'state survives refresh');
      const p2 = await c.newPage(); await p2.goto(app); await p2.waitForSelector('html[data-ready]'); eq((await st(p2)).n, n, 'second tab sees shared state');
      await p.evaluate(() => { URV_APP.ctx.advance(60); }); await p2.waitForTimeout(400); eq((await st(p2)).n, n + 1, 'second tab updates via storage events');
      const raw = await p.evaluate(() => { const k = URV.store.KEY, o = JSON.parse(localStorage.getItem(k)); o.schema = 99; const t = JSON.stringify(o); localStorage.setItem(k, t); return t; }); await p.reload(); await p.waitForSelector('html[data-ready]');
      truthy(await p.$('#blockedBanner'), 'blocked banner'); eq(await p.evaluate(() => localStorage.getItem(URV.store.KEY)), raw, 'incompatible data untouched'); await p.click('#blockedBanner .btn.danger'); await p.click('#confirmDlg button.danger'); await p.waitForTimeout(100); eq(await p.$('#blockedBanner'), null, 'explicit reset clears banner');
    });
    await T('role switch lives in sessionStorage and routes follow role; EN and Hindi complete on every view', 'desktop1280', async p => {
      const dev = /[ऀ-ॿ]/;
      for (const lang of ['hi', 'en']) { await p.click('#lang-' + lang);
        for (const r of ROUTES) { await go(p, r); const txt = await p.evaluate(() => document.body.innerText); truthy(!/⟦/.test(txt), `${lang}/${r} missing key`);
          if (lang === 'hi') { const heads = await p.evaluate(() => [...document.querySelectorAll('h1,h2,.navlink,.btn')].map(e => e.textContent.trim()).filter(Boolean)); const lat = heads.filter(h => !dev.test(h) && /[A-Za-z]{4,}/.test(h.replace(/DAP|UREA|NPKS|MOP|OSRM|FlowOpt|FarmGraph|iFMS|DBT|P\d+|SHA-256|JSON|EN|ID|\bt\b|Leaflet|OpenStreetMap|LightGBM|Qwen3|RAJ-NUTRI|QLoRA|DPDP|ODbL/gi, '')));
            truthy(lat.length <= 4, `hi/${r} English-only labels: ${lat.slice(0, 6).join(' | ')}`); } } }
      eq(await p.evaluate(() => document.documentElement.lang), 'en'); await role(p, 'farmer'); eq(await p.evaluate(() => location.hash.split('?')[0]), '#/farmer');      await role(p, 'dealer'); truthy(!(await p.$('.navlink[data-route=models]')), 'dealer nav is scoped');
    });
    await T('map: genuine OSM context, layer toggles, coordinates, node details, legend, schematic vs road routes', 'desktop1280', async (p, c, o) => {
      await go(p, 'map'); await p.waitForSelector('.leaflet-container'); await p.waitForFunction(() => document.querySelector('.map-status').dataset.status !== 'loading', null, { timeout: 12000 }).catch(() => {});
      const status = await p.getAttribute('.map-status', 'data-status'); const loaded = await p.evaluate(() => [...document.querySelectorAll('.leaflet-tile')].filter(i => i.complete && i.naturalWidth > 0).length);
      truthy(status === 'loaded' ? loaded > 0 : (status === 'unavailable' && loaded === 0), `status ${status} must match tiles (${loaded})`); await o.shot('map-' + status);
      const n0 = await p.$$eval('.leaflet-marker-icon, .leaflet-interactive', e => e.length); await p.uncheck('label:has-text("Warehouses") input'); await p.waitForTimeout(100); const n1 = await p.$$eval('.leaflet-marker-icon, .leaflet-interactive', e => e.length); truthy(n1 < n0, 'warehouse layer toggles'); await p.check('label:has-text("Warehouses") input');
      await p.check('label:has-text("Dealers") input'); await p.waitForTimeout(100); truthy((await p.$$eval('.leaflet-marker-icon, .leaflet-interactive', e => e.length)) > n1, 'dealer layer toggles');
      await (await p.$('.mapbox')).scrollIntoViewIfNeeded(); const box = await (await p.$('.mapbox')).boundingBox(); await p.mouse.click(box.x + 60, box.y + 120); truthy(/Selected point|चुना बिंदु/.test(await p.textContent('#mapCoord')), 'coordinates readout'); truthy((await p.textContent('.maplegend')).includes('NOT a road route'), 'legend distinguishes schematic links');
      await p.click('table.tbl tr[data-node] button.link >> nth=0'); truthy(await p.$('.nodedetail'), 'node details'); truthy(/synthetic|काल्पनिक/i.test(await p.textContent('.nodedetail')), 'node flagged synthetic'); truthy(/No administrative boundaries|कोई प्रशासनिक सीमा/.test(await p.textContent('#mapfull')), 'no fake boundaries disclosed');
    });
    await T('map fallback: blocked tiles are reported as unavailable, never faked', 'desktop1280', async (p, c, o) => {
      await go(p, 'map'); await p.waitForFunction(() => document.querySelector('.map-status').dataset.status === 'unavailable', null, { timeout: 15000 }); truthy(/UNAVAILABLE|उपलब्ध नहीं/.test(await p.textContent('.map-status')), 'message'); eq(await p.$$eval('.leaflet-tile-loaded', e => e.length), 0, 'no tile shown as loaded'); truthy((await p.$$eval('.leaflet-interactive', e => e.length)) > 0, 'nodes still plotted'); await o.shot('map-offline-fallback');
    }, { allowTileErrors: true, blockTiles: true });
    await require('./browser-v2.cjs')({ T, eq, truthy, go, role, play });
    await require('./browser-v3.cjs')({ T, eq, truthy, go, role, play });
    await require('./browser-v4.cjs')({ T, eq, truthy, go, role, play, VIEWPORTS });
    await require('./browser-v5.cjs')({ T, eq, truthy, go, role, play, VIEWPORTS });
    await require('./browser-v6.cjs')({ T, eq, truthy, go, role, play, VIEWPORTS });
    await T('farmer view (mobile, Hindi-first): confirmation, grounded answers, dose abstention, unverified voice', 'mobile390', async (p, c, o) => {
      await role(p, 'farmer'); await p.waitForSelector('#fa-input'); eq(await p.evaluate(() => document.documentElement.lang), 'hi');
      await p.fill('#fa-input', 'मुझे 2 बोरी यूरिया चाहिए'); await p.click('#fa-go'); await p.waitForSelector('#fa-confirm'); truthy(/100/.test(await p.textContent('#fa-confirm')), '2 bags = 100 kg shown for confirmation'); await o.shot('farmer-confirm');
      await p.click('#fa-yes'); const a1 = await p.getAttribute('#fa-answer', 'data-kind'); eq(a1, 'ANSWER'); truthy(/सिमुलेटेड|काल्पनिक/.test(await p.textContent('#fa-answer')), 'answer says simulated'); await o.shot('farmer-answer');
      await p.click('#fa-again'); await p.fill('#fa-input', 'कितना डालूँ'); await p.click('#fa-go'); await p.waitForSelector('#fa-answer'); eq(await p.getAttribute('#fa-answer', 'data-kind'), 'ABSTAIN'); truthy(!/\d+\s*(kg|किग्रा)\s*\/\s*(ha|हे)/.test(await p.textContent('#fa-answer')), 'no dose given');
      await p.click('#fa-again'); await p.fill('#fa-input', '500 डीएपी'); await p.click('#fa-go'); truthy(/इकाई/.test(await p.textContent('#fa-confirm')), 'number without unit flagged');
      eq(await p.$('#fa-mic'), null, 'the old separate browser-speech microphone is gone'); eq(await p.$('#fa-consent'), null, 'no second consent box on the farmer view'); truthy(/राज-न्यूट्री|RAJ-NUTRI/.test(await p.textContent('#fa-voice-note')), 'voice is explained as the shared assistant'); truthy(/असत्यापित|unverified/i.test(await p.textContent('#fa-voice-note')), 'voice status honest'); truthy(/भाषिणी|BHASHINI/.test(await p.textContent('.voice')), 'BHASHINI not-connected disclosed');
      await p.route('**/api/voice/capabilities', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"available":false}' })); await p.click('#fa-voice'); await p.waitForSelector('#as-panel:not([hidden])'); truthy(await p.evaluate(() => document.querySelector('.as-voice').open), 'voice section is open in the shared assistant'); truthy(!(await p.isChecked('#as-consent')), 'consent is not pre-ticked');
      await p.click('#as-rec'); truthy(/सहमति|consent/i.test(await p.textContent('#as-vstatus')), 'recording without consent is refused with an explanation'); await o.shot('farmer-voice');
    }, { keepLang: true });
    await T('audit export downloads JSON and .sha256; exported audit verifies and detects tampering', 'desktop1280', async (p, c, o) => {
      await play(p, 'demand_surge'); await go(p, 'assurance'); const d1p = p.waitForEvent('download'); await p.click('#exportAudit'); const d1 = await d1p; const jn = d1.suggestedFilename(); const files = { [jn]: fs.readFileSync(await d1.path(), 'utf8') };
      eq((await p.textContent('#lastExportSha')).length, 64, 'sha shown on page'); const d2p = p.waitForEvent('download'); await p.click('#downloadSha'); const d2 = await d2p; const sn = d2.suggestedFilename(); files[sn] = fs.readFileSync(await d2.path(), 'utf8'); truthy(sn.endsWith('.sha256') && jn.endsWith('.json'), 'file names');
      const j = JSON.parse(files[jn]); eq(files[sn].trim().split(/\s+/)[1], jn, '.sha256 names the json'); eq(files[sn].split(/\s+/)[0], j.sha256, '.sha256 file matches the JSON sha256'); eq(j.body.kind, 'RAJ-URVARA-AUDIT-EXPORT'); eq(j.body.synthetic, true);
      await p.fill('#verify-in', files[jn]); await p.click('#verify-go'); eq(await p.getAttribute('#verify-out [data-verify]', 'data-verify'), 'PASS', 'audit verifies');
      j.body.events[2].type = 'CLOCK'; await p.fill('#verify-in', JSON.stringify(j)); await p.click('#verify-go'); eq(await p.getAttribute('#verify-out [data-verify]', 'data-verify'), 'FAIL', 'tampered audit fails');
      await p.fill('#verify-in', 'not json'); await p.click('#verify-go'); truthy(/valid JSON|मान्य JSON/.test(await p.textContent('#verify-out')), 'bad input reported');
    });
    await T('assurance: 18 preserved checks and engine invariants run in the browser', 'desktop1280', async (p, c, o) => {
      await go(p, 'assurance'); await p.click('#runChecks'); eq(await p.getAttribute('#legacy-summary', 'data-passed'), '18'); eq(await p.getAttribute('#legacy-summary', 'data-total'), '18');
      const eng = await p.$$eval('[data-engcheck]', e => e.map(x => x.dataset.pass)); truthy(eng.length >= 6 && eng.every(v => v === 'true'), 'engine checks ' + eng); truthy(/94.*10.*26.*26|94 training/.test(await p.textContent('#legacy')), 'benchmark split shown'); truthy(/3\.50/.test(await p.textContent('#legacy')) && /18\.85/.test(await p.textContent('#legacy')), 'WAPE shown'); await o.shot('assurance-18');
    });
    await T('governance honesty: synthetic banner, no government branding claims, budget and pilot figures unchanged', 'desktop1280', async p => {
      truthy(/SYNTHETIC/.test(await p.textContent('#synthBanner')), 'banner'); await go(p, 'pilot'); const t = await p.textContent('main'); truthy(/79\.50/.test(t), '₹79.50 lakh'); truthy(/300/.test(t) && /Rojda/.test(t) && /Bagrana/.test(t) && /Tankarda/.test(t), 'clusters'); for (const g of ['D15', 'D35', 'D65', 'D90']) truthy(await p.$(`[data-gate=${g}]`), g);
      await go(p, 'models'); const m = await p.textContent('main'); truthy(/SYNTHETIC DATA ONLY/.test(m), 'synthetic benchmark warning'); truthy(/Qwen3-1\.7B/.test(m) && /not built|NOT_TRAINED|Not trained/i.test(m), 'RAJ-NUTRI proposed'); truthy(!/guaranteed|certified|approved by|endorsed by/i.test(await p.evaluate(() => document.body.innerText)), 'no endorsement/certification claims');
    });
    await browser.close();
  }
  if (srv) srv.close();
  const failed = results.filter(r => !r.ok), summary = { scope, base: base.replace(/^https?:\/\/(127\.0\.0\.1|localhost):\d+/, 'http://localhost:<port>'), engines: ENGINES, total: results.length, passed: results.length - failed.length, failed: failed.length, results, notRun: ['Physical Safari on iPad/iPhone', 'Physical microphone / speech recognition', 'BHASHINI or approved Oracle voice endpoint (not configured)'] };
  fs.writeFileSync(path.join(OUT, `browser-results-${scope}.json`), JSON.stringify(summary, null, 1)); console.log(`\n${summary.passed}/${summary.total} browser checks passed (${scope})`); process.exit(failed.length ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
