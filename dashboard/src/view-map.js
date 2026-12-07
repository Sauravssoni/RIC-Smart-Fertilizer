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

/* ---------- FarmGraph ---------- */
const POS = { plot: [230, 8], soil: [24, 104], weather: [230, 104], rule: [436, 104], demand: [230, 200], plan: [24, 305], lot: [230, 305], receipt: [436, 305] };
function graphSvg(ctx, fg) {
  const t = ctx.t, W = 168, H = 62, el = svg('svg', { viewBox: '0 0 628 380', class: 'fgsvg', role: 'group', 'aria-label': t('fg.aria') }, svg('defs', {}, svg('marker', { id: 'arr', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#52606d' }))));
  fg.edges.forEach(([a, b]) => { const A = POS[a], B = POS[b], horizontal=A[1]===B[1], x1=horizontal?A[0]+W:A[0]+W/2, y1=horizontal?A[1]+H/2:A[1]+H, x2=horizontal?B[0]:B[0]+W/2, y2=horizontal?B[1]+H/2:B[1], d=horizontal?`M${x1},${y1} L${x2},${y2}`:`M${x1},${y1} C${x1},${(y1+y2)/2} ${x2},${(y1+y2)/2} ${x2},${y2}`; el.appendChild(svg('path', { d, class: 'edge', 'marker-end': 'url(#arr)' })); });
  fg.nodes.forEach(n => { const p = POS[n.key], sel = ctx.sel.fgNode === n.key;
    el.appendChild(svg('g', { class: 'fgnode st-' + n.state + (sel ? ' sel' : ''), tabindex: 0, role: 'button', 'data-fgnode': n.key, 'aria-pressed': sel ? 'true' : 'false', 'aria-label': t('fg.' + n.key) + ' — ' + t('fgstate.' + n.state), onclick: () => ctx.select('fgNode', n.key), onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.select('fgNode', n.key); } } },
      svg('rect', { x: p[0], y: p[1], width: W, height: H, rx: 8 }), svg('text', { x: p[0] + W / 2, y: p[1] + 25, 'text-anchor': 'middle', class: 'fgl' }, t('fg.' + n.key)), svg('text', { x: p[0] + W / 2, y: p[1] + 46, 'text-anchor': 'middle', class: 'fgs' }, t('fgstate.' + n.state)))); });
  return el;
}
function fgDetail(ctx, fg) {
  const t = ctx.t, n = fg.nodes.find(x => x.key === ctx.sel.fgNode) || fg.nodes[0];
  return h('div', { class: 'fgdetail', 'data-fgdetail': n.key }, h('h3', {}, t('fg.' + n.key) + ' ', badge(t('fgstate.' + n.state), 'st-' + n.state)),
    h('dl', {}, h('dt', {}, t('fgd.origin')), h('dd', {}, n.origin), h('dt', {}, t('fgd.asof')), h('dd', {}, n.asOfMin == null ? t('fgd.none') : fmtMin(n.asOfMin, ctx.lang)), h('dt', {}, t('fgd.access')), h('dd', {}, t('access.' + n.access)),
      h('dt', {}, t('fgd.downstream')), h('dd', {}, t('fg.' + n.key + '.down')), ...Object.entries(n.data).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, Array.isArray(v) ? (v.join(', ') || '—') : v == null ? '—' : String(v))])));
}
V.graph = function (ctx) {
  const t = ctx.t, st = ctx.state(), cases = Object.values(st.cases), caseId = st.cases[ctx.sel.caseId] ? ctx.sel.caseId : cases[0].id, c = st.cases[caseId], fg = E.farmGraph(st, caseId);
  const dsel = U.select('g-district', Object.values(st.districts).map(d => [d.id, ctx.lang === 'hi' ? d.hi : d.name]), c.districtId, v => ctx.select('caseId', Object.values(st.cases).find(x => x.districtId === v).id));
  const csel = U.select('g-case', cases.filter(x => x.districtId === c.districtId).map(x => [x.id, x.id]), caseId, v => ctx.select('caseId', v));
  return h('div', { class: 'cols one graph-layout' }, h('div', { class: 'col main' },
    h('div', { class: 'filters' }, U.field(t('filters.district'), dsel), U.field(t('graph.case'), csel)),
    panel(t('graph.title'), h('div', {}, h('p', { class: 'status warn' }, t('graph.synthetic')), h('div', { class: 'fg-fit' }, graphSvg(ctx, fg)), h('p', { class: 'hint' }, t('graph.noplot')),
      h('ul', { class: 'fglist' }, fg.nodes.map(n => h('li', {}, h('button', { class: 'link', 'data-fgbtn': n.key, onclick: () => ctx.select('fgNode', n.key) }, t('fg.' + n.key) + ' — ' + t('fgstate.' + n.state)))))), { id: 'graphp' })),
    h('div', { class: 'col side' }, panel(t('graph.detail'), fgDetail(ctx, fg), { id: 'fgdetailp' })));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
