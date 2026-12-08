/* Browser acceptance checks for the final-MVP features: FarmGraph workspace, role workspaces, guided demo, RAJ-NUTRI assistant.
 * Loaded by tests/browser.cjs, which supplies the harness helpers. Scope is the same as the caller (source-harness or live-deployment). */
'use strict';
module.exports = async function ({ T, eq, truthy, go, role, play }) {
  await T('FarmGraph workspace: geography to farm, 19 evidence nodes with source/time/access/deps/downstream, layers, search', 'desktop1280', async (p, c, o) => {
    await play(p, 'stale_soil'); await go(p, 'graph'); await p.waitForSelector('.leaflet-container');
    await p.selectOption('#fg-district', 'JAI'); await p.selectOption('#fg-block', 'JAI-B1'); await p.selectOption('#fg-farm', 'CASE-JAI-001');
    const keys = await p.$$eval('[data-fgnode]', e => e.map(x => x.dataset.fgnode)); eq(keys.length, 19, 'nineteen nodes'); eq(new Set(keys).size, 19, 'unique nodes');
    for (const k of keys) {
      await p.click('[data-fgnode=' + k + ']'); const t = await p.textContent('[data-fgdetail=' + k + ']');
      truthy(/Source|स्रोत/.test(t) && /Depends on|निर्भर/.test(t) && /Feeds|आगे/.test(t) && /Access|पहुँच/.test(t), 'node ' + k + ' detail incomplete');
    }
    await p.click('[data-fgnode=rule]'); truthy(/synthetic|काल्पनिक|placeholder|No approved/i.test(await p.textContent('main')), 'synthetic/placeholder notice');
    await p.fill('#fg-search', 'Bassi'); await p.waitForSelector('#fg-results [data-res]'); truthy((await p.$$('#fg-results [data-res]')).length > 0, 'search finds the pilot block');
    await p.click('#fg-results [data-res] >> nth=0'); truthy(await p.$('[data-crumb]'), 'breadcrumb shown after search'); await o.shot('farmgraph-jaipur');
  });

  await T('role workspaces are distinct and take permissions from the engine', 'desktop1280', async (p, c, o) => {
    const sig = {};
    for (const r of ['state', 'district', 'dealer', 'qc', 'research']) { await role(p, r); await go(p, 'work'); sig[r] = (await p.textContent('main')).replace(/\s+/g, ' ').slice(0, 400); truthy(await p.$('#wk-head'), r + ' head'); await o.shot('workspace-' + r); }
    eq(new Set(Object.values(sig)).size, 5, 'five distinct workspaces');
    await role(p, 'research'); await go(p, 'work'); truthy(/read only|केवल/i.test(await p.textContent('#wk-head')), 'research is read-only');
    await role(p, 'qc'); await go(p, 'work'); await p.fill('#wk-reason', 'visual defect'); await p.click('[data-lot="LOT-DAP-SIK-A"] [data-do=hold_lot]');
    eq(await p.evaluate(() => URV_APP.store.getState().lotStatus['LOT-DAP-SIK-A'].status), 'HELD', 'QC can hold from its own workspace');
    await role(p, 'dealer'); await go(p, 'work'); eq((await p.$$('[data-do=hold_lot]')).length, 0, 'dealer has no hold control');
  });

  await T('guided 8-minute demo runs end to end; scripted actions are labelled; reset restores state', 'desktop1280', async (p, c, o) => {
    await go(p, 'command'); await p.click('#ev-start-full'); eq(await p.textContent('#gd-step'), 'Step 1 of 11');
    for (let i = 1; i <= 11; i++) {
      const keys = await p.evaluate(() => [...document.querySelectorAll('[data-gd-act]')].map(e => e.dataset.gdAct));
      for (const k of keys) { await p.click('[data-gd-act="' + k + '"]'); await p.waitForTimeout(150); }
      if (i === 6) await o.shot('guide-allocation'); if (i < 11) await p.click('#gd-next');
    }
    const s = await p.evaluate(() => { const x = URV_APP.store.getState(); return { recv: Object.values(x.plans).some(q => !q.seed && q.districtId === 'SIK' && q.status === 'RECEIVED'), scripted: x.audit.filter(a => a.type === 'ACTION' && a.actor.scripted).length, human: x.audit.filter(a => a.type === 'ACTION' && !a.actor.scripted).length }; });
    truthy(s.recv, 'SIK plan delivered by the walkthrough'); truthy(s.scripted >= 8, 'scripted approvals recorded as scripted: ' + s.scripted); eq(s.human, 0, 'no scripted action is mislabelled as human');
    await p.click('#gd-reset'); await p.click('#dlgOk'); await p.waitForTimeout(300);
    eq(await p.evaluate(() => Object.values(URV_APP.store.getState().plans).filter(q => !q.seed && q.status === 'RECEIVED').length), 0, 'reset clears the run');
  });

  await T('RAJ-NUTRI assistant: answers come from state and change with it; dose abstains; voice needs consent', 'desktop1280', async (p, c, o) => {
    /* The static test server has no /api; the capabilities probe is answered with 'unavailable' (voice flows are covered by tests/voice-relay.test.cjs and evidence/oracle-voice-evidence.json). */
    await p.route('**/api/voice/capabilities', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"available":false}' }));
    await p.click('#as-fab');
    const ask = async q => { await p.fill('#as-input', q); await p.click('#as-send'); await p.waitForTimeout(150); return (await p.$$eval('.as-msg.bot', e => e.map(x => x.innerText))).pop(); };
    const a1 = await ask('सीकर में डीएपी का कितना स्टॉक है?'); truthy(/सीकर/.test(a1) && /\d/.test(a1), 'hindi stock answer: ' + a1.slice(0, 80));
    await play(p, 'demand_surge'); if (!(await p.isVisible('#as-input'))) await p.click('#as-fab'); await p.waitForSelector('#as-input', { state: 'visible' });
    const a2 = await ask('Sikar DAP stock kitna hai'); truthy(/\d/.test(a2), 'hinglish answer'); truthy(a2 !== a1, 'answer reflects the new state, not a canned string');
    const a3 = await ask('Which districts need immediate redistribution?'); truthy(a3.length > 20, 'english redistribution answer');
    const a4 = await ask('कितना डालूँ'); truthy(/(मात्रा|नहीं|dose|cannot)/i.test(a4), 'dose question abstains: ' + a4.slice(0, 80));
    await p.click('.as-voice summary'); await p.click('#as-rec'); truthy(/consent|सहमति|अनुमति/i.test(await p.textContent('#as-vstatus')), 'recording is blocked without consent');
  });

  for (const vp of ['desktop1440', 'desktop1280', 'tablet1024', 'tablet768', 'mobile390']) {
    await T('workspaces, FarmGraph and guide panel fit the viewport', vp, async (p, c, o) => {
      for (const r of ['state', 'district', 'dealer', 'qc', 'research']) {
        await role(p, r); await go(p, 'work'); const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        truthy(m.sw <= m.iw + 1, 'work/' + r + ' overflow ' + m.sw + '>' + m.iw);
      }
      await role(p, 'all'); await go(p, 'graph'); await p.waitForSelector('[data-fgnode]'); const g = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      truthy(g.sw <= g.iw + 1, 'graph overflow ' + g.sw + '>' + g.iw);
      await go(p, 'command'); await p.click('#ev-start-full'); await p.waitForSelector('#gd-panel'); await p.waitForTimeout(150);
      const b = await p.evaluate(() => { const r = document.querySelector('#gd-panel').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth }; });
      truthy(b.l >= 0 && b.r <= b.iw + 1 && b.t >= 0 && b.b <= b.ih + 1, 'guide panel inside viewport ' + JSON.stringify(b)); truthy(b.sw <= b.iw + 1, 'no horizontal overflow with guide open'); await o.shot('guide-' + vp);
    });
  }
};

