/* Models & governance, Nutrient Discovery Lab, and the Jaipur-first pilot. All benchmark numbers are SYNTHETIC. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, L = g.URV.legacy;
const { h, svg, nf, nf0, badge, tile, panel, table } = U;

function psi(a, b, bins = 5) {
  const lo = Math.min(...a, ...b), hi = Math.max(...a, ...b), w = (hi - lo) / bins || 1, cnt = xs => { const c = Array(bins).fill(0); xs.forEach(x => c[Math.min(bins - 1, Math.floor((x - lo) / w))]++); return c.map(v => Math.max(v, 0.5) / xs.length); };
  const pa = cnt(a), pb = cnt(b); return pa.reduce((s, p, i) => s + (pb[i] - p) * Math.log(pb[i] / p), 0);
}

/** FlowOpt, drawn from the real plans: how much each donor warehouse gives, how much it keeps as protected reserve, and what is still unserved. */
function flowLegs(ctx) {
  const st = ctx.state(), hi = ctx.lang === 'hi', E = g.URV.engine, P = g.URV.parts, plan = Object.values(st.plans).filter(p => !p.seed && p.status !== 'SUPERSEDED').pop();
  if (!plan) return h('p', { class: 'empty', id: 'flow-legs' }, hi ? 'अभी कोई योजना नहीं। जब कोई जिला लक्ष्य कवर से नीचे जाता है तब FlowOpt स्टॉक की स्रोत-वार योजना बनाता है (काल्पनिक माँग-उछाल परिदृश्य चलाकर देखें)।' : 'No plan yet. FlowOpt builds a donor-by-donor plan when a district falls below target cover (run the demand-surge scenario to see one).');
  const max = Math.max(plan.need || plan.qty || 1, 1);
  return h('div', { id: 'flow-legs', class: 'flowlegs' }, h('p', { class: 'meta' }, plan.id + ' · ' + P.distName(ctx, plan.districtId) + ' · ' + plan.grade + ' · ' + (hi ? 'आवश्यकता ' : 'need ') + nf0(plan.need || 0) + ' t · ' + (hi ? 'पूरा किया ' : 'covered ') + nf0(plan.qty) + ' t'),
    h('ul', { class: 'fl-bars' }, plan.legs.map(l => h('li', {}, h('span', { class: 'fl-nm' }, P.nodeName(ctx, l.from)), h('span', { class: 'fl-b', role: 'img', 'aria-label': nf0(l.q) + ' t' }, h('i', { style: 'width:' + Math.max(4, Math.round(100 * l.q / max)) + '%' })), h('span', { class: 'fl-v' }, nf0(l.q) + ' t · ' + (hi ? 'भंडार बचा ' : 'reserve kept ') + nf0(Math.round(E.dem(st, E.distOf(l.from), plan.grade).mid / 14 * E.CONST.RESERVE_DAYS)) + ' t')))),
    plan.unserved > 0 ? h('p', { class: 'status warn', role: 'status' }, (hi ? 'अपूर्ण: ' : 'Unserved: ') + nf0(plan.unserved) + ' t. ' + (hi ? 'भंडार तोड़कर नहीं दिया गया।' : 'Reserves were not broken to cover it.')) : null,
    h('p', { class: 'hint' }, hi ? 'वर्गीकरण: नियतात्मक नियम और गणितीय अनुकूलन (उत्पादन ML नहीं)। संख्याएँ काल्पनिक डेटा से निकली हैं।' : 'Classification: deterministic rules and mathematical optimisation (not production ML). Numbers come from synthetic data.'));
}
function benchChart(ctx, b) {
  const all = [...b.actual, ...b.pred, ...b.baseline, ...b.low, ...b.high], max = Math.max(...all) * 1.08, x = i => 30 + i * 440 / 25, y = v => 155 - v / max * 140, pts = a => a.map((v, i) => x(i) + ',' + y(v)).join(' ');
  return svg('svg', { viewBox: '0 0 500 180', class: 'chart', role: 'img', 'aria-label': ctx.t('mod.chart.aria') }, svg('title', {}, ctx.t('mod.chart.aria')),
    svg('polygon', { points: pts(b.high) + ' ' + pts(b.low).split(' ').reverse().join(' '), class: 'band' }), svg('polyline', { points: pts(b.baseline), class: 'bl' }), svg('polyline', { points: pts(b.pred), class: 'pr' }), svg('polyline', { points: pts(b.actual), class: 'ac' }),
    svg('text', { x: 30, y: 172, class: 'axis' }, 'W131'), svg('text', { x: 440, y: 172, class: 'axis' }, 'W156'));
}
const HR = { 'DemandCast OLS benchmark': 'DemandCast OLS बेंचमार्क', 'Seasonal baseline (approved extracts)': 'मौसमी आधार (स्वीकृत निष्कर्ष)', 'LightGBM quantile candidate': 'LightGBM क्वांटाइल उम्मीदवार', 'UrvaraRX approved rule set': 'UrvaraRX स्वीकृत नियम समूह', 'synthetic-v1': 'काल्पनिक-v1', 'planned': 'योजनाबद्ध', 'placeholder': 'स्थानधारक', 'proposed': 'प्रस्तावित', 'v1-deterministic': 'v1-निर्धारक' };
const trH = (ctx, x) => (ctx.lang === 'hi' && HR[x]) || x;
V.models = function (ctx) {
  const t = ctx.t, b = L.benchmark(), rows = L.sampleSeries(), tr = rows.slice(0, 104), te = rows.slice(130);
  const drift = [['area', 1], ['rain', 2], ['book', 3]].map(([k, i]) => [k, psi(tr.filter(r => !r.censored).map(r => r.features[i]), te.map(r => r.features[i]))]);
  const reg = [['DemandCast OLS benchmark', 'synthetic-v1', 'DEMO_ONLY', 'tests/legacy-checks.test.cjs'], ['Seasonal baseline (approved extracts)', 'planned', 'NOT_STARTED', '—'], ['LightGBM quantile candidate', 'planned', 'NOT_STARTED', '—'], ['UrvaraRX approved rule set', 'placeholder', 'NO_APPROVED_RULE', '—'], ['FlowOpt', 'v1-deterministic', 'SYNTHETIC_TESTED', 'tests/engine.test.cjs'], ['RAJ-NUTRI Qwen3-1.7B + RAG/tools', 'proposed', 'NOT_TRAINED', '—']];
  const plan = ['mod.plan.1', 'mod.plan.2', 'mod.plan.3', 'mod.plan.4', 'mod.plan.5', 'mod.plan.6'];
  const bl = { a: 1, n: 60, p: 40, k: 20 }, inp = k => h('input', { type: 'number', id: 'bl-' + k, value: bl[k], step: 1, min: 0, oninput: () => calc() }), out = h('p', { id: 'bl-out', class: 'status', role: 'status' });
  const calc = () => { if (!document.getElementById('bl-a')) return; const v = id => +document.getElementById('bl-' + id).value, r = L.blend(v('a'), v('n'), v('p'), v('k'), false); out.textContent = r.ok ? t('mod.blend.ok', { dap: nf(r.dap, 1), urea: nf(r.urea, 1), mop: nf(r.mop, 1) }) : t('mod.blend.abstain'); out.className = 'status ' + (r.ok ? '' : 'warn'); };
  setTimeout(calc, 0);
  const trialTa = h('textarea', { id: 'trial-in', rows: 7, spellcheck: 'false' }, 'B1,2400,2450\nB2,2200,2310\nB3,2500,2480\nB4,2300,2370\nB5,2600,2640\nB6,2100,2150'), trialOut = h('p', { id: 'trial-out', class: 'status', role: 'status' });
  const runTrial = () => { const r = L.analyze(trialTa.value); if (r.error) { trialOut.textContent = t('lab.invalid'); trialOut.className = 'status bad'; return; } trialOut.textContent = t('lab.result', { n: r.n, m: nf(r.mean, 1), se: nf(r.se, 1), p: r.positive }); trialOut.className = 'status'; };
  const EN = g.URV.enginesUI;
  return h('div', { class: 'cols one' },
    EN ? EN.panel(ctx) : null,
    panel(t('mod.bench.title'), h('div', {}, h('p', { class: 'status warn' }, t('mod.bench.warn')),
      h('div', { class: 'tiles' }, tile(t('mod.train'), b.train, t('mod.excluded', { n: b.excluded })), tile(t('mod.cal'), b.cal), tile(t('mod.test'), b.test), tile(t('mod.wape.base'), nf(b.baselineWape, 2) + '%', t('mod.synth')), tile(t('mod.wape.model'), nf(b.modelWape, 2) + '%', t('mod.synth')), tile(t('mod.cov'), nf(b.p90, 1) + '%', t('mod.cov.sub'))),
      h('figure', { class: 'figure' }, benchChart(ctx, b), h('figcaption', { class: 'legend' }, h('span', { class: 'lg actual' }, t('mod.leg.actual')), h('span', { class: 'lg pred' }, t('mod.leg.pred')), h('span', { class: 'lg base' }, t('mod.leg.base')), h('span', { class: 'lg band' }, t('mod.leg.band'))),
        h('p', { class: 'hint' }, t('mod.bench.caveat'))),
      h('h3', {}, t('mod.drift')), table([{ label: t('mod.feature') }, { label: 'PSI', num: true }], drift.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', { class: 'num' }, nf(v, 3)))), { dense: true, caption: t('mod.drift') }), h('p', { class: 'hint' }, t('mod.drift.note'))), { id: 'bench' }),
    panel(t('mod.plan.title'), h('ol', { class: 'plan-list' }, plan.map(k => h('li', {}, t(k)))), { id: 'prodplan' }),
    panel(t('mod.registry'), table([{ label: t('col.component') }, { label: t('col.version') }, { label: t('col.status') }, { label: t('col.evidence') }], reg.map(r => h('tr', {}, h('th', { scope: 'row' }, trH(ctx, r[0])), h('td', {}, trH(ctx, r[1])), h('td', {}, badge(t('reg.' + r[2]), r[2] === 'SYNTHETIC_TESTED' ? 'ok' : r[2] === 'DEMO_ONLY' ? 'warn' : '')), h('td', {}, r[3]))), { dense: true, caption: t('mod.registry') }), { id: 'registry' }),
    panel(t('mod.rx.title'), h('div', {}, h('p', { class: 'status warn' }, t('mod.rx.warn')), h('div', { class: 'row' }, U.field(t('mod.rx.area'), inp('a')), U.field('N kg/ha', inp('n')), U.field('P₂O₅ kg/ha', inp('p')), U.field('K₂O kg/ha', inp('k'))), out, h('p', { class: 'hint' }, t('mod.rx.note'))), { id: 'rx' }),
    panel(t('mod.flow.title'), h('div', {}, flowLegs(ctx), h('ul', {}, ['mod.flow.1', 'mod.flow.2', 'mod.flow.3', 'mod.flow.4', 'mod.flow.5'].map(k => h('li', {}, t(k))))), { id: 'flowopt' }),
    panel(t('mod.nutri.title'), h('ul', {}, ['mod.nutri.1', 'mod.nutri.2', 'mod.nutri.3'].map(k => h('li', {}, t(k)))), { id: 'nutri' }),
    panel(t('lab.title'), h('div', {}, h('p', { class: 'status warn' }, t('lab.warn')), U.field(t('lab.input'), trialTa), h('button', { class: 'btn', id: 'trial-go', onclick: runTrial }, t('lab.run')), trialOut), { id: 'lab' }),
    panel(t('mod.gov.title'), h('ul', {}, ['mod.gov.1', 'mod.gov.2', 'mod.gov.3'].map(k => h('li', {}, t(k)))), { id: 'gov' }));
};

V.pilot = function (ctx) {
  const t = ctx.t, gates = [['D15', 'pilot.g15'], ['D35', 'pilot.g35'], ['D65', 'pilot.g65'], ['D90', 'pilot.g90']], th = [['pilot.th.1'], ['pilot.th.2'], ['pilot.th.3'], ['pilot.th.4'], ['pilot.th.5'], ['pilot.th.6'], ['pilot.th.7']];
  const clusters = [['Rojda / Jalsu', 'रोजड़ा / जालसू'], ['Bagrana / Bassi', 'बगराना / बस्सी'], ['Tankarda / Chomu', 'टांकरड़ा / चौमूं']];
  return h('div', { class: 'cols one' },
    h('p', { class: 'status warn' }, t('pilot.warn')),
    h('div', { class: 'tiles' }, tile(t('pilot.ask'), '₹79.50 ' + t('pilot.lakh'), t('pilot.days')), tile(t('pilot.cases'), t('pilot.upto', { n: 300 }), t('pilot.consent')), tile(t('pilot.sites'), 3, t('pilot.jaipur'))),
    panel(t('pilot.clusters'), table([{ label: t('col.cluster') }, { label: t('col.cases') }, { label: t('col.status') }], clusters.map(c => h('tr', {}, h('th', { scope: 'row' }, ctx.lang === 'hi' ? c[1] : c[0]), h('td', {}, t('pilot.upto', { n: 100 })), h('td', {}, badge(t('pilot.proposed'), 'warn')))), { dense: true, caption: t('pilot.clusters') }), { id: 'clusters' }),
    panel(t('pilot.gates'), table([{ label: t('col.gate') }, { label: t('col.evidence') }, { label: t('col.status') }], gates.map(([k, key]) => h('tr', { 'data-gate': k }, h('th', { scope: 'row' }, k), h('td', {}, t(key)), h('td', {}, badge(t('pilot.notstarted'))))), { dense: true, caption: t('pilot.gates') }), { id: 'gates' }),
    panel(t('pilot.thresholds'), h('div', {}, h('ul', {}, th.map(([k]) => h('li', {}, t(k)))), h('p', { class: 'hint' }, t('pilot.th.note'))), { id: 'thresholds' }),
    g.URV.enginesUI ? g.URV.enginesUI.roadmap(ctx) : null);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
