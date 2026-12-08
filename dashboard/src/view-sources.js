/* Source adapters, public data, envelope ledger with pipeline drilldown, quarantine, manual injector. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine, A = g.URV.adapters, S = g.URV.seed;
const { h, nf, nf0, badge, panel, table, fmtMin } = U;
const statusCls = s => ({ ACCEPTED: 'ok', QUARANTINED: 'bad', DUPLICATE_SUPPRESSED: 'warn' }[s] || '');

function pipelineView(ctx, e) {
  const t = ctx.t;
  return h('ol', { class: 'pipeline' }, e.pipeline.map(s => h('li', { 'data-step': s.step }, h('strong', {}, t('pipe.' + s.step)), ' ', h('span', { class: 'hint' }, ({
    VALIDATION: () => s.result === 'VALID' ? t('pipe.valid', { u: s.units || '—' }) : t('pipe.invalid', { e: (s.errors || []).join(', ') }),
    DEDUPLICATION: () => t('pipe.dedup.' + s.result, { id: s.of || s.with || '' }), FRESHNESS: () => t('pipe.fresh.' + s.result, { age: s.ageH, sla: s.slaH }), ORDERING: () => t('pipe.superseded'),
    FARMGRAPH_JOIN: () => t('pipe.join', { d: s.districtId || '—', n: (s.nodes || []).map(x => t('fg.' + x)).join(', ') || '—' }),
    NUTRIENT_RECOMPUTE: () => t('pipe.nutrient', { c: s.caseId, s: t('soil.' + s.status), k: s.dapKgPerHa == null ? '—' : nf(s.dapKgPerHa) }),
    DEMAND_RECOMPUTE: () => t('pipe.demand', { g: s.grade, a: nf0(s.p50Before), b: nf0(s.p50After), c: nf0(s.p90Before), d: nf0(s.p90After) }),
    FLOWOPT_EVALUATED: () => t('pipe.flowopt', { n: nf0(s.need), p: (s.plans || []).join(', ') || '—' }), TASKS_OPENED: () => t('pipe.tasks', { t: (s.tasks || []).join(', ') }),
  }[s.step] || (() => ''))()))));
}

const DOWN = { SALES_VELOCITY: ['Forecast demand band recomputed', 'पूर्वानुमान माँग सीमा पुनर्गणित'], BOOKINGS: ['Booked demand added to forecast', 'बुकिंग माँग पूर्वानुमान में जुड़ी'], STOCK_COUNT: ['Warehouse stock reconciled (provisional until confirmed)', 'गोदाम स्टॉक मिलान (पुष्टि तक अनंतिम)'], TRANSIT_STATUS: ['Delivery ETA / receipt readiness updated', 'आपूर्ति ईटीए / प्राप्ति तत्परता अद्यतन'], RAINFALL_FORECAST: ['District demand outlook shifted', 'जिला माँग दृष्टिकोण बदला'], CROP_SOWN_AREA: ['Farm-level demand added to FarmGraph', 'खेत-स्तर माँग फार्मग्राफ में जुड़ी'], SOIL_RECORD: ['Farm soil evidence refreshed in FarmGraph', 'फार्मग्राफ में मृदा प्रमाण ताज़ा'], LOT_RESULT: ['Lot quality review task opened', 'लॉट गुणवत्ता समीक्षा कार्य खुला'], GEO_REF: ['Geography reference updated', 'भूगोल संदर्भ अद्यतन'], SERVICE_REQUEST: ['Service-request load updated', 'सेवा अनुरोध भार अद्यतन'] };
const DOMH = { 'stock': 'स्टॉक', 'sales': 'बिक्री', 'movement': 'आवागमन', 'bookings': 'बुकिंग', 'fulfilment': 'पूर्ति', 'soil records': 'मृदा रिकॉर्ड', 'approved rules': 'स्वीकृत नियम', 'crop sown references': 'बुवाई फसल संदर्भ', 'geography': 'भूगोल', 'admin codes': 'प्रशासनिक कोड', 'weather': 'मौसम', 'crop statistics': 'फसल आँकड़े', 'lot quality results': 'लॉट गुणवत्ता परिणाम', 'service requests': 'सेवा अनुरोध', 'identity (not connected)': 'पहचान (जुड़ा नहीं)' };
const DOM = (d, hi) => (hi ? String(d).split(' · ').map(x => DOMH[x] || x).join(' · ') : d);
function integrationHealth(ctx, st) {
  const t = ctx.t, hi = ctx.lang === 'hi', L = (a, b) => hi ? b : a, fr = E.freshnessTable(st);
  const rows = Object.values(A.SOURCES).map(src => {
    const mine = st.envelopes.filter(e => e.sourceId === src.id), cnt = k => mine.filter(e => e.status === k).length, last = mine[mine.length - 1];
    const stale = fr.filter(f => f.sourceId === src.id && f.status === 'STALE').length;
    const fresh = mine.length === 0 ? L('no events yet', 'अभी कोई घटना नहीं') : stale ? L('stale', 'पुराना') : L('fresh', 'ताज़ा');
    return h('tr', { 'data-src': src.id }, h('th', { scope: 'row' }, hi ? src.hi : src.name, h('br'), h('small', { class: 'hint' }, DOM(src.domain, hi))),
      h('td', {}, Object.entries(src.kinds).map(([k, sla]) => k + ' ≤' + sla + 'h').join(' · ')),
      h('td', {}, last ? last.kind + ' · ' + fmtMin(last.asOfMin, ctx.lang) : '—'), h('td', { class: 'num' }, cnt('ACCEPTED')), h('td', { class: 'num' }, cnt('DUPLICATE_SUPPRESSED')), h('td', { class: 'num' }, cnt('QUARANTINED')),
      h('td', {}, badge(fresh, stale ? 'warn' : mine.length ? 'ok' : '')), h('td', {}, last ? (DOWN[last.kind] || ['—', '—'])[hi ? 1 : 0] : '—'),
      h('td', {}, badge(L('Not authorised: synthetic adapter', 'अधिकृत नहीं: सिंथेटिक एडेप्टर'), 'warn')));
  });
  return h('div', {}, h('p', { class: 'hint' }, L('Every feed is a simulated adapter. A production connection would need written authorisation from the data owner; none is claimed or attempted here.', 'हर फ़ीड एक सिमुलेटेड एडेप्टर है। उत्पादन कनेक्शन के लिए डेटा स्वामी की लिखित अनुमति चाहिए; यहाँ न दावा है न प्रयास।')),
    table([{ label: L('System', 'प्रणाली') }, { label: L('Contract (kinds, freshness SLA)', 'अनुबंध (प्रकार, ताज़गी सीमा)') }, { label: L('Latest event', 'नवीनतम घटना') }, { label: L('Accepted', 'स्वीकृत'), num: true }, { label: L('Duplicate', 'दोहराए'), num: true }, { label: L('Quarantined', 'पृथक'), num: true }, { label: L('Freshness', 'ताज़गी') }, { label: L('Downstream result', 'आगे का परिणाम') }, { label: L('Production authorisation', 'उत्पादन अधिकार') }], rows, { dense: true, caption: L('Integration health', 'एकीकरण स्वास्थ्य') }));
}

V.sources = function (ctx) {
  const t = ctx.t, st = ctx.state(), fr = E.freshnessTable(st), lang = ctx.lang, f = ctx.filters.envStatus || 'ALL';
  const adapters = Object.values(A.SOURCES).map(s => { const rows = fr.filter(x => x.sourceId === s.id);
    return h('tr', { 'data-src': s.id }, h('th', { scope: 'row' }, P.srcName(ctx, s.id)), h('td', {}, DOM(s.domain, ctx.lang === 'hi')), h('td', {}, badge(t('access.' + s.access), 'warn')), h('td', {}, badge(t('conn.NOT_CONNECTED'), 'bad'), ' ', t('conn.simulated')),
      h('td', {}, rows.map(r => h('div', { class: 'kindrow' }, h('code', {}, r.kind), ' ', t('sla.h', { h: r.slaH }), ' · ', badge(t('fresh.' + r.status), r.status === 'FRESH' ? 'ok' : r.status === 'STALE' ? 'bad' : ''), r.asOfMin != null ? ' ' + fmtMin(r.asOfMin, lang) : ''))));
  });
  const pub = S.PUBLIC_AGGREGATE, pubRows = Object.entries(pub.grades).map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', { class: 'num' }, nf(v.requirement, 2)), h('td', { class: 'num' }, nf(v.availability, 2)), h('td', { class: 'num' }, nf(v.dbt_sales, 2)), h('td', { class: 'num' }, nf(v.closing_stock, 2))));
  const envs = st.envelopes.filter(e => f === 'ALL' || e.status === f).slice().reverse(), selE = st.envelopes.find(e => e.id === ctx.sel.env);
  const envRows = envs.slice(0, 60).map(e => h('tr', { 'data-env': e.id, 'data-status': e.status, class: e.id === ctx.sel.env ? 'sel' : '' }, h('th', { scope: 'row' }, h('button', { class: 'link', onclick: () => ctx.select('env', e.id) }, e.id)), h('td', {}, P.srcName(ctx, e.sourceId) + ' · ' + e.kind), h('td', {}, e.entityId),
    h('td', {}, fmtMin(e.asOfMin, lang)), h('td', {}, badge(t('envstatus.' + e.status), statusCls(e.status)), e.reason ? ' ' + t('reason.' + e.reason) : '')));
  const q = st.envelopes.filter(e => e.status === 'QUARANTINED'), srcSel = h('select', { id: 'inj-src', 'aria-label': t('inj.source') }, Object.values(A.SOURCES).flatMap(s => Object.keys(s.kinds).map(k => h('option', { value: s.id + '|' + k }, s.name + ' · ' + k))));
  const ta = h('textarea', { id: 'inj-payload', rows: 4, 'aria-label': t('inj.payload'), spellcheck: 'false' }, '{"districtId":"SIK","grade":"DAP","qty":260,"unit":"kg"}'), age = h('input', { id: 'inj-age', type: 'number', min: 0, value: 30 });
  const result = h('p', { id: 'inj-result', class: 'status', role: 'status' });
  const inject = () => { try { const [sourceId, kind] = srcSel.value.split('|'), payload = JSON.parse(ta.value); const e = ctx.injectEnvelope(sourceId, kind, payload, +age.value || 0); result.textContent = t('inj.result', { id: e.id, s: t('envstatus.' + e.status), r: e.reason ? t('reason.' + e.reason) : '—', err: (e.errors || []).join(', ') }); result.className = 'status ' + (e.status === 'ACCEPTED' ? '' : 'bad'); } catch (err) { result.textContent = t('inj.badjson'); result.className = 'status bad'; } };
  return h('div', { class: 'cols one' },
    h('p', { class: 'status warn truth', role: 'note', id: 'truth-sources' }, t('src.truth')),
    panel(t('src.sim.title'), P.simControls(ctx), { id: 'simsrc' }),
    panel(ctx.lang === 'hi' ? 'एकीकरण स्वास्थ्य' : 'Integration health', integrationHealth(ctx, st), { id: 'inthealth', class: 'wide' }),
    panel(t('src.adapters'), table([{ label: t('col.source') }, { label: t('col.domain') }, { label: t('col.access') }, { label: t('col.connection') }, { label: t('col.kinds') }], adapters, { dense: true, caption: t('src.adapters') }), { id: 'adapters' }),
    panel(t('src.public.title'), h('div', {}, h('p', { class: 'meta' }, t('src.public.desc', { id: pub.id, p: pub.period, u: pub.unit, lbl: pub.label })), table([{ label: t('col.grade') }, { label: t('pub.req'), num: true }, { label: t('pub.avail'), num: true }, { label: t('pub.sales'), num: true }, { label: t('pub.close'), num: true }], pubRows, { dense: true, caption: t('src.public.title') }), h('p', { class: 'hint' }, t('src.public.caution'))), { id: 'public' }),
    panel(t('src.ledger'), h('div', {}, h('div', { class: 'row' }, U.field(t('src.filter'), U.select('envf', [['ALL', t('filters.all')], ['ACCEPTED', t('envstatus.ACCEPTED')], ['QUARANTINED', t('envstatus.QUARANTINED')], ['DUPLICATE_SUPPRESSED', t('envstatus.DUPLICATE_SUPPRESSED')]], f, v => ctx.setFilter('envStatus', v)))),
      table([{ label: t('col.envelope') }, { label: t('col.sourceKind') }, { label: t('col.entity') }, { label: t('col.asof') }, { label: t('col.status') }], envRows, { dense: true, empty: t('empty.envelopes'), caption: t('src.ledger') })), { id: 'ledger' }),
    selE ? panel(t('src.detail', { id: selE.id }), h('div', {}, h('p', { class: 'meta' }, t('src.detail.meta', { s: P.srcName(ctx, selE.sourceId), k: selE.kind, a: fmtMin(selE.asOfMin, lang), h: selE.payloadHash.slice(0, 12), sch: selE.schema })), pipelineView(ctx, selE),
      h('details', {}, h('summary', {}, t('src.payload')), h('pre', { class: 'code' }, JSON.stringify({ payload: selE.payload, normalized: selE.norm || null, dedupKey: selE.dedupKey }, null, 2)))), { id: 'envdetail' }) : null,
    panel(t('src.quarantine', { n: q.length }), q.length ? h('ul', { class: 'quar' }, q.slice().reverse().map(e => h('li', { 'data-env': e.id }, badge(t('reason.' + e.reason), 'bad'), ' ', e.id, ' · ', e.kind, ' · ', t('quar.explain.' + e.reason)))) : h('p', { class: 'empty' }, t('empty.quarantine')), { id: 'quarantine' }),
    h('details', { class: 'panel' }, h('summary', {}, t('inj.title')), h('div', { class: 'injector' }, h('p', { class: 'hint' }, t('inj.note')), U.field(t('inj.source'), srcSel), U.field(t('inj.payload'), ta), U.field(t('inj.age'), age), h('button', { class: 'btn', id: 'inj-go', onclick: inject }, t('inj.go')), result)));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
