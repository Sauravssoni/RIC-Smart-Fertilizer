/* FarmGraph workspace: geographic map + layered evidence graph + context drawer + rule-based insights.
 * Everything shown is read from shared state through URV.farmgraph.build(); nothing here is stored separately. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, FG = g.URV.farmgraph, I = g.URV.i18n, S = g.URV.seed;
const { h, svg, nf, nf0, badge, panel, fmtMin } = U;
const local = { q: '', results: [], drawer: false, zoom: 0, path: true };
const NW = 128, NH = 48, CW = 150, RH = 62, X0 = 8, Y0 = 30;
const ZOOMS = [1, 1.35, 1.8];

const has = k => !!I.D[k];
const tx = (ctx, k, raw) => (has(k) ? ctx.t(k) : raw);

/** Short value line printed inside each graph node. */
function nodeValue(ctx, n) {
  const t = ctx.t, d = n.data;
  switch (n.key) {
    case 'state': return t('fgv.state', { c: d.critical, w: d.watch });
    case 'district': return t('fgv.district', { cover: nf(d.coverDays) });
    case 'block': return t('fgv.block', { f: d.freshSoil, n: d.farms });
    case 'village': return d.village.replace('Synthetic village ', '');
    case 'plot': return t('fgv.plot', { ha: d.areaHa });
    case 'crop': return t('fgv.crop', { crop: ctx.lang === 'hi' ? (ctx._farm && ctx._farm.cropHi) || d.crop : d.crop, stage: ({ vegetative: ctx.lang === 'hi' ? 'वानस्पतिक वृद्धि' : 'vegetative', sowing: ctx.lang === 'hi' ? 'बुवाई' : 'sowing' })[d.stage] || d.stage });
    case 'soil': return t('soil.' + d.status) + (d.ageDays != null ? ' · ' + d.ageDays + (ctx.lang === 'hi' ? ' दिन' : ' d') : '');
    case 'survey': return d.newSownHa ? t('fgv.survey.ok', { ha: nf0(d.newSownHa) }) : t('fgv.survey.none');
    case 'weather': return d.rainfallDevPct != null ? t('fgv.weather.ok', { dev: d.rainfallDevPct }) : t('fgv.weather.none');
    case 'rule': return t('fgv.rule');
    case 'nutrient': return d.abstains ? t('fgv.nutrient.abstain') : t('fgv.nutrient.ok', { dap: nf(d.dapKgHa) });
    case 'demand': return t('fgv.demand', { p50: nf0(d.p50) });
    case 'dealer': return t('fgv.dealer', { t: nf0(d.shelfStockT) });
    case 'warehouse': return t('fgv.warehouse', { t: nf0(d.onHandT) });
    case 'plan': return d.planId ? t('fgv.plan.some', { st: t('plan.status.' + d.status), q: nf0(d.qtyT) }) : t('fgv.plan.none');
    case 'lot': return d.held.length ? t('fgv.lot.held', { h: d.held.length }) : d.lots.length ? t('fgv.lot.some', { n: d.lots.length }) : t('fgv.lot.none');
    case 'transit': return d.id ? d.id.replace('TR-', '') + ' · ' + d.state.replace('_', ' ') : t('fgv.transit.none');
    case 'receipt': return d.receipts.length ? t('fgv.receipt.some', { n: d.receipts.length }) : t('fgv.receipt.none');
    case 'service': return t('fgv.service', { n: d.total });
    default: return '';
  }
}
function fmtVal(ctx, k, v) {
  const t = ctx.t;
  if (v == null) return '—';
  if (typeof v === 'boolean') return t(v ? 'fgw.yes' : 'fgw.no');
  if (typeof v === 'number') return nf(v, Number.isInteger(v) ? 0 : 1);
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
  if (typeof v === 'object') return Object.entries(v).map(([a, b]) => a + ': ' + b).join(' · ') || '—';
  if (k === 'status' || k === 'grade') return tx(ctx, 'plan.status.' + v, tx(ctx, 'soil.' + v, String(v)));
  if (k === 'risk') return t('risk.' + v);
  return String(v);
}
/** Ancestors and descendants of a node, for path highlighting. */
function closure(edges, key) {
  const up = new Set(), down = new Set(), walk = (k, set, f, to) => edges.forEach(e => { if (e[f] === k && !set.has(e[to])) { set.add(e[to]); walk(e[to], set, f, to); } });
  walk(key, up, 'b', 'a'); walk(key, down, 'a', 'b'); return { up, down };
}
function layout(nodes) {
  const cols = {}; nodes.forEach(n => { (cols[n.layer] = cols[n.layer] || []).push(n); });
  const max = Math.max(...Object.values(cols).map(c => c.length)), pos = {};
  Object.keys(cols).forEach(L => { const col = cols[L], off = (max - col.length) * RH / 2; col.forEach((n, i) => { pos[n.key] = { x: X0 + L * CW, y: Y0 + off + i * RH }; }); });
  return { pos, w: X0 * 2 + 6 * CW + NW, h: Y0 + max * RH + 6, layers: Object.keys(cols).map(Number) };
}
function graphSvg(ctx, fgm, selKey) {
  const t = ctx.t, L = layout(fgm.nodes), cl = closure(fgm.edges, selKey), upS = new Set([selKey, ...cl.up]), dnS = new Set([selKey, ...cl.down]);
  const el = svg('svg', { viewBox: `0 0 ${L.w} ${L.h}`, class: 'fg2svg', role: 'group', 'aria-label': t('fgw.graph.aria') },
    svg('defs', {}, svg('marker', { id: 'fg2arr', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#52606d' })), svg('marker', { id: 'fg2arr-on', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#0b6b63' }))));
  L.layers.forEach(l => el.appendChild(svg('text', { x: X0 + l * CW + NW / 2, y: 16, 'text-anchor': 'middle', class: 'fg2col' }, t('fgw.layer.' + l))));
  fgm.edges.forEach(e => {
    const A = L.pos[e.a], B = L.pos[e.b], same = A.x === B.x, on = local.path && selKey && ((upS.has(e.a) && upS.has(e.b)) || (dnS.has(e.a) && dnS.has(e.b)));
    const x1 = same ? A.x + NW / 2 : A.x + NW, y1 = same ? (B.y > A.y ? A.y + NH : A.y) : A.y + NH / 2, x2 = same ? B.x + NW / 2 : B.x, y2 = same ? (B.y > A.y ? B.y : B.y + NH) : B.y + NH / 2;
    const d = same ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${x1 + 38},${y1} ${x2 - 38},${y2} ${x2},${y2}`;
    el.appendChild(svg('path', { d, class: 'fg2edge' + (on ? ' on' : local.path && selKey ? ' dim' : ''), 'marker-end': on ? 'url(#fg2arr-on)' : 'url(#fg2arr)' }));
  });
  fgm.nodes.forEach(n => {
    const p = L.pos[n.key], sel = n.key === selKey, rel = local.path && (cl.up.has(n.key) || cl.down.has(n.key)), val = nodeValue(ctx, n);
    el.appendChild(svg('g', { class: 'fg2node st-' + n.state + (sel ? ' sel' : rel ? ' rel' : local.path && selKey ? ' dim' : ''), tabindex: 0, role: 'button', 'data-fgnode': n.key, 'aria-pressed': sel ? 'true' : 'false', 'aria-label': t('fg.' + n.key) + ' — ' + t('fgstate.' + n.state) + ' — ' + val,
      onclick: () => ctx.select('fgNode', n.key), onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ctx.select('fgNode', n.key); } } },
      svg('title', {}, t('fg.' + n.key) + ': ' + val), svg('rect', { x: p.x, y: p.y, width: NW, height: NH, rx: 7, class: 'bx' }), svg('rect', { x: p.x, y: p.y, width: 5, height: NH, rx: 2, class: 'bar' }),
      svg('text', { x: p.x + 12, y: p.y + 19, class: 'fg2l' }, t('fg.' + n.key)), svg('text', { x: p.x + 12, y: p.y + 37, class: 'fg2v' }, val.length > 22 ? val.slice(0, 21) + '…' : val)));
  });
  return el;
}
function nodePanel(ctx, fgm, key) {
  const t = ctx.t, n = fgm.nodes.find(x => x.key === key) || fgm.nodes[0], byKey = Object.fromEntries(fgm.nodes.map(x => [x.key, x]));
  const chips = (arr, cls) => h('div', { class: 'chips' }, arr.length ? arr.map(k => h('button', { class: 'chip-b ' + cls, 'data-fgref': k, onclick: () => ctx.select('fgNode', k) }, t('fg.' + k))) : h('span', { class: 'hint' }, '—'));
  const rows = Object.entries(n.data).flatMap(([k, v]) => [h('dt', {}, tx(ctx, 'fgk.' + k, k)), h('dd', {}, fmtVal(ctx, k, v))]);
  return h('div', { class: 'fg2detail', 'data-fgdetail': n.key },
    h('h3', {}, t('fg.' + n.key) + ' ', badge(t('fgstate.' + n.state), 'st-' + n.state)),
    h('dl', {}, h('dt', {}, t('fgw.source')), h('dd', {}, ctx.lang === 'hi' ? String(n.origin).replace('(derived)', '(व्युत्पन्न)') : n.origin), h('dt', {}, t('fgd.asof')), h('dd', {}, n.asOfMin == null ? t('fgd.none') : fmtMin(n.asOfMin, ctx.lang)), h('dt', {}, t('fgd.access')), h('dd', {}, t('access.' + n.access))),
    h('h4', {}, t('fgw.values')), h('dl', { class: 'vals' }, rows),
    h('h4', {}, t('fgw.deps')), chips(n.deps, 'dep'), h('h4', {}, t('fgw.down')), chips(n.down, 'dn'),
    h('h4', {}, t('fgw.effect')), h('p', { class: 'effect' }, t('fg.' + n.key + '.down')));
}
function insightsPanel(ctx, fgm) {
  const t = ctx.t;
  return h('div', { class: 'ins', id: 'fg-insights' }, h('p', { class: 'hint' }, t('fgw.insights.note')), fgm.insights.length ? h('ul', { class: 'inslist' }, fgm.insights.map(i =>
    h('li', { class: 'ins-' + i.sev, 'data-ins': i.id }, h('span', { class: 'sev' }, t('sev.' + i.sev)), h('p', {}, t(i.key, i.p)),
      h('div', { class: 'row' }, i.refs.map(r => h('button', { class: 'chip-b', onclick: () => ctx.select('fgNode', r) }, t('fg.' + r))),
        i.act ? h('button', { class: 'btn sec', 'data-insact': i.act.route, onclick: () => ctx.nav(i.act.route) }, t('fgw.act.open', { r: t('nav.' + i.act.route) }) + ' · ' + t('fgw.owner', { r: t('role.' + i.act.role) })) : null)))) : h('p', { class: 'empty' }, t('fgw.noinsight')));
}
function kpis(ctx, fgm) {
  const t = ctx.t, by = k => fgm.nodes.find(n => n.key === k).data, w = by('warehouse'), dm = by('demand'), so = by('soil'), pl = by('plan'), d = by('district');
  const tl = (l, v, s, c) => U.tile(l, v, s, c);
  return h('div', { class: 'tiles fgk' }, tl(t('fgw.kpi.stock'), nf0(w.onHandT) + ' ' + t('unit.t'), t('col.issuable') + ' ' + nf0(w.issuableT)), tl(t('fgw.kpi.cover'), nf(d.coverDays) + ' ' + t('unit.days'), t('risk.' + d.risk), 'risk-' + d.risk),
    tl(t('fgw.kpi.p50'), nf0(dm.p50) + ' / ' + nf0(dm.p90), t('unit.t')), tl(t('fgw.kpi.soil'), t('soil.' + so.status), so.ageDays != null ? so.ageDays + ' ' + t('unit.days') : t('fgd.none')),
    tl(t('fgw.kpi.plan'), pl.planId ? t('plan.status.' + pl.status) : t('fgw.kpi.none'), pl.planId ? nf0(pl.qtyT) + ' / ' + nf0(pl.needT) + ' ' + t('unit.t') : ''));
}
function toolbar(ctx, st, fgm) {
  const t = ctx.t, hi = ctx.lang === 'hi', d = st.districts[fgm.district], b = st.blocks[fgm.block], c = st.cases[fgm.caseId];
  const dsel = U.select('fg-district', Object.values(st.districts).map(x => [x.id, hi ? x.hi : x.name]), fgm.district, v => ctx.selectMany({ district: v, block: null, caseId: null }), t('fgw.level.district'));
  const bsel = U.select('fg-block', Object.values(st.blocks).filter(x => x.districtId === fgm.district).map(x => [x.id, hi ? x.hi : x.name]), fgm.block, v => ctx.selectMany({ block: v, caseId: null }), t('fgw.pick.block'));
  const csel = U.select('fg-farm', Object.values(st.cases).filter(x => x.blockId === fgm.block).map(x => [x.id, x.id + ' · ' + (hi ? x.villageHi : x.village)]), fgm.caseId, v => ctx.selectMany({ caseId: v }), t('fgw.pick.farm'));
  const input = h('input', { type: 'search', id: 'fg-search', class: 'fg-search', placeholder: t('fgw.search'), 'aria-label': t('fgw.search'), autocomplete: 'off', value: local.q, 'aria-controls': 'fg-results' });
  const list = h('ul', { class: 'fg-results', id: 'fg-results', role: 'listbox', hidden: !local.q || null });
  const paint = () => { list.hidden = !local.q; list.replaceChildren(...(local.results.length ? local.results.map(r => h('li', { role: 'option' }, h('button', { class: 'link', 'data-res': r.type + ':' + r.id, onclick: () => { local.q = ''; local.results = []; ctx.selectMany(Object.assign({ caseId: null, block: null }, r.sel, r.type === 'lot' ? { fgNode: 'lot' } : r.type === 'plan' ? { fgNode: 'plan' } : r.type === 'warehouse' || r.type === 'dealer' ? { fgNode: r.type } : {})); } }, h('span', { class: 'rt' }, tx(ctx, 'node.' + r.type, tx(ctx, 'fgw.level.' + r.type, r.type))), ' ' + r.label))) : [h('li', { class: 'hint' }, t('fgw.search.none'))])); };
  input.addEventListener('input', () => { local.q = input.value; local.results = FG.search(st, local.q, ctx.lang); paint(); }); if (local.q) paint();
  const crumb = h('nav', { class: 'crumbs', 'aria-label': t('fgw.crumb.aria') }, h('button', { class: 'link', 'data-crumb': 'state', onclick: () => ctx.clearSel() }, t('fgw.crumb.state')), ' › ',
    h('button', { class: 'link', 'data-crumb': 'district', onclick: () => ctx.selectMany({ block: null, caseId: null }) }, hi ? d.hi : d.name), ' › ', h('button', { class: 'link', 'data-crumb': 'block', onclick: () => ctx.selectMany({ caseId: null }) }, hi ? b.hi : b.name), ' › ', h('span', { 'aria-current': 'location', 'data-crumb': 'farm' }, c.id + ' · ' + (hi ? c.villageHi : c.village)));
  return h('div', { class: 'fg-toolbar' }, crumb, h('div', { class: 'fg-controls' }, U.field(t('filters.grade'), U.select('f-grade', S.GRADES.map(x => [x, x]), ctx.filters.grade, v => ctx.setFilter('grade', v))), U.field(t('fgw.level.district'), dsel), U.field(t('fgw.pick.block'), bsel), U.field(t('fgw.pick.farm'), csel),
    h('div', { class: 'field fg-searchf' }, h('label', { for: 'fg-search' }, t('fgw.search')), input, list),
    h('button', { class: 'btn sec', id: 'fg-fit', onclick: () => { g.URV.map.fit(ctx); } }, t('map.fit'))));
}
/* "What does FarmGraph do?" - the purpose in one sentence, the fourteen evidence links it joins, and the honest geography statement. */
const CHAIN = [['Geography', 'भूगोल'], ['Agricultural holdings', 'कृषि जोत'], ['Crop and season', 'फसल एवं मौसम'], ['Soil evidence', 'मृदा साक्ष्य'], ['Weather', 'मौसम'], ['Nutrient requirement', 'पोषक आवश्यकता'], ['Fertilizer demand', 'उर्वरक मांग'],
  ['Dealer availability', 'विक्रेता उपलब्धता'], ['Warehouse inventory', 'गोदाम स्टॉक'], ['Quality evidence', 'गुणवत्ता साक्ष्य'], ['Transportation', 'परिवहन'], ['Allocation', 'आवंटन'], ['Farmer receipt', 'किसान प्राप्ति'], ['Future crop outcomes', 'भविष्य के फसल परिणाम']];
function explain(ctx) {
  const hi = ctx.lang === 'hi', PV = g.URV.prov, last = CHAIN.length - 1;
  return h('section', { class: 'panel fg-explain', id: 'fg-explain', 'aria-labelledby': 'fg-explain-h' },
    h('h2', { id: 'fg-explain-h' }, h('span', { lang: 'hi' }, 'फार्मग्राफ क्या करता है?'), ' ', h('small', { lang: 'en' }, 'What does FarmGraph do?')),
    h('p', {}, hi ? 'खंडित कृषि और आपूर्ति-शृंखला साक्ष्य को जोड़ता है, ताकि निर्णय किसी खेत, फसल, जिले और वितरण नेटवर्क के पूरे संदर्भ से लिए जा सकें।' : 'Connects fragmented agricultural and supply-chain evidence so decisions can be made using the complete context of a farm, crop, district and distribution network.'),
    h('ol', { class: 'fg-chain', 'aria-label': hi ? 'फार्मग्राफ की कड़ियाँ' : 'The links FarmGraph joins' }, CHAIN.map((c, i) => h('li', { class: i === last ? 'future' : '' }, hi ? c[1] : c[0], i === last ? h('span', {}, ' ', PV.chip(ctx, 'PLANNED')) : null))),
    h('p', { class: 'hint' }, PV.chip(ctx, 'SYNTH'), PV.chip(ctx, 'IMPL'), ' ', hi ? 'भूगोल सार्वजनिक संदर्भ पर आधारित अनुमानित निर्देशांक है; खेत, गोदाम और रिकॉर्ड काल्पनिक हैं। कोई आधिकारिक जिला या भू-अभिलेख सीमा, या खेत का स्वामित्व नहीं दर्शाया गया है।' : 'Geography uses approximate public coordinates; farms, warehouses and records are fictional. No official district or cadastral boundary and no farm ownership is shown.'));
}
V.graph = function (ctx) {
  const t = ctx.t, st = ctx.state(), gr = ctx.filters.grade, fgm = FG.build(st, { district: ctx.sel.district, block: ctx.sel.block, caseId: ctx.sel.caseId }, gr);
  ctx._farm = st.cases[fgm.caseId];
  const selKey = fgm.nodes.some(n => n.key === ctx.sel.fgNode) ? ctx.sel.fgNode : 'demand';
  const zoomBtns = h('div', { class: 'fg2tools' }, h('button', { class: 'btn sec', 'aria-label': t('fgw.zoom.out'), id: 'fg-zout', onclick: () => { local.zoom = Math.max(0, (local.zoom || 0) - 1); ctx.render(); } }, '−'), h('button', { class: 'btn sec', id: 'fg-zfit', onclick: () => { local.zoom = 0; ctx.render(); } }, t('fgw.zoom.fit')),
    h('button', { class: 'btn sec', 'aria-label': t('fgw.zoom.in'), id: 'fg-zin', onclick: () => { local.zoom = Math.min(ZOOMS.length - 1, (local.zoom || 0) + 1); ctx.render(); } }, '+'),
    h('label', { class: 'chk' }, h('input', { type: 'checkbox', id: 'fg-path', checked: local.path, onchange: e => { local.path = e.target.checked; ctx.render(); } }), ' ' + t('fgw.path')));
  const gsvg = graphSvg(ctx, fgm, selKey); gsvg.style.width = (ZOOMS[local.zoom || 0] * 100) + '%';
  const drawer = h('aside', { class: 'fg-drawer' + (local.drawer ? ' open' : ''), id: 'fg-drawer', 'aria-label': t('fgw.context') }, h('div', { class: 'row fg-drawerhd' }, h('strong', {}, t('fgw.context')), h('button', { class: 'btn sec fg-close', onclick: () => { local.drawer = false; ctx.render(); } }, t('fgw.drawer.close'))), nodePanel(ctx, fgm, selKey));
  const farms = Object.values(st.cases).filter(c => c.blockId === fgm.block), hi = ctx.lang === 'hi';
  return h('div', { class: 'fgws', 'data-district': fgm.district, 'data-block': fgm.block, 'data-farm': fgm.caseId },
    explain(ctx), toolbar(ctx, st, fgm), kpis(ctx, fgm),
    h('div', { class: 'fg-top' }, h('section', { class: 'panel fg-mappanel', id: 'fgmap', 'aria-label': t('map.title') }, h('div', { class: 'mapslot full', id: 'mapslot-fg' }), h('p', { class: 'hint' }, t('map.basemap.note'))),
      h('div', { class: 'fg-side' }, panel(t('fgw.insights'), insightsPanel(ctx, fgm), { id: 'fginsp' }),
        panel(t('fgw.farmlist'), h('ul', { class: 'farmlist' }, farms.map(c => h('li', { class: c.id === fgm.caseId ? 'sel' : '' }, h('button', { class: 'link', 'data-farm-pick': c.id, onclick: () => ctx.selectMany({ caseId: c.id }) }, c.id + ' · ' + (hi ? c.cropHi : c.crop)), ' ', badge(t('soil.' + g.URV.engine.soilStatus(st, c)), 'soil-' + g.URV.engine.soilStatus(st, c))))), { id: 'fgfarms' }))),
    h('div', { class: 'fg-bottom' }, panel(t('fgw.graph'), h('div', {}, zoomBtns, h('div', { class: 'fg2wrap', tabindex: 0, role: 'region', 'aria-label': t('fgw.graph') }, gsvg), h('p', { class: 'hint' }, t('fgw.scroll') + ' ' + t('fgw.noplot')),
        h('details', { class: 'fglistbox' }, h('summary', {}, t('fgw.list')), h('ul', { class: 'fglist' }, fgm.nodes.map(n => h('li', {}, h('button', { class: 'link', 'data-fgbtn': n.key, onclick: () => ctx.select('fgNode', n.key) }, t('fg.' + n.key) + ' — ' + t('fgstate.' + n.state) + ' — ' + nodeValue(ctx, n))))))), { id: 'graphp' }),
      h('div', { class: 'fg-ctxwrap' }, h('button', { class: 'btn fg-open', id: 'fg-drawer-open', onclick: () => { local.drawer = true; ctx.render(); } }, t('fgw.drawer.open')), drawer)));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
