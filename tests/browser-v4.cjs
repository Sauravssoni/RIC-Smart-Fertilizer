/* Browser acceptance checks for the product-experience transformation: the first ten seconds, the 90-second journey on the real engine,
 * the digital twin, the existing-systems ecosystem and the three-mode shell. Loaded by tests/browser.cjs, which supplies the harness helpers.
 * These tests open the app as a first-time visitor ({ fresh: true }): Hindi by default, no stored state. */
'use strict';
const FRESH = { fresh: true };
const events = p => p.evaluate(() => URV_APP.store.getEvents().length);
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
const inView = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { t: Math.round(r.top), b: Math.round(r.bottom), ih: innerHeight, w: Math.round(r.width) }; }, sel);
const BANNED_HI = [/allocation/i, /donor/i, /reserve/i, /optimi[sz]er/i, /envelope/i, /validation/i, /forecast/i, /evidence graph/i];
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
    const aud = await p.evaluate(() => { const a = URV_APP.store.getState().audit.filter(x => x.type === 'ACTION'); return { n: a.length, scripted: a.filter(x => x.actor.scripted).length, human: a.filter(x => !x.actor.scripted).length }; });
    truthy(aud.n >= 5, 'actions recorded: ' + aud.n); eq(aud.human, 0, 'every simulated approval is labelled scripted'); truthy(/simulated/i.test(await txt('#st-audit')), 'the audit list says simulated');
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
};
