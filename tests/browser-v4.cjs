/* Browser acceptance checks for the product-experience transformation: the first ten seconds, the 90-second journey on the real engine,
 * the digital twin, the existing-systems ecosystem and the three-mode shell. Loaded by tests/browser.cjs, which supplies the harness helpers.
 * These tests open the app as a first-time visitor ({ fresh: true }): Hindi by default, no stored state. */
'use strict';
const FRESH = { fresh: true };
const events = p => p.evaluate(() => URV_APP.store.getEvents().length);
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
const inView = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), ih: innerHeight, w: Math.round(r.width) }; }, sel);
const BANNED_HI = [/allocation/i, /donor/i, /reserve/i, /optimi[sz]er/i, /envelope/i, /validation/i, /forecast/i, /evidence graph/i, /दाता/, /अनुकूलक/, /हस्तांतरण/, /अलमारी/];
/** the numbers the engine itself holds for Sikar DAP, formatted exactly as the page formats them */
const engineNow = p => p.evaluate(() => { const s = URV_APP.store.getState(), m = URV.engine.metrics(s, 'SIK', 'DAP', 1), nf = URV.ui.nf; return { p50: nf(m.f.mid, 0), cover: nf(m.cover, 1), stock: nf(m.stock, 0), risk: m.risk }; });
const freshBase = p => p.evaluate(() => { const s = URV.engine.createState(), m = URV.engine.metrics(s, 'SIK', 'DAP', 1), nf = URV.ui.nf; return { p50: nf(m.f.mid, 0), cover: nf(m.cover, 1), stock: nf(m.stock, 0) }; });
const livePlan = p => p.evaluate(() => { const s = URV_APP.store.getState(), x = Object.values(s.plans).filter(q => !q.seed && q.districtId === 'SIK' && q.grade === 'DAP' && !['SUPERSEDED', 'CANCELLED'].includes(q.status)).pop(); return x ? { id: x.id, status: x.status, qty: x.qty, unserved: x.unserved || 0 } : null; });
const sceneNo = p => p.evaluate(() => URV.story.state().scene + 1);
const toScene = async (p, n) => { for (let i = 0; i < 6; i++) { const cur = await sceneNo(p); if (cur === n) return; await p.click(n > cur ? '#st-next' : '#st-prev'); await p.waitForTimeout(120); } };

module.exports = async function ({ T, eq, truthy, go, VIEWPORTS }) {
  for (const vp of ['mobile390', 'tablet768', 'desktop1440']) {
    await T('first ten seconds (' + vp + '): problem, proposition and both actions are visible without scrolling; nothing technical is shown first', vp, async (p, c, o) => {
      await p.waitForSelector('main.view-home h1');
      eq(await p.evaluate(() => document.documentElement.lang), 'hi', 'a first-time visitor sees Hindi');
      const h1 = await p.textContent('main.view-home h1'); truthy(h1.includes('खाद की कमी होने से पहले समाधान।'), 'Hindi headline'); truthy(h1.includes('Anticipate fertilizer shortages before they occur.'), 'English headline');
      truthy((await p.textContent('.hm-sub')).includes('जुड़ा हुआ कृषि साक्ष्य'), 'supporting proposition');
      truthy((await p.textContent('.hm-points')).includes('समस्या') && (await p.textContent('.hm-points')).includes('URVARA'), 'problem and what URVARA adds');
      truthy((await p.textContent('#hm-start')).includes('90 सेकंड में कार्यशील प्रणाली देखें'), 'primary action text'); truthy((await p.textContent('#hm-ops')).includes('पूर्ण संचालन डैशबोर्ड खोलें'), 'secondary action text');
      for (const sel of ['#hm-start', '#hm-ops']) { const r = await inView(p, sel); truthy(r && r.t >= 0 && r.b <= r.ih, sel + ' above the fold ' + JSON.stringify(r)); truthy(r.w >= 120, sel + ' wide enough to tap'); }
      eq(await p.$('#roleSel'), null, 'no role selection on the first screen'); eq(await p.$('.layers'), null, 'no layer checkboxes'); eq(await p.$('.navlink'), null, 'no twelve-item navigation'); eq(await p.$('#gd-panel'), null, 'no overlay'); eq(await p.$('dialog[open]'), null, 'no dialog');
      truthy(await p.isVisible('#hm-disc summary'), 'concise synthetic-simulation disclosure is visible'); eq(await p.evaluate(() => document.getElementById('hm-disc').open), false, 'provenance legend stays behind the disclosure (closed by default)');
      await p.click('#hm-disc summary'); eq(await p.evaluate(() => document.getElementById('hm-disc').open), true, 'the disclosure expands'); truthy(await p.isVisible('#prov-legend summary'), 'to the provenance explanation'); truthy((await p.textContent('#hm-disc')).includes('किसी सरकारी प्रणाली से जुड़ा नहीं'), 'states it is not connected');
      const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'no horizontal overflow ' + m.sw + '>' + m.iw); eq(await events(p), 0, 'opening the site starts nothing');
      await o.shot('home-' + vp);
    }, FRESH);
  }

  await T('home is ready to be shared: preview metadata and a preview image exist, and a direct journey link opens an explicit start (nothing runs by itself)', 'mobile390', async (p, c, o) => {
    const meta = await p.evaluate(() => ({ t: document.querySelector('meta[property="og:title"]')?.content, d: document.querySelector('meta[property="og:description"]')?.content, i: document.querySelector('meta[property="og:image"]')?.content }));
    truthy(meta.t && meta.t.includes('खाद की कमी होने से पहले समाधान'), 'og:title'); truthy(meta.d && /synthetic/i.test(meta.d), 'og:description says synthetic'); truthy(meta.i, 'og:image');
    const st = await p.evaluate(async u => (await fetch(u)).status, 'assets/' + meta.i.split('/assets/')[1]); eq(st, 200, 'preview image is served');
    await go(p, 'story'); await p.waitForSelector('#st-begin'); eq(await events(p), 0, 'a direct link starts nothing'); eq(await p.evaluate(() => URV_APP.store.stashInfo()), null, 'nothing stashed until the visitor clicks'); eq(await p.evaluate(() => URV.story.state().active), false, 'journey inactive until started');
  }, FRESH);

  await T('one click starts the 90-second journey: no configuration, no overlay, clear progress and controls', 'mobile390', async (p, c, o) => {
    await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); eq(await p.$('main select'), null, 'no technical configuration'); eq(await p.$('#gd-panel'), null, 'the old overlay is gone'); eq(await p.$('dialog[open]'), null, 'no dialog');
    truthy((await p.textContent('#st-cnt')).includes('1'), 'progress shown'); eq((await p.$$('.st-dot')).length, 5, 'five scenes'); for (const id of ['#st-prev', '#st-pause', '#st-next', '#st-skip', '#st-exit']) truthy(await p.isVisible(id), id + ' visible');
    const r = await inView(p, '.st-ctl'); truthy(r && r.b <= r.ih + 1 && r.t > 400, 'controls pinned at the bottom of the screen ' + JSON.stringify(r)); eq(await events(p), 0, 'journey starts from a clean seed'); eq(await p.evaluate(() => document.activeElement && document.activeElement.id), 'st-title', 'focus moves to the scene title');
    const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'no horizontal overflow'); await o.shot('story1-mobile');
  }, FRESH);

  await T('journey runs the real engine: a real source event, true before/after numbers, scripted approvals labelled, delivery through authorisation, dispatch and receipt', 'desktop1280', async (p, c, o) => {
    await p.click('#lang-en'); const base = await freshBase(p); await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause');
    eq(await p.evaluate(() => URV_APP.store.getState().envelopes.length), 0, 'nothing has been injected before scene 3');
    await toScene(p, 3); await p.click('#st-pause'); await p.waitForSelector('#st-flow li.on[data-step=task]', { timeout: 20000 });
    const env = await p.evaluate(() => { const s = URV_APP.store.getState(), e = s.envelopes.filter(x => x.replay === 'manual'); return { n: e.length, status: e[0] && e[0].status, src: e[0] && e[0].sourceId, kind: e[0] && e[0].kind, pct: e[0] && e[0].payload.changePct }; });
    eq(env.n, 1, 'exactly one source event'); eq(env.status, 'ACCEPTED', 'accepted by the engine'); eq(env.src, 'IFMS_DBT', 'from the sales source'); eq(env.pct, 40, 'the +40% event');
    const now = await engineNow(p), txt = id => p.textContent(id);
    truthy((await txt('#nm-p50')).includes(base.p50) && (await txt('#nm-p50')).includes(now.p50), 'P50 before and after equal engine values ' + base.p50 + ' → ' + now.p50); truthy(base.p50 !== now.p50, 'the forecast really changed');
    truthy((await txt('#nm-cover')).includes(base.cover) && (await txt('#nm-cover')).includes(now.cover), 'cover days before/after equal engine values ' + base.cover + ' → ' + now.cover);
    truthy((await txt('[data-step=forecast]')).includes(now.p50), 'the flow shows the engine’s recomputed forecast'); eq(await p.$$eval('#st-flow li.on', e => e.length), 7, 'all seven stages revealed'); eq(await p.$$eval('#st-flow li[data-lane=human]', e => e.map(x => x.dataset.step).join()), 'task', 'only the final stage is a human decision');
    await toScene(p, 4); const plan = await livePlan(p); truthy(plan, 'FlowOpt proposed a plan'); eq(await p.getAttribute('#st-transfer', 'data-plan'), plan.id, 'the plan shown is the engine’s plan'); eq(plan.status, 'PROPOSED', 'recommended automatically, not approved'); truthy((await txt('#st-transfer')).includes(String(Math.round(plan.qty))), 'recommended quantity shown');
    eq(await p.$$eval('.tf-lad li.human.todo', e => e.length), 2, 'two human decisions are still outstanding'); await p.click('#st-approve'); await p.waitForTimeout(200); eq((await livePlan(p)).status, 'APPROVED', 'approved through the real actions');
    await toScene(p, 5); await p.click('#st-deliver'); await p.waitForSelector('#st-close'); eq((await livePlan(p)).status, 'RECEIVED', 'received through the real actions');
    const fin = await engineNow(p); truthy((await txt('#st-stock')).includes(base.stock) && (await txt('#st-stock')).includes(fin.stock), 'stock before/after equal engine values ' + base.stock + ' → ' + fin.stock); truthy(fin.stock !== base.stock, 'stock really changed');
    truthy(await p.isVisible('#st-farmer'), 'farmer notice shown'); truthy((await txt('#st-farmer')).includes('not sent'), 'the notice is labelled simulated and not sent');
    const aud = await p.evaluate(() => { const a = URV_APP.store.getState().audit.filter(x => x.type === 'ACTION'); return { n: a.length, scripted: a.filter(x => x.actor.scripted).length, human: a.filter(x => !x.actor.scripted).length, farmerAck: a.filter(x => x.action === 'farmer_ack').length }; });
    truthy(aud.n >= 4, 'actions recorded: ' + aud.n); eq(aud.farmerAck, 0, 'no farmer collection is simulated: the engine holds no dealer-shelf event for this transfer'); eq(aud.human, 0, 'every simulated approval is labelled scripted'); truthy(/simulated/i.test(await txt('#st-audit')), 'the audit list says simulated');
    const close = await txt('#st-close'); truthy(close.includes('₹79.50') && close.includes('90') && /Jaipur/.test(close), 'ends with ₹79.50 lakh, 90 days, Jaipur-first'); truthy(!/undefined|⟦|NaN/.test(await txt('main')), 'no placeholder text anywhere'); await o.shot('story5-done');
  }, FRESH);

  await T('journey controls: autoplay advances by itself, pause holds, previous/next/skip work and jumping ahead still uses real engine state', 'desktop1280', async (p, c, o) => {
    await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); eq(await sceneNo(p), 1, 'starts at scene 1');
    await p.waitForFunction(() => URV.story.state().scene === 1, null, { timeout: 20000 });
    await p.click('#st-pause'); eq(await p.getAttribute('#st-pause', 'aria-pressed'), 'true', 'paused'); const e0 = await p.evaluate(() => URV.story.state().elapsed); await p.waitForTimeout(1500); eq(await p.evaluate(() => URV.story.state().elapsed), e0, 'time does not advance while paused');
    await p.click('#st-prev'); eq(await sceneNo(p), 1, 'previous'); await p.click('#st-next'); eq(await sceneNo(p), 2, 'next');
    await p.click('#st-skip'); eq(await sceneNo(p), 5, 'skip to the end'); eq(await livePlan(p).then(x => x && x.status), 'APPROVED', 'skipping ahead executed the real prerequisites, so scene 5 shows genuine state'); eq(await p.$('#st-skip'), null, 'no skip on the last scene');
  }, FRESH);

  await T('isolation and recovery: the visitor’s session is saved, drilldown keeps the place, a reload resumes, replay starts clean and restore brings everything back', 'desktop1280', async (p, c, o) => {
    await p.evaluate(() => URV_APP.ctx.advance(60)); await p.evaluate(() => URV_APP.ctx.advance(30)); const before = await p.evaluate(() => URV_APP.store.getState().simMin);
    await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); eq(await events(p), 0, 'clean seed'); eq(await p.evaluate(() => URV_APP.store.stashInfo().count), 2, 'own session stashed'); await p.click('#st-pause');
    await toScene(p, 3); await p.click('#st-drill'); await p.waitForSelector('main.view-activity'); truthy(await p.isVisible('#st-pill'), 'the tour keeps your place while you look around'); truthy(await p.isVisible('#evSession'), 'saved-session notice on dashboard pages');
    await p.click('#st-return'); await p.waitForSelector('main.view-story .st'); eq(await sceneNo(p), 3, 'back at the same scene'); eq(await p.evaluate(() => URV_APP.store.getState().envelopes.filter(x => x.replay === 'manual').length), 1, 'the event is still there');
    await p.reload(); await p.waitForSelector('html[data-ready]'); await p.waitForSelector('main.view-story .st'); eq(await sceneNo(p), 3, 'a reload resumes the journey'); eq(await p.evaluate(() => URV_APP.store.getState().envelopes.filter(x => x.replay === 'manual').length), 1, 'engine state survived');
    await toScene(p, 5); await p.click('#st-deliver'); await p.waitForSelector('#st-replay'); await p.click('#st-replay'); await p.waitForTimeout(250); eq(await sceneNo(p), 1, 'replay returns to scene 1'); eq(await events(p), 0, 'replay starts from a clean seed');
    eq(await p.evaluate(() => URV_APP.store.stashInfo().count), 2, 'replay never overwrites the saved session'); await p.click('#st-restore2'); await p.waitForSelector('main.view-home'); eq(await p.evaluate(() => URV_APP.store.getState().simMin), before, 'the visitor’s clock is back'); eq(await p.evaluate(() => URV_APP.store.stashInfo()), null, 'stash consumed'); eq(await p.evaluate(() => URV.story.state().active), false, 'journey ended');
  }, FRESH);

  await T('Hindi journey: every scene is Devanagari-led, free of English technical terms, with plain-language explanations', 'desktop1280', async (p, c, o) => {
    await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause');
    for (let n = 1; n <= 5; n++) {
      await toScene(p, n); if (n === 3) await p.waitForSelector('#st-flow li.on[data-step=task]', { timeout: 20000 }); if (n === 2) await p.waitForSelector('.zl.on[data-node=demand]', { timeout: 20000 });
      const t = await p.evaluate(() => ({ title: document.getElementById('st-title').textContent, line: document.getElementById('st-line').textContent, all: document.querySelector('.st-main').textContent }));
      truthy(/[ऀ-ॿ]/.test(t.title) && /[ऀ-ॿ]/.test(t.line), 'scene ' + n + ' is Hindi'); for (const re of BANNED_HI) truthy(!re.test(t.all), 'scene ' + n + ' shows English term ' + re);
      if (n === 3) { truthy(t.all.includes('मध्य अनुमान'), 'P50 explained in plain Hindi'); truthy(t.all.includes('स्वचालित') && t.all.includes('मानव निर्णय'), 'automatic and human steps named in Hindi'); }
      if (n === 4) truthy(t.all.includes('सुरक्षित भंडार'), 'protected reserve explained in Hindi');
      if (n === 5) await p.click('#st-deliver');
    }
    await p.waitForSelector('#st-close'); const done = await p.textContent('.st-main');
    for (const re of BANNED_HI) truthy(!re.test(done), 'completed journey shows ' + re); truthy(done.includes('गोदाम') && done.includes('अपने विक्रेता से पूछें'), 'receipt is placed at the warehouse and the farmer is told to ask the dealer, in Hindi');
    await o.shot('story-hi');
  }, FRESH);

  await T('three experiences: evaluator, operations and technical evidence; navigation is grouped and nothing is lost', 'desktop1280', async (p, c, o) => {
    truthy(await p.isVisible('#mode-eval') && await p.isVisible('#mode-ops') && await p.isVisible('#mode-evidence'), 'mode switch on the home'); eq(await p.getAttribute('#mode-eval', 'aria-current'), 'page', 'evaluator experience is current');
    await p.click('#mode-ops'); await p.waitForSelector('main.view-command'); eq(await p.getAttribute('#mode-ops', 'aria-current'), 'page', 'operations is current'); eq((await p.$$('.ngroup')).length, 5, 'five operations groups');
    const hrefs = await p.$$eval('.ngroup .navlink', e => e.map(x => x.dataset.route)); for (const r of ['command', 'map', 'twin', 'graph', 'stock', 'inbox', 'activity', 'farmer', 'rails', 'sources', 'assurance']) truthy(hrefs.includes(r), 'operations still reaches ' + r);
    await p.click('#mode-evidence'); await p.waitForSelector('main.view-rails'); eq((await p.$$('.ngroup')).length, 3, 'three technical-evidence groups'); const ev = await p.$$eval('.ngroup .navlink', e => e.map(x => x.dataset.route)); for (const r of ['rails', 'sources', 'models', 'graph', 'pilot', 'assurance']) truthy(ev.includes(r), 'technical evidence reaches ' + r);
    await p.click('#mode-eval'); await p.waitForSelector('main.view-home'); await go(p, 'command'); for (const id of ['#roleSel', '.tiles .tile', '#mapslot-cc']) truthy(await p.$(id), 'the operations centre still has ' + id);
    await o.shot('ops-grouped');
  }, FRESH);

  await T('FarmGraph digital twin: calm overview first, five layer categories, selection updates a four-question panel, technical graph stays reachable', 'desktop1280', async (p, c, o) => {
    await go(p, 'twin'); await p.waitForSelector('#mapslot-tw .leaflet-container'); const on = () => p.evaluate(() => { const m = URV.map.get(URV_APP.ctx); return URV.map.LAYERS.filter(k => m.on[k]).join(','); });
    eq(await on(), 'districts,availability,pilot', 'default overview shows only districts, availability and the pilot'); eq((await p.$$('[data-cat]')).length, 5, 'five layer categories'); eq(await p.evaluate(() => document.getElementById('tw-adv').open), false, 'advanced controls collapsed');
    truthy((await p.textContent('#tw-q-what')).includes('Rajasthan') || (await p.textContent('#tw-q-what')).includes('राजस्थान'), 'overview explains itself'); for (const q of ['what', 'evidence', 'derive', 'decide']) truthy(await p.$('#tw-q-' + q), 'question ' + q);
    await p.selectOption('#tw-d', 'SIK'); await p.waitForTimeout(300); truthy((await on()).includes('farms') && (await on()).includes('soil'), 'a district switches on farms and soil'); truthy((await p.textContent('#tw-panel')).includes('Sikar') || (await p.textContent('#tw-panel')).includes('सीकर'), 'panel follows the district');
    const m50 = await p.evaluate(() => URV.ui.nf(URV.engine.metrics(URV_APP.store.getState(), 'SIK', 'DAP', 1).f.mid, 0)); truthy((await p.textContent('#tw-q-derive')).includes(m50), 'derived P50 equals the engine value ' + m50);
    await p.selectOption('#tw-f', { index: 1 }); await p.waitForTimeout(300); truthy(/CASE-SIK-001/.test(await p.textContent('#tw-panel')), 'panel follows the farm'); truthy(/synthetic|काल्पनिक/.test(await p.textContent('#tw-q-what')), 'the farm is declared synthetic'); eq((await p.$$('#tw-q-evidence li')).length, 4, 'four evidence items for a farm');
    await p.click('#tw-cat-dst'); truthy((await on()).includes('links'), 'a category toggles its layers'); await p.click('#tw-open-graph'); await p.waitForSelector('main.view-graph'); await o.shot('twin');
  }, FRESH);

  await T('existing systems as an ecosystem: URVARA hub among eight rails, a four-step chain per rail, adapter inspection and a representative event, nothing claimed live', 'desktop1280', async (p, c, o) => {
    await go(p, 'rails'); await p.waitForSelector('#rail-hub'); eq((await p.$$('#rails-grid [data-rail]')).length, 8, 'eight rails around the hub'); truthy((await p.textContent('#rail-hub')).includes('8') && /none connected|कोई जुड़ी नहीं/.test(await p.textContent('#rail-hub')), 'hub says none is connected');
    for (const id of ['IFMS_DBT', 'SHC_STCR', 'RAJAGRIQC']) { await p.click('[data-rail=' + id + ']'); eq((await p.$$('#rail-chain li')).length, 4, id + ' chain'); const t = await p.textContent('#rail-chain'); truthy(/Already exists|पहले से मौजूद/.test(t) && /Operational outcome|संचालन में परिणाम/.test(t), id + ' chain stages'); }
    eq(await p.getAttribute('#rail-tech', 'open'), null, 'dense contract details are collapsed'); eq(await p.getAttribute('#rail-adapter', 'open'), null, 'adapter record is collapsed until inspected'); await p.click('#rail-adapter summary'); truthy(await p.isVisible('.rl-json'), 'adapter record can be inspected');
    eq(await p.$('.rl-card [data-prov=LIVE], #rail-detail [data-prov=LIVE]'), null, 'no rail carries a Live-service label'); const n0 = await events(p); await p.click('#rail-send'); await p.waitForSelector('main.view-activity'); eq(await events(p), n0 + 1, 'sending the representative event dispatches exactly one envelope');
    await go(p, 'rails'); await o.shot('rails-ecosystem');
  }, FRESH);

  for (const vp of Object.keys(VIEWPORTS)) {
    await T('product views fit the viewport and are labelled (' + vp + '): home, journey, twin, existing systems', vp, async (p, c, o) => {
      for (const r of ['home', 'story', 'twin', 'rails']) {
        await go(p, r); if (r === 'story') { const b = await p.$('#st-begin'); if (b) { await b.click(); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause'); } } await p.waitForTimeout(150);
        const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, h1: !!document.querySelector('main h1'), nav: !!document.querySelector('nav[aria-label]'), unnamed: [...document.querySelectorAll('button,a[href],select,input')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && !(e.getAttribute('aria-label') || e.textContent.trim() || e.labels && e.labels.length || e.title); }).length }));
        truthy(m.sw <= m.iw + 1, r + ' horizontal overflow ' + m.sw + '>' + m.iw); truthy(m.h1 && m.nav, r + ' landmarks'); eq(m.unnamed, 0, r + ' unnamed controls');
        const tiny = await p.evaluate(() => [...document.querySelectorAll('main button, .st-ctl button, .modeb')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && b.height < 32 && !e.closest('summary'); }).map(e => e.textContent.trim().slice(0, 20)));
        eq(tiny.length, 0, r + ' controls under 32px: ' + tiny.join(',')); await o.shot('product-' + r);
      }
    }, FRESH);
  }

  await T('exact states: warehouse receipt, dealer stock and the farmer’s view each reflect their own engine state, and nothing implies dealer availability', 'desktop1280', async (p, c, o) => {
    const dealers = () => p.evaluate(() => { const s = URV_APP.store.getState(); return Math.round(Object.values(s.nodes).filter(n => n.type === 'dealer' && n.districtId === 'SIK').reduce((a, n) => a + s.dealerStock[n.id].DAP, 0) * 10) / 10; });
    await p.click('#lang-en'); await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause'); await toScene(p, 5);
    eq(await p.$('#st-farmer'), null, 'before the transfer is received there is no farmer view'); eq(await p.$('#st-dealer'), null, 'and no dealer statement');
    const d0 = await dealers(), w0 = await engineNow(p); await p.click('#st-deliver'); await p.waitForSelector('#st-close');
    const plan = await livePlan(p), w1 = await engineNow(p), d1 = await dealers();
    eq(plan.status, 'RECEIVED', 'the engine records the transfer as received'); truthy(w1.stock !== w0.stock, 'warehouse stock rose in the engine: ' + w0.stock + ' → ' + w1.stock);
    eq(d1, d0, 'dealer-reported stock is untouched by the warehouse receipt (' + d0 + ' t)'); truthy((await p.textContent('#st-dealer')).includes(String(d1)), 'the page shows the engine’s own dealer figure ' + d1);
    const dl = await p.textContent('#st-dealer'); truthy(/does not by itself put stock on dealers/i.test(dl), 'and says a warehouse receipt is not dealer availability');
    const rung = await p.$$eval('.dl-steps li', e => e.map(x => x.textContent)); truthy(/district warehouse/i.test(rung[2]), 'the receipt rung says district warehouse: ' + rung[2]); truthy(/simulated/i.test(rung[3]), 'the farmer rung is labelled simulated: ' + rung[3]);
    const fm = await p.textContent('#st-farmer'); truthy(/not sent/i.test(fm) && /Ask your dealer/i.test(fm), 'the farmer view tells them to ask the dealer: ' + fm); truthy(!/collect|reached the dealer|available at/i.test(fm), 'and never says it can be collected');
    const aud = await p.evaluate(() => URV_APP.store.getState().audit.filter(x => x.type === 'ACTION').map(x => x.action).join()); truthy(!/farmer_ack/.test(aud), 'no collection event: ' + aud);
    await o.shot('story5-exact');
  }, FRESH);

  for (const vp of ['mobile390', 'desktop1280']) {
    await T('journey confirmations never cover the controls (' + vp + ')', vp, async (p, c, o) => {
      await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause'); await toScene(p, 4); await p.click('#st-approve');
      const hit = () => p.evaluate(() => { const t = document.getElementById('toast'), c = document.querySelector('.st-ctl'); const a = t.getBoundingClientRect(), b = c.getBoundingClientRect(); const vis = t.classList.contains('show') && a.width > 4 && a.height > 4; return { vis, announced: t.textContent.length > 0, overlap: vis && !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right) }; });
      let r = await hit(); truthy(r.announced, 'the action is still announced to assistive technology'); eq(r.overlap, false, 'no visible confirmation over the controls');
      await toScene(p, 5); await p.click('#st-deliver'); await p.waitForSelector('#st-close'); r = await hit(); eq(r.overlap, false, 'none after delivery either');
      for (const sel of ['#st-prev', '#st-pause', '#st-next']) { const b = await p.evaluate(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === top || e.contains(top); }, sel); truthy(b, sel + ' is the topmost element at its centre'); }
    }, FRESH);
  }

  const NEXT_DEST = [['#st-fg', '#/twin', '#mapslot-tw', 'the digital twin (FarmGraph)'], ['#st-ev', '#/rails', '#rail-hub', 'technical evidence'], ['#st-ops', '#/command', 'main.view-command', 'operational intelligence']];
  for (const [btn, hash, sel, what] of NEXT_DEST) {
    await T('completed journey: the next step into ' + what + ' is clear and works from a phone', 'mobile390', async (p, c, o) => {
      await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause'); await toScene(p, 5); await p.click('#st-deliver'); await p.waitForSelector('#st-next-steps');
      if (btn === '#st-fg') {
        eq(await p.$$eval('#st-next-steps [data-next]', e => e.map(x => x.dataset.next).join()), 'twin,command,rails', 'three destinations: digital twin, operations, technical evidence');
        const t = await p.textContent('#st-next-steps'); truthy(t.includes('FarmGraph') && t.includes('संचालन की जानकारी') && t.includes('तकनीकी साक्ष्य'), 'each is named in Hindi (FarmGraph kept as the product name)');
        const r = await inView(p, '#st-next-steps'); truthy(r && r.w >= 300, 'the next steps are full width on a phone'); const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'no horizontal overflow'); await o.shot('story5-next-steps');
      }
      await p.click(btn); await p.waitForSelector(sel, { timeout: 8000 }); eq(await p.evaluate(() => location.hash.split('?')[0]), hash, btn + ' opens ' + hash);
      eq(await p.evaluate(() => Object.values(URV_APP.store.getState().plans).filter(q => q.status === 'RECEIVED').length), 1, 'the journey’s own simulated state is what you now explore');
    }, FRESH);
  }

  await T('brand mark is legible at header sizes: heavier strokes, both headers use it', 'desktop1280', async (p, c, o) => {
    const cov = async (sel) => p.evaluate(async s => { const im = document.querySelector(s); await im.decode().catch(() => {}); const w = Math.round(im.getBoundingClientRect().width), cv = document.createElement('canvas'); cv.width = cv.height = w; const x = cv.getContext('2d'); x.drawImage(im, 0, 0, w, w); const d = x.getImageData(0, 0, w, w).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 160) n++; return { w, src: im.getAttribute('src'), ink: n / (w * w), ok: im.naturalWidth > 0, bg: getComputedStyle(im).backgroundColor }; }, sel);
    const a = await cov('.stagebar .logo'); truthy(a.ok && /syntheon-mark-small\.svg$/.test(a.src), 'home bar uses the small-size cut'); truthy(a.w >= 40, 'at least 40 px: ' + a.w); truthy(a.ink >= 0.2, 'solid ink coverage at display size ' + a.ink.toFixed(2)); eq(a.bg, 'rgba(0, 0, 0, 0)', 'the white mark sits on the navy bar, not on a pale disc (which made it vanish)');
    await go(p, 'command'); const b = await cov('.top .logo'); truthy(b.ok && /syntheon-mark-small\.svg$/.test(b.src) && b.w >= 40 && b.ink >= 0.2 && b.bg === 'rgba(0, 0, 0, 0)', 'operations header too: ' + JSON.stringify(b));
  }, FRESH);

  await T('share metadata is complete and the preview image is fit for WhatsApp (absolute URL, 1200×630 PNG under 300 KB, Hindi title, bilingual short description)', 'mobile390', async (p, c, o) => {
    const m = await p.evaluate(() => { const q = k => document.querySelector(k)?.content || document.querySelector(k)?.href || ''; return { t: q('meta[property="og:title"]'), d: q('meta[property="og:description"]'), u: q('meta[property="og:url"]'), i: q('meta[property="og:image"]'), it: q('meta[property="og:image:type"]'), iw: q('meta[property="og:image:width"]'), ih: q('meta[property="og:image:height"]'), ia: q('meta[property="og:image:alt"]'), loc: q('meta[property="og:locale"]'), tw: q('meta[name="twitter:image"]'), tc: q('meta[name="twitter:card"]'), can: q('link[rel=canonical]') }; });
    truthy(/^https:\/\/urvara\.syntheontech\.com\/dashboard\/$/.test(m.u) && m.can === m.u, 'og:url and canonical are the public dashboard URL'); truthy(/^https:\/\/urvara\.syntheontech\.com\/dashboard\/assets\/og-card\.png$/.test(m.i) && m.tw === m.i, 'absolute og:image, same for twitter');
    truthy(m.t.includes('खाद की कमी होने से पहले समाधान'), 'Hindi title'); truthy(m.d.length <= 200 && /[ऀ-ॿ]/.test(m.d) && /synthetic/i.test(m.d) && /fertilizer/.test(m.d), 'short bilingual description that says synthetic (' + m.d.length + ' chars)');
    eq(m.it, 'image/png', 'declared image type'); eq(m.iw + 'x' + m.ih, '1200x630', 'declared size'); truthy(m.ia.length > 20, 'image alt text'); eq(m.loc, 'hi_IN', 'locale'); eq(m.tc, 'summary_large_image', 'twitter card');
    const img = await p.evaluate(async u => { const r = await fetch(new URL(new URL(u).pathname, location.origin)), b = new Uint8Array(await r.arrayBuffer()); const dv = new DataView(b.buffer); return { st: r.status, ct: r.headers.get('content-type'), n: b.length, sig: Array.from(b.slice(0, 4)).join(), w: dv.getUint32(16), h: dv.getUint32(20) }; }, m.i);
    eq(img.st, 200, 'the image is served'); eq(img.ct, 'image/png', 'as PNG'); truthy(img.n < 300 * 1024, 'under 300 KB: ' + img.n); eq(img.sig, '137,80,78,71', 'real PNG'); eq(img.w + 'x' + img.h, '1200x630', 'actual pixel size');
  }, FRESH);

  /* A page wider than the screen makes a phone zoom out and pushes fixed controls off the bottom, so width is checked in both languages at the two common narrow widths. */
  for (const w of [360, 390]) for (const lang of ['hi', 'en']) {
    await T('narrow phone (' + w + ' px, ' + (lang === 'hi' ? 'Hindi' : 'English') + '): no horizontal overflow on the home, every journey scene, twin, rails and operations, and the journey controls stay on screen', 'mobile390', async (p, c, o) => {
      await p.setViewportSize({ width: w, height: 760 }); await p.click('#lang-' + lang);
      const fit = async what => { const m = await overflow(p); truthy(m.sw <= m.iw + 1, what + ' fits: scrollWidth ' + m.sw + ' > ' + m.iw); };
      await fit('home'); await p.click('#hm-start'); await p.waitForSelector('main.view-story .st'); await p.click('#st-pause');
      for (let n = 1; n <= 5; n++) {
        await toScene(p, n); if (n === 5) { await p.click('#st-deliver'); await p.waitForSelector('#st-close'); } await fit('scene ' + n);
        const r = await inView(p, '.st-ctl'); truthy(r && r.b <= r.ih + 1, 'scene ' + n + ' controls are on screen ' + JSON.stringify(r));
        const top = await p.evaluate(() => { const e = document.querySelector('#st-pause'), b = e.getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e === t || e.contains(t); }); truthy(top, 'scene ' + n + ': pause is tappable');
      }
      for (const r of ['twin', 'rails', 'command']) { await go(p, r); await p.waitForTimeout(400); await fit(r); }
    }, FRESH);
  }
};
