/* Browser acceptance checks for the post-SLIC evaluator experience: landing, Hindi control centre, guided paths, session isolation,
 * existing-systems workspace, automation timeline. Loaded by tests/browser.cjs, which supplies the harness helpers. */
'use strict';
const RAILS = ['IFMS_DBT', 'FFS', 'SHC_STCR', 'AGRISTACK_DCS', 'RAJDHARAA_LGD', 'IMD_DES', 'RAJAGRIQC', 'SEWA_SSO'];
const HI_CENTRE = ['प्रणाली का मार्गदर्शित प्रदर्शन', '3 मिनट में प्रणाली समझें', 'विस्तृत कार्यप्रवाह देखें', 'फार्मग्राफ देखें', 'सरकारी प्रणालियों से एकीकरण', 'किसान सहायता देखें', 'तकनीकी एवं सत्यापन विवरण'];
const events = p => p.evaluate(() => URV_APP.store.getEvents().length);
const overflow = p => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));

module.exports = async function ({ T, eq, truthy, go, role, play }) {
  await T('landing: brand, Hindi subtitle, one-line description, map, signals and the Hindi control centre are visible; opening the site changes nothing', 'desktop1440', async (p, c, o) => {
    await p.waitForSelector('#mapslot-cc .leaflet-container');
    const hero = await p.textContent('#ev-hero');
    truthy(/RAJ-URVARA AI/.test(hero), 'brand'); truthy(hero.includes('राजस्थान उर्वरक योजना, पोषण एवं वितरण बुद्धिमत्ता प्रणाली'), 'Hindi subtitle');
    truthy(/A proposed intelligence layer connecting agricultural evidence, fertilizer planning, scientific formulation and accountable distribution\./.test(hero), 'one-line description');
    const cc = await p.textContent('#ev-centre'); for (const s of HI_CENTRE) truthy(cc.includes(s), 'control centre text: ' + s);
    truthy(await p.$('#ev-signals'), 'shortage signals'); eq((await p.$$('[data-flow]')).length, 6, 'six connected capabilities');
    truthy(await p.$('#lang-hi'), 'language selector'); truthy(await p.$('#prov-legend'), 'source-label legend');
    eq(await events(p), 0, 'opening the site starts nothing'); eq(await p.$('#gd-panel'), null, 'no tour panel on load'); eq(await p.$('dialog[open]'), null, 'no dialog on load');
    const r = await p.evaluate(() => { const b = document.getElementById('ev-start-three').getBoundingClientRect(); return { t: b.top, b: b.bottom, ih: innerHeight }; }); truthy(r.t >= 0 && r.b <= r.ih, 'primary action above the fold ' + JSON.stringify(r));
    await o.shot('landing-en'); await p.click('#lang-hi'); await p.waitForTimeout(150); await o.shot('landing-hi');
    truthy((await p.textContent('#ev-hero')).includes('एक प्रस्तावित बुद्धिमत्ता परत'), 'Hindi description when the interface is Hindi');
  });

  for (const lang of ['en', 'hi']) {
    await T('three-minute guided path (' + lang + '): five stages with what/why/next, real actions, dismissible, isolated from the visitor\'s own session', 'desktop1280', async (p, c, o) => {
      if (lang === 'hi') await p.click('#lang-hi');
      await p.evaluate(() => URV_APP.ctx.advance(60)); eq(await events(p), 1, 'visitor session has an event');
      await p.click('#ev-start-three'); await p.waitForSelector('#gd-panel');
      eq(await events(p), 0, 'tour begins from a clean seed'); truthy(await p.$('#gd-iso'), 'isolation notice'); truthy(await p.evaluate(() => !!URV_APP.store.stashInfo()), 'own session stashed');
      const L = lang === 'hi' ? ['आप क्या देख रहे हैं', 'यह क्यों महत्वपूर्ण है', 'अगला कदम'] : ['What you are seeing', 'Why it matters', 'Next action'], LHI = ['आप क्या देख रहे हैं', 'यह क्यों महत्वपूर्ण है', 'अगला कदम'], routes = [];
      for (let i = 1; i <= 5; i++) {
        const panel = await p.textContent('#gd-panel'); for (const s of (i === 5 ? LHI : L)) truthy(panel.includes(s), 'stage ' + i + ' lacks "' + s + '" (the farmer stage is shown in Hindi by design)');
        truthy(new RegExp('5').test(await p.textContent('#gd-step')), 'progress shown'); routes.push(await p.evaluate(() => URV_APP.ui.route));
        for (const k of await p.evaluate(() => [...document.querySelectorAll('[data-gd-act]')].map(e => e.dataset.gdAct))) { await p.click('[data-gd-act="' + k + '"]'); await p.waitForTimeout(250); }
        if (i <= 3) { await p.waitForTimeout(800); const vis = await p.evaluate(() => { const t = document.querySelector('#rails-grid, .fgws, #ac-chain, #act-timeline'); if (!t) return null; const r = t.getBoundingClientRect(); return { t: r.top, ih: innerHeight }; }); truthy(vis && vis.t > -2 && vis.t < vis.ih - 120, 'stage ' + i + ' target scrolled into view ' + JSON.stringify(vis)); }
        if (i === 1) eq(await p.evaluate(() => URV_APP.ui.sel.rail), 'IFMS_DBT', 'stage one opens the iFMS rail');
        if (i === 3) { await o.shot('tour3-' + lang); eq((await p.$$('[data-ac-step]')).length, 10, 'activity chain has ten steps'); }
        if (i < 5) { await p.click('#gd-next'); await p.waitForTimeout(150); }
      }
      eq(routes.join(','), 'rails,graph,activity,stock,farmer', 'stage routes');
      const s = await p.evaluate(() => { const x = URV_APP.store.getState(); return { recv: Object.values(x.plans).some(q => !q.seed && q.districtId === 'SIK' && q.status === 'RECEIVED'), scripted: x.audit.filter(a => a.type === 'ACTION' && a.actor.scripted).length, human: x.audit.filter(a => a.type === 'ACTION' && !a.actor.scripted).length }; });
      truthy(s.recv, 'delivery completed through the real engine'); truthy(s.scripted >= 3, 'approvals recorded as scripted'); eq(s.human, 0, 'no simulated approval mislabelled as human');
      await p.click('#gd-prev'); await p.click('#gd-hide'); truthy(await p.$('#gd-open'), 'collapsible'); await p.click('#gd-open'); await p.click('#gd-exit'); eq(await p.$('#gd-panel'), null, 'exit closes the guide');
      eq(await p.evaluate(() => document.documentElement.lang), lang, 'interface language restored after the Hindi farmer stage');
      truthy(await p.$('#evSession'), 'session bar tells the visitor their own session is saved'); await p.click('#ev-restore'); await p.waitForTimeout(250);
      eq(await events(p), 1, 'own session restored'); eq(await p.$('#evSession'), null, 'bar gone after restore');
    });
  }

  await T('fresh session: a tour stashes nothing; an initialized session survives a reload in the middle of a tour', 'desktop1280', async (p, c, o) => {
    await p.click('#ev-start-three'); await p.waitForSelector('#gd-panel'); eq(await p.evaluate(() => URV_APP.store.stashInfo()), null, 'nothing to stash on a fresh session'); eq(await p.$('#gd-iso'), null, 'no isolation notice');
    await p.click('#gd-exit'); await p.evaluate(() => URV_APP.ctx.advance(60)); await p.evaluate(() => URV_APP.ctx.advance(30));
    const before = await p.evaluate(() => URV_APP.store.getState().simMin); await go(p, 'command'); await p.click('#ev-start-full'); await p.waitForSelector('#gd-panel');
    truthy(await p.evaluate(() => URV_APP.store.stashInfo().count) >= 2, 'both events stashed'); await p.reload(); await p.waitForSelector('html[data-ready]');
    eq(await p.$('#gd-panel'), null, 'a reload never restarts a tour by itself'); truthy(await p.$('#evSession'), 'saved session offered after reload');
    await p.click('#ev-restore'); await p.waitForTimeout(250); eq(await p.evaluate(() => URV_APP.store.getState().simMin), before, 'the visitor\'s simulation clock is back'); eq(await p.evaluate(() => URV_APP.store.stashInfo()), null, 'stash consumed');
  });

  await T('existing-systems workspace: eight rails, seven explanations each, a real validated envelope, nothing claimed live, preview changes no state', 'desktop1280', async (p, c, o) => {
    await go(p, 'rails'); const ids = await p.$$eval('[data-rail]', e => e.map(x => x.dataset.rail)); eq(JSON.stringify(ids.slice().sort()), JSON.stringify(RAILS.slice().sort()), 'the eight rails');
    const n0 = await events(p), a0 = await p.evaluate(() => URV_APP.store.getState().audit.length);
    for (const id of ids) {
      await p.click('[data-rail=' + id + ']'); const d = await p.textContent('#rail-detail');
      for (const k of ['What it already does', 'Data URVARA requires', 'How this MVP represents the contract', 'Intelligence URVARA derives', 'Downstream workflows', 'Authorisation production needs', 'Integration status']) truthy(d.includes(k), id + ' lacks ' + k);
      truthy(/Validation: accepted/.test(d), id + ' envelope validates through the real pipeline'); truthy(/NOT CONNECTED/.test(d), id + ' not connected'); truthy(/authoritative/.test(d), id + ' existing system stays authoritative');
      truthy(/Freshness here/i.test(d), id + ' freshness shown'); truthy((await p.$$('[data-rail-go]')).length >= 2, id + ' links to functioning modules');
    }
    eq(await p.$('.rl-card [data-prov=LIVE], #rail-detail [data-prov=LIVE]'), null, 'no rail carries a Live-service label (the legend may explain the class)'); eq(await events(p), n0, 'browsing rails dispatches nothing'); eq(await p.evaluate(() => URV_APP.store.getState().audit.length), a0, 'audit unchanged');
    await p.click('[data-rail=RAJAGRIQC]'); await p.click('#rail-defect'); truthy(/Quarantined/.test(await p.textContent('#rail-bad')), 'defective record is quarantined'); eq(await events(p), n0, 'defective preview changes nothing');
    await p.click('[data-rail=IFMS_DBT]'); await p.click('#rail-send'); await p.waitForSelector('main.view-activity'); eq(await events(p), n0 + 1, 'explicit send dispatches one envelope');
    truthy(await p.evaluate(() => URV_APP.store.getState().envelopes.some(e => e.sourceId === 'IFMS_DBT' && e.replay === 'manual')), 'envelope ingested'); await o.shot('rails');
    await go(p, 'rails'); await p.click('#lang-hi'); await p.click('[data-rail=SHC_STCR]'); const h = await p.textContent('#rail-detail'); for (const k of ['यह पहले से क्या करता है', 'एकीकरण स्थिति', 'जुड़ा नहीं']) truthy(h.includes(k), 'Hindi: ' + k);
    await o.shot('rails-hi');
  });

  await T('automation made visible: automatic and human lanes, a ten-step chain from a real event, scripted approvals labelled as simulation', 'desktop1280', async (p, c, o) => {
    await go(p, 'activity'); const lanes = await p.textContent('#ac-lanes'); for (const k of ['Source validation', 'Task creation', 'Consequential allocation approvals', 'Quality clearance', 'Dispatch authorisation', 'Departmental exceptions', 'Scripted evaluator approvals']) truthy(lanes.includes(k), k);
    eq(await p.$('[data-ac-step]'), null, 'no chain before any event'); await play(p, 'demand_surge'); await go(p, 'activity'); eq((await p.$$('[data-ac-step]')).length, 10, 'ten-step chain');
    truthy(/P50 [\d,]+ → [\d,]+ t/.test(await p.textContent('#ac-chain')), 'previous and updated values'); truthy(/7-day donor reserve/.test(await p.textContent('#ac-chain')), 'donor reserve check shown');
    await play(p, 'competing_shortages'); await p.evaluate(() => { const c = URV_APP.ctx, s = c.state(), pl = Object.values(s.plans).find(x => !x.seed && x.status === 'PROPOSED'); c.actAs('district', 'recommend_plan', { planId: pl.id, note: 'SCRIPTED: simulated district recommendation' }); });
    await go(p, 'activity'); truthy((await p.$$('.ac-row.sim')).length >= 1, 'scripted action in its own lane'); truthy(/Simulation \(scripted\)/.test(await p.textContent('#act-timeline')), 'labelled as simulation');
    await p.click('[data-lane-btn=human]'); eq((await p.$$('.ac-row[data-lane=auto]')).length, 0, 'human filter hides automatic rows'); await p.click('[data-lane-btn=auto]'); eq((await p.$$('.ac-row[data-lane=human]')).length, 0, 'automatic filter hides human rows'); await o.shot('activity');
  });

  for (const vp of ['desktop1440', 'desktop1280', 'tablet1024', 'tablet768', 'mobile390']) {
    await T('landing, existing systems and activity fit the viewport (no horizontal overflow), also in Hindi', vp, async (p, c, o) => {
      for (const r of ['command', 'rails', 'activity']) { await go(p, r); const m = await overflow(p); truthy(m.sw <= m.iw + 1, r + ' overflow ' + m.sw + '>' + m.iw); }
      await go(p, 'rails'); await p.click('[data-rail=SHC_STCR]'); await p.click('#rail-defect'); const m = await overflow(p); truthy(m.sw <= m.iw + 1, 'rail detail overflow ' + m.sw + '>' + m.iw);
      await go(p, 'command'); await p.click('#lang-hi'); const mh = await overflow(p); truthy(mh.sw <= mh.iw + 1, 'Hindi landing overflow ' + mh.sw + '>' + mh.iw); await o.shot('landing-' + vp);
    });
  }

  await T('engines explained and computed live: four engines with a five-way status, DemandCast contributors respond to simulation state, roadmap and responsibilities, in English and Hindi', 'desktop1280', async (p, c, o) => {
    await go(p, 'models'); await p.waitForSelector('#engines'); eq((await p.$$('.eng-card')).length, 4, 'four engines');
    for (const k of ['DET', 'OPT', 'SYN', 'PROD', 'RES']) truthy(await p.$('.eng-legend [data-eng-status=' + k + ']'), 'status class ' + k);
    const txt = await p.textContent('#engines-intro'); truthy(/not a calibrated statistical interval/.test(txt), 'band stated as a rule, not a calibrated interval'); truthy(/Not started/.test(txt), 'production ML stated as not started');
    truthy(!/accuracy of \d|\d+(\.\d+)?% accura/i.test(txt), 'no invented accuracy figure'); eq(await p.$('#eng-flowopt [data-eng-status=PROD]'), null, 'FlowOpt is not labelled as proposed ML');
    await p.selectOption('#dc-d', 'SIK'); await p.selectOption('#dc-g', 'DAP'); const before = await p.textContent('#dc-mid');
    await play(p, 'demand_surge'); await go(p, 'models'); await p.waitForSelector('#dc-d'); eq(await p.evaluate(() => URV_APP.ui.sel.engD), 'SIK', 'selection survives navigation');
    const after = await p.textContent('#dc-mid'); truthy(after !== before, 'forecast contributors change with simulation state: ' + before + ' -> ' + after);
    const expected = await p.evaluate(() => URV.engine.dem(URV_APP.ctx.state(), 'SIK', 'DAP').mid.toFixed(1));
    truthy(after.replace(/,/g, '') === expected, 'panel equals engine value ' + after + ' vs ' + expected); eq((await p.$$('[data-wk]')).length, 4, 'four-week outlook');
    await o.shot('engines-en'); await p.click('#lang-hi'); await p.waitForTimeout(150); const hi = await p.textContent('#engines');
    for (const k of ['चारों इंजन कैसे काम करते हैं', 'जानकारी न होने पर', 'उत्पादन मार्ग', 'जीवंत गणना']) truthy(hi.includes(k), 'Hindi: ' + k);
    await o.shot('engines-hi'); await go(p, 'pilot'); await p.waitForSelector('#roadmap'); eq((await p.$$('#rm-days li')).length, 4, 'four milestones');
    for (const d of ['D15', 'D35', 'D65', 'D90']) truthy(await p.$('#rm-days [data-day=' + d + ']'), d);
    const rm = await p.textContent('#roadmap'); for (const k of ['सरकार की ज़िम्मेदारियाँ', 'सिंथियॉन की ज़िम्मेदारियाँ', 'दीर्घकालिक दृष्टि']) truthy(rm.includes(k), 'Hindi roadmap: ' + k);
    truthy(await p.$('#rm-vision [data-prov=PLANNED]'), 'vision labelled planned'); await o.shot('roadmap-hi');
  });

  for (const vp of ['desktop1440', 'desktop1280', 'tablet1024', 'tablet768', 'mobile390']) {
    await T('models, pilot, FarmGraph and map fit the viewport, also in Hindi', vp, async (p, c, o) => {
      for (const lang of ['en', 'hi']) {
        if (lang === 'hi') await p.click('#lang-hi');
        for (const r of ['models', 'pilot', 'graph', 'map']) { await go(p, r); await p.waitForTimeout(200); const m = await overflow(p); truthy(m.sw <= m.iw + 1, lang + ' ' + r + ' overflow ' + m.sw + '>' + m.iw); }
      }
      await go(p, 'models'); await o.shot('models-' + vp); await go(p, 'graph'); await o.shot('graph-' + vp);
    });
  }
};
