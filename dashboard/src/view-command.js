/* State command centre: filters, KPIs, risk table, drilldown, inbox preview, anomalies, freshness, map, event stream. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine, S = g.URV.seed, A = g.URV.adapters;
const { h, nf, nf0, badge, tile, panel, table } = U;

function filterBar(ctx) {
  const t = ctx.t, st = ctx.state(), f = ctx.filters;
  return h('form', { class: 'filters', role: 'search', 'aria-label': t('filters.aria'), onsubmit: e => e.preventDefault() },
    U.field(t('filters.grade'), U.select('f-grade', S.GRADES.map(x => [x, x]), f.grade, v => ctx.setFilter('grade', v))),
    U.field(t('filters.district'), U.select('f-district', [['ALL', t('filters.allDistricts')]].concat(Object.values(st.districts).map(d => [d.id, ctx.lang === 'hi' ? d.hi : d.name])), f.district, v => ctx.setFilter('district', v))),
    U.field(t('filters.week'), U.select('f-week', [1, 2, 3, 4].map(w => [w, U.weekLabel(w, ctx.lang)]), f.week, v => ctx.setFilter('week', +v))));
}

function drilldown(ctx, d) {
  const t = ctx.t, st = ctx.state(), gr = ctx.filters.grade, W = +ctx.filters.week, dist = st.districts[d], m = E.metrics(st, d, gr, W), wh = E.whOf(d);
  const lots = E.lotsAt(st, wh, gr), dealers = Object.values(st.nodes).filter(n => n.type === 'dealer' && n.districtId === d);
  const lotRows = lots.map(l => { const x = st.lotStatus[l.id]; return h('tr', {}, h('th', { scope: 'row' }, l.id), h('td', { class: 'num' }, nf0(l.qty)), h('td', {}, badge(t('lot.' + (x ? x.status : 'AVAILABLE')), x && x.status !== 'CLEARED' ? 'bad' : 'ok'))); });
  const ds = dealers.map(n => h('tr', {}, h('th', { scope: 'row' }, P.nodeName(ctx, n.id)), h('td', { class: 'num' }, nf(st.dealerStock[n.id][gr])), h('td', {}, t('syn.tag'))));
  const plans = Object.values(st.plans).filter(p => p.districtId === d && p.grade === gr && !p.seed), tasks = Object.values(st.tasks).filter(x => x.status === 'OPEN' && x.districtId === d);
  const firstCase = Object.values(st.cases).find(c => c.districtId === d);
  return panel(t('drill.title', { district: ctx.lang === 'hi' ? dist.hi : dist.name, grade: gr }), h('div', { class: 'drill', 'data-district': d },
    h('div', { class: 'tiles' }, tile(t('kpi.stock'), nf0(m.stock) + ' ' + t('unit.t'), t('drill.issuable', { n: nf0(m.issuable) })), tile(t('kpi.cover'), nf(m.cover) + ' ' + t('unit.days'), t('risk.' + m.risk), U.riskCls[m.risk]),
      tile(t('col.p50') + ' / ' + t('col.p90'), nf0(m.week.mid) + ' / ' + nf0(m.week.hi), t('drill.shock', { s: nf(m.f.shock), b: nf0(m.f.booking) }))),
    U.demandChart(ctx, d, gr),
    h('h3', {}, t('drill.lots', { wh: P.nodeName(ctx, wh) })), table([{ label: t('col.lot') }, { label: t('col.qty'), num: true }, { label: t('col.status') }], lotRows, { dense: true, caption: t('drill.lots', { wh: wh }) }),
    h('h3', {}, t('drill.dealers')), table([{ label: t('col.dealer') }, { label: t('col.qty'), num: true }, { label: t('col.origin') }], ds, { dense: true, caption: t('drill.dealers') }),
    h('h3', {}, t('drill.linked')),
    h('ul', { class: 'linked' }, plans.map(p => h('li', {}, h('button', { class: 'link', onclick: () => { ctx.select('plan', p.id); ctx.nav('inbox'); } }, p.id), ' ', badge(t('plan.status.' + p.status)), ' ', nf0(p.qty) + ' ' + t('unit.t'))),
      tasks.map(x => h('li', {}, badge(t('task.' + x.type), 'info'), ' ', P.roleChip(ctx, x.ownerRole), ' ', x.id)), !plans.length && !tasks.length ? h('li', { class: 'empty' }, t('drill.nolinked')) : null),
    h('div', { class: 'row' }, h('button', { class: 'btn sec', onclick: () => { ctx.select('district', d); ctx.nav('map'); } }, t('drill.openMap')), firstCase ? h('button', { class: 'btn sec', onclick: () => { ctx.select('caseId', firstCase.id); ctx.nav('graph'); } }, t('drill.openGraph')) : null,
      h('button', { class: 'btn sec', onclick: () => ctx.nav('stock') }, t('drill.openStock')))), { id: 'drill' });
}

V.command = function (ctx) {
  const t = ctx.t, st = ctx.state(), gr = ctx.filters.grade, W = +ctx.filters.week, dF = ctx.filters.district;
  const all = E.districtRows(st, gr, W), rows = (dF === 'ALL' ? all : all.filter(r => r.districtId === dF)).slice().sort((a, b) => a.cover - b.cover);
  const sum = f => rows.reduce((x, r) => x + f(r), 0), stale = E.freshnessTable(st).filter(x => x.status === 'STALE').length, open = Object.values(st.tasks).filter(x => x.status === 'OPEN');
  const mine = open.filter(x => ctx.role === 'all' || x.ownerRole === ctx.role), selD = ctx.sel.district && st.districts[ctx.sel.district] ? ctx.sel.district : (rows[0] && rows[0].districtId);
  const tiles = h('div', { class: 'tiles kpis' }, tile(t('kpi.stock'), nf0(sum(r => r.stock)) + ' ' + t('unit.t'), t('kpi.stock.sub', { g: gr })), tile(t('kpi.p50'), nf0(sum(r => r.week.mid)) + ' ' + t('unit.t'), 'W' + W),
    tile(t('kpi.p90'), nf0(sum(r => r.week.hi)) + ' ' + t('unit.t'), t('kpi.spread', { n: nf0(sum(r => r.spread)) })), tile(t('kpi.risk'), rows.filter(r => r.risk === 'critical').length + ' / ' + rows.filter(r => r.risk === 'watch').length, t('kpi.risk.sub'), rows.some(r => r.risk === 'critical') ? 'risk-critical' : ''),
    tile(t('kpi.tasks'), mine.length, t('kpi.tasks.sub', { n: open.length })), tile(t('kpi.stale'), stale, t('kpi.stale.sub', { a: st.anomalies.filter(a => a.status === 'OPEN').length }), stale ? 'risk-watch' : ''));
  const trs = rows.map(r => h('tr', { 'data-district': r.districtId, 'aria-selected': r.districtId === selD ? 'true' : 'false', class: r.districtId === selD ? 'sel' : '' },
    h('th', { scope: 'row' }, h('button', { class: 'link', onclick: () => ctx.select('district', r.districtId) }, ctx.lang === 'hi' ? st.districts[r.districtId].hi : st.districts[r.districtId].name)),
    h('td', { class: 'num' }, nf0(r.stock)), h('td', { class: 'num' }, nf0(r.week.lo)), h('td', { class: 'num' }, nf0(r.week.mid)), h('td', { class: 'num' }, nf0(r.week.hi)), h('td', { class: 'num' }, nf(r.cover)),
    h('td', {}, badge(t('risk.' + r.risk), U.riskCls[r.risk])), h('td', { class: 'num' }, r.openTasks), h('td', { class: 'num' }, r.anomalies)));
  const main = h('div', { class: 'col main' },
    panel(t('cc.risk.title', { g: gr, w: W }), table([{ label: t('col.district') }, { label: t('col.stock'), num: true }, { label: t('col.p10'), num: true }, { label: t('col.p50'), num: true }, { label: t('col.p90'), num: true }, { label: t('col.cover'), num: true }, { label: t('col.risk') }, { label: t('col.tasks'), num: true }, { label: t('col.anoms'), num: true }], trs, { label: t('cc.risk.title', { g: gr, w: W }), caption: t('cc.risk.caption'), empty: t('empty.rows') }), { id: 'risk' }),
    selD ? drilldown(ctx, selD) : null);
  const mapPanel = panel(t('cc.map.title'), h('div', { class: 'mapslot compact', id: 'mapslot-cc' }), { id: 'mapp', actions: h('button', { class: 'btn sec', onclick: () => ctx.nav('map') }, t('cc.map.open')) });
  const actionPanel = h('div', { class: 'col' },
    panel(t('cc.inbox.title'), h('div', {}, mine.slice(0, 4).map(x => h('div', { class: 'mini', 'data-task': x.id }, h('strong', {}, t('task.' + x.type)), ' ', P.distName(ctx, x.districtId), ' ', P.roleChip(ctx, x.ownerRole))), mine.length ? null : h('p', { class: 'empty' }, t('empty.tasks')),
      h('button', { class: 'btn', onclick: () => ctx.nav('inbox') }, t('cc.inbox.open', { n: mine.length }))), { id: 'inboxp' }),
    panel(t('cc.sim.title'), P.simControls(ctx), { id: 'simp' }));
  const side = h('div', { class: 'col side' },
    panel(t('cc.anoms.title'), P.anomalyList(ctx, 5), { id: 'anomp' }),
    panel(t('cc.fresh.title'), P.freshnessStrip(ctx), { id: 'freshp' }),
    panel(t('cc.events.title'), P.eventStream(ctx, 8), { id: 'eventp' }));
  const EV = g.URV.evalUI;   // landing hero + evaluator control centre; it carries the map, so the old map slot is only a fallback
  return h('div', {}, filterBar(ctx), h('p', { class: 'ops-guides', id: 'ops-guides' }, h('button', { class: 'btn sec', id: 'ev-start-full', onclick: () => URV.guide.start(ctx, 'full') }, ctx.lang === 'hi' ? 'विस्तृत कार्यप्रवाह (11 चरण)' : 'Detailed workflow (11 stages)'), ' ', h('button', { class: 'btn sec', id: 'ev-start-story', onclick: () => URV.story.start(ctx) }, ctx.lang === 'hi' ? '90 सेकंड की यात्रा' : '90-second tour')), tiles, h('div', { class: 'opshero' }, mapPanel, actionPanel), h('div', { class: 'cols' }, main, side));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
