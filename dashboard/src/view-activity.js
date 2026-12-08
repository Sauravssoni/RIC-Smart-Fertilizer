/* Intelligence activity: automation made visible. Everything shown is read from the event-sourced state (audit rows and the ingestion
 * pipeline recorded on each envelope), so it changes only when the simulation changes. Automatic work and human-authorised work are
 * kept in separate lanes; scripted evaluator approvals are labelled as simulation. */
(function (g) {
'use strict';
const URV = g.URV, V = URV.views = URV.views || {}, U = URV.ui, { h, panel, badge, nf0 } = U, E = URV.engine, A = URV.adapters, P = URV.parts, PV = URV.prov;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const AUTO = [['Source validation and unit checks', 'स्रोत सत्यापन और इकाई जाँच'], ['Evidence relationships (FarmGraph joins)', 'साक्ष्य संबंध (फार्मग्राफ जुड़ाव)'], ['Forecast updates and uncertainty bands', 'पूर्वानुमान अद्यतन और अनिश्चितता सीमाएँ'], ['Risk detection', 'जोखिम की पहचान'], ['Allocation recommendations', 'आवंटन अनुशंसाएँ'], ['Exception identification', 'अपवाद की पहचान'], ['Task creation for the right role', 'सही भूमिका के लिए कार्य निर्माण']];
const HUMAN = [['Consequential allocation approvals', 'महत्वपूर्ण आवंटन अनुमोदन'], ['Quality clearance of a lot', 'लॉट की गुणवत्ता मंज़ूरी'], ['Dispatch authorisation', 'प्रेषण अधिकृत करना'], ['Official agronomic decisions', 'आधिकारिक कृषि-वैज्ञानिक निर्णय'], ['Departmental exceptions', 'विभागीय अपवाद']];
const KIND_WHY = {
  SALES_VELOCITY: ['sales velocity changed', 'बिक्री की गति बदली'], BOOKINGS: ['new bookings arrived', 'नई बुकिंग आईं'], RAINFALL_FORECAST: ['rainfall outlook changed', 'वर्षा पूर्वानुमान बदला'],
  CROP_SOWN_AREA: ['newly sown area reported', 'नया बोया गया क्षेत्र दर्ज हुआ'], SOIL_RECORD: ['a soil record arrived', 'मृदा रिकॉर्ड आया'], STOCK_COUNT: ['a stock count arrived', 'स्टॉक गणना आई'],
  TRANSIT_STATUS: ['a transit status arrived', 'परिवहन स्थिति आई'], LOT_RESULT: ['a laboratory result arrived', 'प्रयोगशाला परिणाम आया'], SERVICE_REQUEST: ['farmer service requests arrived', 'किसान सेवा अनुरोध आए'], CROP_STATS: ['crop statistics arrived', 'फसल सांख्यिकी आई'], GEO_REF: ['a geography reference arrived', 'भौगोलिक संदर्भ आया'],
};
const stepOf = (rec, name) => (rec.pipeline || []).filter(s => s.step === name);
const srcName = (ctx, id) => { const s = A.SOURCES[id]; return s ? (ctx.lang === 'hi' ? s.hi : s.name) : id; };
const dName = (ctx, st, d) => (d && st.districts[d] ? (ctx.lang === 'hi' ? st.districts[d].hi : st.districts[d].name) : '—');

/** What an envelope changed, read from its recorded pipeline. */
function effect(ctx, st, rec) {
  const dm = stepOf(rec, 'DEMAND_RECOMPUTE')[0], fo = stepOf(rec, 'FLOWOPT_EVALUATED')[0], tk = stepOf(rec, 'TASKS_OPENED')[0], fg = stepOf(rec, 'FARMGRAPH_JOIN')[0];
  const tasks = tk ? tk.tasks.map(id => st.tasks[id]).filter(Boolean) : [], roles = Array.from(new Set(tasks.map(t => t.ownerRole)));
  return { dm, fo, fg, tasks, roles, plans: fo && fo.plans ? fo.plans : 0 };
}
function chain(ctx, st, rec) {
  const fx = effect(ctx, st, rec), acc = rec.status === 'ACCEPTED', dup = rec.status === 'DUPLICATE_SUPPRESSED', val = stepOf(rec, 'VALIDATION')[0];
  const dist = fx.dm ? dName(ctx, st, fx.dm.districtId) : '';
  const S = (ok, a, b) => ({ ok, text: L(ctx, [a, b]) });
  const rows = [
    ['Source event', 'स्रोत घटना', S(true, srcName(ctx, rec.sourceId) + ' · ' + rec.kind + ' · ' + U.fmtMin(rec.asOfMin, 'en'), srcName(ctx, rec.sourceId) + ' · ' + rec.kind + ' · ' + U.fmtMin(rec.asOfMin, 'hi'))],
    ['Source validation', 'स्रोत सत्यापन', val && val.result === 'VALID' ? S(true, 'Schema and units valid', 'संरचना और इकाइयाँ मान्य') : S(false, 'Rejected: ' + ((rec.errors || []).join(', ') || rec.reason), 'अस्वीकृत: ' + ((rec.errors || []).join(', ') || rec.reason))],
    ['Duplicate detection', 'दोहराव की पहचान', dup ? S(false, 'Duplicate of ' + rec.duplicateOf + ' — suppressed', rec.duplicateOf + ' का दोहराव — रोका गया') : rec.reason === 'CONFLICT' ? S(false, 'Conflicts with ' + rec.conflictsWith + ' — quarantined', rec.conflictsWith + ' से टकराव — क्वारंटीन') : S(true, 'No duplicate found', 'कोई दोहराव नहीं मिला')],
    ['FarmGraph update', 'फार्मग्राफ अद्यतन', acc && fx.fg ? S(true, 'Joined at ' + (fx.fg.nodes.join(', ') || 'reference only') + (fx.fg.districtId ? ' · ' + dist : ''), 'यहाँ जुड़ा: ' + (fx.fg.nodes.join(', ') || 'केवल संदर्भ') + (fx.fg.districtId ? ' · ' + dist : '')) : S(false, 'Not applied', 'लागू नहीं हुआ')],
    ['Forecast recalculation', 'पूर्वानुमान पुनः गणना', acc && fx.dm ? S(true, dist + ': P50 ' + nf0(fx.dm.p50Before) + ' → ' + nf0(fx.dm.p50After) + ' t · P90 ' + nf0(fx.dm.p90Before) + ' → ' + nf0(fx.dm.p90After) + ' t', dist + ': P50 ' + nf0(fx.dm.p50Before) + ' → ' + nf0(fx.dm.p50After) + ' टन · P90 ' + nf0(fx.dm.p90Before) + ' → ' + nf0(fx.dm.p90After) + ' टन') : S(false, 'No recalculation', 'पुनः गणना नहीं हुई')],
    ['Shortage identified', 'कमी की पहचान', acc && fx.fo ? (fx.fo.need > 0 ? S(true, 'Allocation need ' + nf0(fx.fo.need) + ' t', 'आवंटन आवश्यकता ' + nf0(fx.fo.need) + ' टन') : S(true, 'No shortage after this event', 'इस घटना के बाद कोई कमी नहीं')) : S(false, '—', '—')],
    ['Feasible allocation computed', 'व्यावहारिक आवंटन की गणना', acc && fx.fo ? (fx.plans ? S(true, fx.plans + ' new plan(s) proposed', fx.plans + ' नई योजना प्रस्तावित') : S(true, 'No new plan needed or none feasible', 'नई योजना की आवश्यकता नहीं या संभव नहीं')) : S(false, '—', '—')],
    ['Protected donor reserves checked', 'संरक्षित दाता भंडार की जाँच', acc && fx.fo ? S(true, E.CONST.RESERVE_DAYS + '-day donor reserve enforced by the optimiser', E.CONST.RESERVE_DAYS + '-दिन का दाता भंडार ऑप्टिमाइज़र द्वारा सुरक्षित') : S(false, '—', '—')],
    ['Officer task created', 'अधिकारी कार्य निर्मित', fx.tasks.length ? S(true, fx.tasks.length + ' task(s): ' + fx.tasks.map(t => t.type).join(', '), fx.tasks.length + ' कार्य: ' + fx.tasks.map(t => t.type).join(', ')) : S(true, 'No new task required', 'कोई नया कार्य आवश्यक नहीं')],
  ];
  return h('ol', { class: 'ac-chain', id: 'ac-chain' }, rows.map((r, i) => h('li', { class: r[2].ok ? 'ok' : 'no', 'data-ac-step': i + 1 }, h('span', { class: 'ac-n' }, i + 1), h('div', {}, h('strong', {}, L(ctx, [r[0], r[1]])), h('small', {}, r[2].text)))),
    h('li', { class: 'human', 'data-ac-step': 10 }, h('span', { class: 'ac-n' }, 10), h('div', {}, h('strong', {}, L(ctx, ['The right stakeholder sees it', 'सही हितधारक को दिखता है'])), h('small', {}, fx.roles.length ? fx.roles.map(r => P.roleChip(ctx, r)) : L(ctx, ['Visible in the activity timeline; no person is required to act', 'गतिविधि समयरेखा में दिखता है; किसी व्यक्ति को कार्य करने की आवश्यकता नहीं'])))));
}
function row(ctx, st, a) {
  const hum = a.type === 'ACTION', sim = hum && a.actor && a.actor.scripted, when = U.fmtMin(a.atMin, ctx.lang);
  if (a.type === 'ENVELOPE') {
    const rec = st.envelopes.find(e => e.id === (a.refs && a.refs.envId)); if (!rec) return null; const fx = effect(ctx, st, rec), acc = rec.status === 'ACCEPTED', why = KIND_WHY[rec.kind] || [rec.kind, rec.kind];
    const width = fx.dm ? (fx.dm.p90After - fx.dm.p50After) - (fx.dm.p90Before - fx.dm.p50Before) : 0;
    return h('li', { class: 'ac-row auto', 'data-lane': 'auto' }, h('div', { class: 'ac-hd' }, badge(L(ctx, ['Automatic', 'स्वचालित']), 'info'), h('time', {}, when), badge(rec.status, acc ? 'ok' : 'bad')),
      h('p', {}, h('strong', {}, srcName(ctx, rec.sourceId)), ' · ' + L(ctx, why) + (fx.dm ? ' · ' + dName(ctx, st, fx.dm.districtId) : '')),
      acc && fx.dm ? h('p', { class: 'ac-delta' }, L(ctx, ['P50 ', 'P50 ']) + nf0(fx.dm.p50Before) + ' → ' + nf0(fx.dm.p50After) + ' t · P90 ' + nf0(fx.dm.p90Before) + ' → ' + nf0(fx.dm.p90After) + ' t · ' + L(ctx, ['uncertainty band ', 'अनिश्चितता सीमा ']) + (width >= 0 ? '+' : '') + nf0(width) + ' t') : h('p', { class: 'hint' }, acc ? L(ctx, ['Recorded; no forecast change.', 'दर्ज; पूर्वानुमान में कोई बदलाव नहीं।']) : L(ctx, ['Not applied: ', 'लागू नहीं: ']) + ((rec.errors || []).join(', ') || rec.reason)),
      h('p', { class: 'hint' }, L(ctx, ['Acts next: ', 'आगे कौन: ']), fx.roles.length ? fx.roles.map(r => P.roleChip(ctx, r)) : (acc ? L(ctx, ['no one — fully automatic', 'कोई नहीं — पूर्णतः स्वचालित']) : L(ctx, ['district officer reviews the anomaly', 'जिला अधिकारी विसंगति की समीक्षा करता है']))));
  }
  if (a.type === 'CLOCK') return h('li', { class: 'ac-row auto', 'data-lane': 'auto' }, h('div', { class: 'ac-hd' }, badge(L(ctx, ['Automatic', 'स्वचालित']), 'info'), h('time', {}, when)), h('p', {}, L(ctx, ['Simulated clock advanced; late trucks and plan expiries re-evaluated.', 'सिमुलेटेड घड़ी आगे बढ़ी; विलंबित ट्रक और योजना की अवधि पुनः जाँची गई।'])));
  if (!hum) return null;
  return h('li', { class: 'ac-row human' + (sim ? ' sim' : ''), 'data-lane': 'human' }, h('div', { class: 'ac-hd' }, badge(sim ? L(ctx, ['Simulation (scripted)', 'सिमुलेशन (स्क्रिप्टेड)']) : L(ctx, ['Human-authorised', 'मानव-अधिकृत']), sim ? 'warn' : 'ok'), h('time', {}, when), badge(ctx.t('outcome.' + a.outcome), a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED' ? 'ok' : 'bad')),
    h('p', {}, P.roleChip(ctx, a.actor.role), ' ', h('strong', {}, ctx.t('act.' + a.action)), a.reason && a.reason !== 'OK' ? ' · ' + (URV.i18n.D['reason.' + a.reason] ? ctx.t('reason.' + a.reason) : a.reason) : ''));
}

V.activity = function (ctx) {
  const st = ctx.state(), lane = ctx.sel.actLane || 'all';
  /* Trace the most recent event that actually moved a forecast; otherwise the most recent accepted one; otherwise the latest of any status. */
  const envs = st.envelopes.filter(e => e.replay !== 'seed'), moved = e => e.status === 'ACCEPTED' && stepOf(e, 'DEMAND_RECOMPUTE').some(s => s.p50Before !== s.p50After || s.p90Before !== s.p90After);
  const last = envs.slice().reverse().find(moved) || envs.slice().reverse().find(e => e.status === 'ACCEPTED') || envs[envs.length - 1];
  const rows = st.audit.slice().reverse().filter(a => (a.type === 'ENVELOPE' || a.type === 'ACTION' || a.type === 'CLOCK')).map(a => row(ctx, st, a)).filter(Boolean).filter(r => lane === 'all' || r.getAttribute('data-lane') === lane).slice(0, 40);
  const nAuto = st.audit.filter(a => a.type === 'ENVELOPE' || a.type === 'CLOCK').length, nHuman = st.audit.filter(a => a.type === 'ACTION' && !(a.actor && a.actor.scripted)).length, nSim = st.audit.filter(a => a.type === 'ACTION' && a.actor && a.actor.scripted).length;
  const seg = (k, lab) => h('button', { class: 'chip-b' + (lane === k ? ' on' : ''), 'data-lane-btn': k, 'aria-pressed': String(lane === k), onclick: () => ctx.selectMany({ actLane: k }) }, L(ctx, lab));
  return h('div', { class: 'activity' },
    panel(L(ctx, ['Automatic work and human decisions', 'स्वचालित कार्य और मानव निर्णय']), h('div', {},
      h('div', { class: 'ac-lanes' },
        h('div', { class: 'ac-lane auto' }, h('h4', {}, badge(L(ctx, ['Automatic', 'स्वचालित']), 'info'), ' ', L(ctx, ['The system does this by itself', 'प्रणाली यह स्वयं करती है'])), h('ul', {}, AUTO.map(x => h('li', {}, L(ctx, x))))),
        h('div', { class: 'ac-lane human' }, h('h4', {}, badge(L(ctx, ['Human-authorised', 'मानव-अधिकृत']), 'ok'), ' ', L(ctx, ['A person must decide', 'व्यक्ति को निर्णय लेना होगा'])), h('ul', {}, HUMAN.map(x => h('li', {}, L(ctx, x)))))),
      h('p', { class: 'hint' }, L(ctx, ['Scripted evaluator approvals are always labelled "Simulation" here and in the audit trail. ', 'मूल्यांकन के स्क्रिप्टेड अनुमोदन यहाँ और ऑडिट ट्रेल में हमेशा "सिमुलेशन" चिह्नित होते हैं। ']), PV.chip(ctx, 'IMPL'), ' ', PV.chip(ctx, 'SYNTH')),
      h('p', { id: 'ac-counts' }, L(ctx, ['In this run: ' + nAuto + ' automatic events · ' + nHuman + ' human actions · ' + nSim + ' simulated approvals.', 'इस रन में: ' + nAuto + ' स्वचालित घटनाएँ · ' + nHuman + ' मानव कार्य · ' + nSim + ' सिमुलेटेड अनुमोदन।']))), { id: 'ac-lanes' }),
    panel(L(ctx, ['From a source event to the right person', 'स्रोत घटना से सही व्यक्ति तक']), last ? h('div', {}, h('p', { class: 'hint' }, L(ctx, ['The most recent source event, traced through the real ingestion pipeline.', 'सबसे हाल की स्रोत घटना, वास्तविक इनजेशन पाइपलाइन से गुज़रती हुई।'])), chain(ctx, st, last))
      : h('div', {}, h('p', { class: 'empty' }, L(ctx, ['No source event has arrived yet. Nothing changes until you send one.', 'अभी कोई स्रोत घटना नहीं आई। जब तक आप भेजें नहीं, कुछ नहीं बदलता।'])),
        h('div', { class: 'row' }, h('button', { class: 'btn', id: 'ac-send', onclick: () => ctx.runScenario('demand_surge') }, L(ctx, ['Send synthetic demand-surge events', 'काल्पनिक माँग-वृद्धि घटनाएँ भेजें'])), h('button', { class: 'btn sec', onclick: () => ctx.goAny('rails') }, L(ctx, ['Or open an existing-system rail', 'या किसी मौजूदा प्रणाली की रेल खोलें'])))), { id: 'ac-chainp' }),
    panel(L(ctx, ['Activity timeline', 'गतिविधि समयरेखा']), h('div', { id: 'act-timeline' }, h('div', { class: 'chips', role: 'group', 'aria-label': L(ctx, ['Filter', 'छानें']) }, seg('all', ['All', 'सभी']), seg('auto', ['Automatic', 'स्वचालित']), seg('human', ['Human / simulated', 'मानव / सिमुलेटेड'])),
      rows.length ? h('ul', { class: 'ac-list' }, rows) : h('p', { class: 'empty' }, L(ctx, ['Nothing to show yet.', 'अभी दिखाने के लिए कुछ नहीं।']))), { id: 'ac-timeline' }));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
