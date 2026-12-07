/* Map module (full) + FarmGraph module. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine, S = g.URV.seed, M = g.URV.map;
const { h, svg, nf, nf0, badge, panel, table, fmtMin } = U;

function nodeDetail(ctx, id) {
  const t = ctx.t, st = ctx.state(), n = st.nodes[id], gr = ctx.filters.grade; if (!n) return h('p', { class: 'empty' }, t('map.node.none'));
  const rows = [[t('col.id'), n.id], [t('col.type'), t('node.' + n.type)], [t('col.district'), P.distName(ctx, n.districtId)], [t('map.coord'), n.lat + ', ' + n.lon], [t('col.origin'), t('node.synthetic')]];
  if (n.type === 'warehouse') { const m = E.metrics(st, n.districtId, gr, 1); rows.push([t('col.onhand') + ' ' + gr, nf0(m.stock) + ' ' + t('unit.t')], [t('col.issuable'), nf0(m.issuable)], [t('col.cover'), nf(m.cover) + ' ' + t('unit.days') + ' · ' + t('risk.' + m.risk)]); }
  else rows.push([t('col.qty') + ' ' + gr, nf(st.dealerStock[n.id][gr]) + ' ' + t('unit.t')]);
  const plans = Object.values(st.plans).filter(p => ['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT'].includes(p.status) && p.grade === gr && (p.dest === n.id || p.legs.some(l => l.from === n.id)));
  const routes = plans.flatMap(p => p.legs.filter(l => p.dest === n.id || l.from === n.id).map(l => ({ from: l.from, to: p.dest })));
  return h('div', { class: 'nodedetail', 'data-node': n.id }, h('dl', {}, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    routes.map(r => { const rt = ctx.routeCache[r.from + '>' + r.to]; return h('div', { class: 'routebox' }, h('small', {}, P.nodeName(ctx, r.from) + ' → ' + P.nodeName(ctx, r.to) + ': '), rt && rt.coords ? h('span', { 'data-route': 'ok' }, t('map.route.ok', { km: rt.distKm, min: rt.durMin })) : rt && rt.error ? h('span', { 'data-route': 'err', class: 'status bad' }, t('map.route.err', { e: rt.error })) : h('span', { class: 'hint' }, t('map.route.schematicOnly')),
        h('button', { class: 'btn sec', 'data-fetchroute': r.from + '>' + r.to, onclick: async () => { await M.fetchRoute(ctx, r.from, r.to); ctx.render(); } }, t('map.route.fetch'))); }),
    h('small', { class: 'hint' }, t('map.route.note')));
}
V.map = function (ctx) {
  const t = ctx.t, st = ctx.state(), nodes = Object.values(st.nodes).filter(n => n.type === 'warehouse' || ctx.sel.district === n.districtId);
  const rows = nodes.map(n => h('tr', { 'data-node': n.id }, h('th', { scope: 'row' }, h('button', { class: 'link', onclick: () => ctx.select('node', n.id) }, P.nodeName(ctx, n.id))), h('td', {}, t('node.' + n.type)), h('td', {}, P.distName(ctx, n.districtId)), h('td', { class: 'num' }, n.lat + ', ' + n.lon)));
  return h('div', { class: 'cols' }, h('div', { class: 'col main' },
    h('div', { class: 'filters' }, U.field(t('filters.grade'), U.select('f-grade', S.GRADES.map(x => [x, x]), ctx.filters.grade, v => ctx.setFilter('grade', v))), U.field(t('filters.week'), U.select('f-week', [1, 2, 3, 4].map(w => [w, U.weekLabel(w, ctx.lang)]), ctx.filters.week, v => ctx.setFilter('week', +v)))),
    panel(t('map.title'), h('div', {}, h('div', { class: 'mapslot full', id: 'mapslot-full' }), h('p', { class: 'hint' }, t('map.attribution')), h('p', { class: 'hint' }, t('map.noboundary'))), { id: 'mapfull' }),
    panel(t('map.nodes'), table([{ label: t('col.node') }, { label: t('col.type') }, { label: t('col.district') }, { label: t('map.coord') }], rows, { dense: true, caption: t('map.nodes') }), { id: 'nodelist' })),
    h('div', { class: 'col side' }, panel(t('map.node.title'), nodeDetail(ctx, ctx.sel.node), { id: 'nodep' })));
};

})(typeof globalThis !== 'undefined' ? globalThis : this);
