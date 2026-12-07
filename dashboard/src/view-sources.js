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

V.sources = function (ctx) {
  const t = ctx.t, st = ctx.state(), fr = E.freshnessTable(st), lang = ctx.lang, f = ctx.filters.envStatus || 'ALL';
  const adapters = Object.values(A.SOURCES).map(s => { const rows = fr.filter(x => x.sourceId === s.id);
    return h('tr', { 'data-src': s.id }, h('th', { scope: 'row' }, P.srcName(ctx, s.id)), h('td', {}, s.domain), h('td', {}, badge(t('access.' + s.access), 'warn')), h('td', {}, badge(t('conn.NOT_CONNECTED'), 'bad'), ' ', t('conn.simulated')),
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
