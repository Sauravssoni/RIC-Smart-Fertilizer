/* Existing infrastructure and integration intelligence. Eight rails, each clickable. The "representative envelope" is a REAL run of the
 * simulation engine's own ingestion pipeline on a copy of the current state: nothing changes until the visitor explicitly sends it.
 * Existing systems remain authoritative; no rail is claimed as live. */
(function (g) {
'use strict';
const URV = g.URV, V = URV.views = URV.views || {}, U = URV.ui, { h, panel, badge } = U, E = URV.engine, A = URV.adapters, D = URV.railsData, PV = URV.prov;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const STEP = {
  VALIDATION: ['Schema and unit validation', 'संरचना और इकाई सत्यापन'], DEDUPLICATION: ['Duplicate check', 'दोहराव जाँच'], FRESHNESS: ['Freshness against the source SLA', 'स्रोत की समय-सीमा के अनुसार ताज़गी'],
  ORDERING: ['Ordering check', 'क्रम जाँच'], FARMGRAPH_JOIN: ['Joined into FarmGraph', 'फार्मग्राफ में जोड़ा गया'], NUTRIENT_RECOMPUTE: ['Nutrient requirement recomputed', 'पोषक आवश्यकता पुनः गणना'],
  DEMAND_RECOMPUTE: ['Demand forecast recomputed', 'माँग पूर्वानुमान पुनः गणना'], FLOWOPT_EVALUATED: ['Allocation need evaluated', 'आवंटन आवश्यकता का मूल्यांकन'], TASKS_OPENED: ['Officer tasks opened', 'अधिकारी कार्य खोले गए'],
};
const NODE = { demand: ['Demand', 'माँग'], lot: ['Lot', 'लॉट'], receipt: ['Receipt', 'प्राप्ति'], soil: ['Soil evidence', 'मृदा साक्ष्य'], rule: ['Rule', 'नियम'], plot: ['Plot', 'प्लॉट'], weather: ['Weather', 'मौसम'] };

/** Run the real ingestion pipeline on a copy of the state. Pure: the shared state is untouched. */
function preview(state, rail, payload) {
  const env = A.makeEnvelope({ id: 'ENV-PREVIEW-' + rail.id, sourceId: rail.id, kind: rail.kind, payload, asOfMin: state.simMin - 1, replay: 'manual' });
  const out = E.reduce(state, { type: 'ENVELOPE', envelope: env, seq: state.audit.length }), rec = out.envelopes[out.envelopes.length - 1];
  return { env, rec, after: out };
}
function freshness(ctx, st, rail) {
  const f = st.freshness && st.freshness[rail.id] && st.freshness[rail.id][rail.kind], sla = A.SOURCES[rail.id].kinds[rail.kind];
  if (!f) return { k: 'none', text: L(ctx, ['No accepted record yet', 'अभी तक कोई स्वीकृत रिकॉर्ड नहीं']), sla };
  const age = Math.floor((st.simMin - f.asOfMin) / 60), ok = age <= sla;
  return { k: ok ? 'fresh' : 'stale', text: L(ctx, [age + ' h old · limit ' + sla + ' h', age + ' घंटे पुराना · सीमा ' + sla + ' घंटे']), sla };
}
function stepText(ctx, s) {
  const nm = L(ctx, STEP[s.step] || [s.step, s.step]);
  if (s.step === 'VALIDATION') return nm + ' — ' + (s.result === 'VALID' ? L(ctx, ['valid', 'मान्य']) : L(ctx, ['rejected: ', 'अस्वीकृत: ']) + (s.errors || []).join(', '));
  if (s.step === 'FRESHNESS') return nm + ' — ' + (s.result === 'FRESH' ? L(ctx, ['fresh', 'ताज़ा']) : L(ctx, ['stale', 'पुराना'])) + ' (' + s.ageH + ' h / ' + s.slaH + ' h)';
  if (s.step === 'FARMGRAPH_JOIN') return nm + (s.nodes && s.nodes.length ? ' → ' + s.nodes.map(n => L(ctx, NODE[n] || [n, n])).join(', ') : ' — ' + L(ctx, ['reference only', 'केवल संदर्भ']));
  if (s.step === 'DEMAND_RECOMPUTE') return nm + ' — P50 ' + U.nf0(s.p50Before) + ' → ' + U.nf0(s.p50After) + ' t · P90 ' + U.nf0(s.p90Before) + ' → ' + U.nf0(s.p90After) + ' t';
  if (s.step === 'NUTRIENT_RECOMPUTE') return nm + ' — ' + s.caseId + (s.ok ? ' · ' + s.dapKgPerHa + ' kg/ha' : ' · ' + L(ctx, ['not computable', 'गणना संभव नहीं']));
  if (s.step === 'FLOWOPT_EVALUATED') return nm + ' — ' + L(ctx, ['need ', 'आवश्यकता ']) + U.nf0(s.need) + ' t';
  if (s.step === 'TASKS_OPENED') return nm + ' — ' + (s.tasks || []).length;
  return nm + (s.result ? ' — ' + s.result : '');
}
function pipelineList(ctx, rec) {
  const seen = new Set(), rows = (rec.pipeline || []).filter(s => { const k = s.step === 'NUTRIENT_RECOMPUTE' ? s.step + s.caseId : s.step; if (seen.has(k)) return false; seen.add(k); return true; });
  return h('ol', { class: 'rl-pipe' }, rows.map(s => h('li', { class: s.result === 'INVALID' || s.result === 'STALE' ? 'bad' : '' }, stepText(ctx, s))));
}

function card(ctx, st, rail, sel) {
  const src = A.SOURCES[rail.id], fr = freshness(ctx, st, rail), on = rail.id === sel;
  return h('button', { class: 'rl-card' + (on ? ' on' : ''), 'data-rail': rail.id, 'aria-pressed': String(on), onclick: () => ctx.selectMany({ rail: rail.id }) },
    h('strong', {}, L(ctx, rail.n)), h('small', {}, ctx.lang === 'hi' ? src.hi : src.name),
    h('span', { class: 'rl-chips' }, PV.chip(ctx, 'SYNTH'), PV.chip(ctx, 'PROPOSED')),
    h('span', { class: 'rl-fr ' + fr.k }, fr.text));
}
function chain(ctx, rail) {
  const en = rail.down.slice(0, 2).map(d => d[1][0]).join(' · '), hi = rail.down.slice(0, 2).map(d => d[1][1]).join(' · ');
  const steps = [[['Already exists', 'पहले से मौजूद'], rail.does], [['Evidence URVARA needs', 'URVARA को क्या साक्ष्य चाहिए'], rail.needs], [['What URVARA derives', 'URVARA क्या निकालती है'], rail.derives], [['Operational outcome', 'संचालन में परिणाम'], [en, hi]]];
  return h('ol', { class: 'rl-chain', id: 'rail-chain', 'aria-label': L(ctx, ['From the existing system to an operational outcome', 'मौजूदा प्रणाली से संचालन के परिणाम तक']) }, steps.map(([t, b], i) => h('li', { 'data-chain': i }, h('b', {}, L(ctx, t)), h('span', {}, L(ctx, b)))));
}
const hub = ctx => h('div', { class: 'rl-hub', id: 'rail-hub' }, h('strong', {}, 'URVARA'), h('small', {}, L(ctx, ['forecast and coordination layer', 'पूर्वानुमान और समन्वय परत'])), h('em', {}, L(ctx, ['8 systems · none connected', '8 प्रणालियाँ · कोई जुड़ी नहीं'])));
function detail(ctx, st, rail) {
  const src = A.SOURCES[rail.id], payload = rail.sample(st, E), pv = preview(st, rail, payload), bad = D.defective(rail, payload), pb = preview(st, rail, bad), fr = freshness(ctx, st, rail);
  const sec = (title, body) => h('div', { class: 'rl-sec' }, h('h4', {}, L(ctx, title)), body);
  const fields = Object.keys(payload).join(', '), accepted = pv.rec.status === 'ACCEPTED';
  const env = pv.env, kv = [['sourceId', env.sourceId], ['kind', env.kind], ['entityId', env.entityId], ['asOf', U.fmtMin(env.asOfMin, ctx.lang)], ['synthetic', 'true'], ['connection', env.connection], ['dedupKey', env.dedupKey], ['payloadHash', env.payloadHash.slice(0, 16) + '…']];
  return h('div', { class: 'rl-detail', id: 'rail-detail', 'data-rail-detail': rail.id },
    h('div', { class: 'rl-head' }, h('h3', {}, L(ctx, rail.n)), PV.chip(ctx, 'SYNTH', L(ctx, ['sandbox fixtures', 'सैंडबॉक्स फ़िक्स्चर'])), PV.chip(ctx, 'PROPOSED', L(ctx, ['not connected', 'जुड़ा नहीं']))),
    h('p', { class: 'rl-auth-note' }, L(ctx, ['The existing system stays authoritative. URVARA only reads, validates and derives; it never writes back.', 'मौजूदा प्रणाली ही अधिकृत रहती है। उर्वरक योजना बुद्धिमत्ता प्रणाली केवल पढ़ती, सत्यापित करती और निष्कर्ष निकालती है; वापस नहीं लिखती।'])),
    chain(ctx, rail),
    h('details', { class: 'rl-tech', id: 'rail-tech' }, h('summary', {}, L(ctx, ['Contract, authorisation and integration status', 'अनुबंध, अनुमति और एकीकरण स्थिति'])),
    h('div', { class: 'rl-grid2' },
      sec(['1 · What it already does', '1 · यह पहले से क्या करता है'], h('p', {}, L(ctx, rail.does))),
      sec(['2 · Data URVARA requires', '2 · उर्वरक योजना बुद्धिमत्ता प्रणाली को कौन-सा डेटा चाहिए'], h('p', {}, L(ctx, rail.needs))),
      sec(['3 · How this MVP represents the contract', '3 · यह MVP अनुबंध को कैसे दर्शाता है'], h('p', {}, L(ctx, ['Kind ', 'प्रकार ']), h('code', {}, rail.kind), L(ctx, [' · freshness limit ', ' · ताज़गी सीमा ']) + A.SOURCES[rail.id].kinds[rail.kind] + ' h · ' + L(ctx, ['fields: ', 'फ़ील्ड: ']) + fields + '. ' + L(ctx, ['This is our assumed schema, not a published government contract.', 'यह हमारा माना हुआ ढाँचा है, प्रकाशित सरकारी अनुबंध नहीं।']))),
      sec(['4 · Intelligence URVARA derives', '4 · उर्वरक योजना बुद्धिमत्ता प्रणाली क्या निष्कर्ष निकालती है'], h('p', {}, L(ctx, rail.derives))),
      sec(['5 · Downstream workflows', '5 · प्रभावित कार्यप्रवाह'], h('ul', { class: 'rl-links' }, rail.down.map(([route, lab]) => h('li', {}, h('button', { class: 'link', 'data-rail-go': route, onclick: () => ctx.goAny(route) }, L(ctx, lab)))))),
      sec(['6 · Authorisation production needs', '6 · उत्पादन के लिए आवश्यक अनुमति'], h('p', {}, L(ctx, rail.auth))),
      sec(['7 · Integration status', '7 · एकीकरण स्थिति'], h('p', {}, h('strong', {}, L(ctx, ['Simulated adapter · NOT CONNECTED. ', 'सिमुलेटेड अनुकूलक · जुड़ा नहीं। '])), L(ctx, ['Access in production: ', 'उत्पादन में पहुँच: ']) + (src.access === 'RESTRICTED' ? L(ctx, ['restricted', 'प्रतिबंधित']) : L(ctx, ['public or restricted, to be verified', 'सार्वजनिक या प्रतिबंधित, सत्यापित किया जाना है'])) + '. ' + L(ctx, ['Freshness here: ', 'यहाँ ताज़गी: ']) + fr.text + '.')))),
    h('div', { class: 'rl-env' }, h('h4', {}, L(ctx, ['Representative synthetic envelope', 'प्रतिनिधि काल्पनिक डेटा लिफ़ाफ़ा'])),
      h('p', { class: 'hint' }, L(ctx, ['Computed now by the simulation\'s own ingestion pipeline on a copy of the current state. Nothing has changed.', 'सिमुलेशन की अपनी इनजेशन पाइपलाइन द्वारा वर्तमान स्थिति की प्रति पर अभी गणना की गई। कुछ भी बदला नहीं है।'])),
      h('details', { class: 'rl-adapter', id: 'rail-adapter' }, h('summary', {}, L(ctx, ['Inspect the synthetic adapter record', 'काल्पनिक अनुकूलक रिकॉर्ड देखें'])), h('div', { class: 'rl-envrow' },
        h('dl', { class: 'rl-kv' }, kv.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))])),
        h('pre', { class: 'rl-json', tabindex: '0', 'aria-label': 'payload' }, JSON.stringify(payload, null, 2)))),
      h('p', {}, badge(accepted ? L(ctx, ['Validation: accepted', 'सत्यापन: स्वीकृत']) : L(ctx, ['Validation: ' + pv.rec.status, 'सत्यापन: ' + pv.rec.status]), accepted ? 'ok' : 'bad'), ' ', L(ctx, ['What the pipeline does with it:', 'पाइपलाइन इसके साथ क्या करती है:'])), pipelineList(ctx, pv.rec),
      h('div', { class: 'row' },
        h('button', { class: 'btn', id: 'rail-send', onclick: () => { ctx.injectEnvelope(rail.id, rail.kind, payload, 0); ctx.goAny('activity'); } }, L(ctx, ['Send this synthetic envelope into the simulation', 'यह काल्पनिक लिफ़ाफ़ा सिमुलेशन में भेजें'])),
        h('button', { class: 'btn sec', id: 'rail-defect', onclick: () => { ctx.selectMany({ railBad: !ctx.sel.railBad }); } }, ctx.sel.railBad ? L(ctx, ['Hide the defective example', 'दोषपूर्ण उदाहरण छिपाएँ']) : L(ctx, ['Show how a defective record is handled', 'दोषपूर्ण रिकॉर्ड का निपटान देखें']))),
      ctx.sel.railBad ? h('div', { class: 'rl-bad', id: 'rail-bad' }, h('p', {}, badge(L(ctx, ['Quarantined', 'क्वारंटीन']), 'bad'), ' ', (pb.rec.errors || []).join(', ')), h('pre', { class: 'rl-json' }, JSON.stringify(bad, null, 2)), h('p', { class: 'hint' }, L(ctx, ['A rejected record never reaches the forecast or FarmGraph; it raises an anomaly for a person to review.', 'अस्वीकृत रिकॉर्ड कभी पूर्वानुमान या फार्मग्राफ तक नहीं पहुँचता; यह समीक्षा के लिए विसंगति दर्ज करता है।']))) : null));
}

V.rails = function (ctx) {
  const st = ctx.state(), sel = ctx.sel.rail && D.byId(ctx.sel.rail) ? ctx.sel.rail : D.RAILS[0].id, rail = D.byId(sel);
  return h('div', { class: 'rails' },
    panel(L(ctx, ['Rajasthan already has the foundations', 'राजस्थान के पास नींव पहले से है']), h('div', {},
      h('p', {}, L(ctx, ['RAJ-URVARA AI is a proposed intelligence layer. It connects evidence that already exists in departmental systems; those systems stay authoritative and are never replaced or written to.', 'RAJ-URVARA AI एक प्रस्तावित बुद्धिमत्ता परत है। यह विभागीय प्रणालियों में पहले से मौजूद साक्ष्य को जोड़ती है; वे प्रणालियाँ ही अधिकृत रहती हैं और उन्हें बदला या उनमें लिखा नहीं जाता।'])),
      h('p', { class: 'hint' }, L(ctx, ['Descriptions are our understanding from public material and are to be confirmed with each owning department. No rail below is connected.', 'विवरण सार्वजनिक सामग्री पर हमारी समझ हैं और हर स्वामी विभाग से पुष्टि होनी हैं। नीचे कोई भी रेल जुड़ी हुई नहीं है।'])), PV.legend(ctx)), { id: 'rails-intro' }),
    h('div', { class: 'rl-cards', id: 'rails-grid', role: 'group', 'aria-label': L(ctx, ['Eight existing systems', 'आठ मौजूदा प्रणालियाँ']) }, (c => [...c.slice(0, 4), hub(ctx), ...c.slice(4)])(D.RAILS.map(r => card(ctx, st, r, sel)))),
    detail(ctx, st, rail));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
