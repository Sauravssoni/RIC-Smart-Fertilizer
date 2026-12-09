/* "My workspace": a distinct home per stakeholder role, all reading the one shared state. Preview roles only (no authentication);
 * what a role may do is read from the engine's own permission table, not hard-coded here. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine;
const { h, nf0, badge, panel, table, tile, fmtMin } = U;
const local = { district: null, lotReason: '', lotRef: '' };

/** Head of a signed-in (simulated) officer's workspace: who, where, what they may do, and the figures they read first. */
function officerHead(ctx, can, cant) {
  const off = ctx.officer; can = can.filter(a => !(off.hideCan || []).includes(a)); /* the dealer's legacy transfer permission stays in the engine so old logs replay, but is not this seat's work */
  const O = g.URV.officers, i = ctx.lang === 'hi' ? 1 : 0, L = (en, h2) => (i ? h2 : en), t = ctx.t;
  const brief = O.briefing(ctx.state(), ctx.role, ctx.filters.grade || 'DAP'), chip = (k, v, cls) => h('span', { class: 'ofc-chip' + (cls ? ' ' + cls : '') }, h('small', {}, k), ' ', v);
  return h('section', { class: 'ofc', id: 'wk-head', 'aria-label': L('Officer workspace', 'अधिकारी कार्यक्षेत्र') },
    h('div', { class: 'ofc-id' }, h('span', { class: 'ofc-av', 'aria-hidden': 'true' }, off.name[i].slice(0, 1)), h('div', {}, h('h2', { class: 'ofc-n' }, off.name[i]), h('p', { class: 'ofc-d' }, off.desig[i]), h('p', { class: 'hint' }, off.unit[i]))),
    h('div', { class: 'ofc-meta' }, chip(L('Jurisdiction', 'अधिकार-क्षेत्र'), off.juris.label[i], 'j'), chip(L('Fictional seat', 'काल्पनिक सीट'), off.ref), chip(L('Session', 'सत्र'), L('Simulated, this browser only', 'सिमुलेटेड, केवल इस ब्राउज़र में'), 'w')),
    h('p', { class: 'ofc-entry' }, off.entry[i]),
    brief.length ? h('div', { class: 'tiles ofc-tiles', id: 'wk-brief' }, brief.map(b => tile(i ? b.hi : b.en, b.v, b.sub))) : null,
    h('div', { class: 'ofc-perm' }, h('p', {}, h('strong', {}, L('Can: ', 'कर सकता है: ')), can.length ? can.map(a => t('act.' + a)).join(' · ') : L('read only, no operational actions', 'केवल देखना, कोई संचालन कार्रवाई नहीं')),
      h('details', { class: 'hint' }, h('summary', {}, L('What this seat cannot do', 'यह सीट क्या नहीं कर सकती')), h('ul', {}, off.cannot.map(c => h('li', {}, c[i]))), h('p', {}, L('Also refused by the engine for this role: ', 'इस भूमिका के लिए इंजन द्वारा अस्वीकृत: ') + cant.map(a => t('act.' + a)).join(' · ')))));
}

V.work = function (ctx) {
  const t = ctx.t, st = ctx.state(), role = ctx.role, hi = ctx.lang === 'hi', L = (en, h2) => hi ? h2 : en, gr = ctx.filters.grade || 'DAP';
  const dn = id => P.distName(ctx, id), rows = E.districtRows(st, gr, 1), by = id => rows.find(r => r.districtId === id);
  const open = Object.values(st.tasks).filter(x => x.status === 'OPEN' && role !== 'all' && ctx.owns(x));
  const can = Object.keys(E.ACTIONS).filter(a => E.ACTIONS[a].roles.includes(role)), cant = Object.keys(E.ACTIONS).filter(a => !E.ACTIONS[a].roles.includes(role));
  const head = ctx.officer ? officerHead(ctx, can, cant) : panel(t('role.' + role), h('div', {}, h('p', { class: 'hint' }, t('role.previewNote')),
    h('p', {}, h('strong', {}, L('Can: ', 'कर सकता है: ')), can.length ? can.map(a => t('act.' + a)).join(' · ') : L('read only, no operational actions', 'केवल देखना, कोई संचालन कार्रवाई नहीं')),
    h('details', { class: 'hint' }, h('summary', {}, L('What this role cannot do', 'यह भूमिका क्या नहीं कर सकती')), h('p', {}, cant.map(a => t('act.' + a)).join(' · ')))), { id: 'wk-head' });
  const tasks = panel(L('My open tasks', 'मेरे खुले कार्य') + ' (' + open.length + ')', open.length ? open.slice(0, 8).map(x => P.taskCard(ctx, x)) : h('p', { class: 'empty' }, t('empty.tasks')), { id: 'wk-tasks', class: 'wide' });
  const go = (r, label) => h('button', { class: 'btn sec', 'data-wk-go': r, onclick: () => ctx.nav(r) }, label);
  let body = [];
  if (role === 'state') {
    const sorted = rows.slice().sort((a, b) => a.cover - b.cover).slice(0, 8), crit = rows.filter(r => r.risk === 'critical').length;
    const plans = Object.values(st.plans).filter(p => !p.seed);
    body = [h('div', { class: 'tiles' }, tile(L('Critical districts', 'गंभीर जिले'), crit, gr), tile(L('Awaiting my approval', 'स्वीकृति लंबित'), open.filter(x => x.type === 'TRANSFER_APPROVE').length), tile(L('Partial plans', 'आंशिक योजनाएँ'), plans.filter(p => p.partial && ['PROPOSED', 'RECOMMENDED'].includes(p.status)).length), tile(L('Approved, not yet moving', 'स्वीकृत, अभी रवाना नहीं'), plans.filter(p => p.status === 'APPROVED').length)),
      panel(L('Lowest cover first', 'सबसे कम कवर पहले'), table([{ label: t('col.district') }, { label: L('Warehouse cover (d)', 'गोदाम कवर (दिन)'), num: true }, { label: L('Network cover (d)', 'नेटवर्क कवर (दिन)'), num: true }, { label: t('col.risk') }, { label: t('col.p90'), num: true }, { label: t('col.tasks'), num: true }], sorted.map(r => h('tr', { 'data-wk-d': r.districtId }, h('th', { scope: 'row' }, h('button', { class: 'link', onclick: () => { ctx.selectMany({ district: r.districtId, block: null, caseId: null }); ctx.nav('graph'); } }, dn(r.districtId))), h('td', { class: 'num' }, r.cover.toFixed(1)), h('td', { class: 'num', 'data-net-cover': r.netCover.toFixed(1) }, r.netCover.toFixed(1)), h('td', {}, badge(t('risk.' + r.risk), r.risk === 'critical' ? 'bad' : r.risk === 'watch' ? 'warn' : 'ok')), h('td', { class: 'num' }, nf0(r.week.hi)), h('td', { class: 'num' }, r.openTasks))), { dense: true, caption: L('Lowest cover first', 'सबसे कम कवर पहले') }), { id: 'wk-state' }), tasks];
  } else if (role === 'district') {
    const d = local.district && st.districts[local.district] ? local.district : (ctx.sel.district || (open[0] && open[0].districtId) || 'JAI'), m = by(d), mine = open.filter(x => x.districtId === d);
    const needs = Object.values(st.cases).filter(c => c.districtId === d && E.soilStatus(st, c) !== 'FRESH');
    body = [null,
      h('div', { class: 'tiles' }, tile(L('Warehouse cover (days)', 'गोदाम कवर (दिन)'), m.cover.toFixed(1), badge(t('risk.' + m.risk))), tile(L('Network cover (days)', 'नेटवर्क कवर (दिन)'), m.netCover.toFixed(1), L('warehouse + dealer shelves', 'गोदाम + विक्रेता शेल्फ')), tile(L('Warehouse stock', 'गोदाम स्टॉक'), nf0(m.stock) + ' t'), tile(L('On dealer shelves', 'विक्रेता शेल्फ पर'), nf0(m.shelf) + ' t'), tile(L('Demand P50 / P90 (wk)', 'माँग P50 / P90 (सप्ताह)'), nf0(m.week.mid) + ' / ' + nf0(m.week.hi)), tile(L('Open tasks here', 'यहाँ खुले कार्य'), mine.length)),
      panel(L('Farms needing a soil retest', 'मृदा पुनः जाँच वाले खेत'), table([{ label: t('col.id') }, { label: t('col.status') }, { label: t('col.actions') }], needs.map(c => h('tr', {}, h('th', { scope: 'row' }, c.id), h('td', {}, badge(E.soilStatus(st, c))), h('td', {}, h('button', { class: 'btn sec', 'data-do': 'request_refresh', onclick: () => ctx.act('request_refresh', { caseId: c.id }) }, t('act.request_refresh'))))), { dense: true, empty: L('All farms have fresh soil evidence.', 'सभी खेतों के पास ताज़ा मृदा प्रमाण है।') }), { id: 'wk-soil' }),
      panel(L('Service requests', 'सेवा अनुरोध'), h('p', {}, Object.entries(st.serviceRequests[d] || {}).map(([k, v]) => k + ': ' + v).join(' · ') || '—'), { id: 'wk-sr' }), tasks];
  } else if (role === 'dealer') {
    const w = E.whOf(local.district || ctx.sel.district || (open[0] && open[0].districtId) || (st.transit.find(x => x.state === 'IN_TRANSIT') ? E.distOf(st.transit.find(x => x.state === 'IN_TRANSIT').to) : null) || 'JAI'), d = E.distOf(w), m = by(d);
    const inc = st.transit.filter(x => x.to === w && x.state === 'IN_TRANSIT'), off = !!st.offline.dealer, q = (st.offlineQueue.dealer || []).length;
    body = [null,
      h('div', { class: 'tiles' }, tile(L('On hand', 'उपलब्ध स्टॉक'), nf0(m.stock) + ' t', w), tile(L('Inbound trucks', 'आ रही गाड़ियाँ'), inc.length), tile(L('Device', 'डिवाइस'), off ? L('Offline', 'ऑफ़लाइन') : L('Online', 'ऑनलाइन'), q + ' ' + L('queued', 'कतार में')), tile(L('Lots held', 'रोके गए लॉट'), Object.values(st.lotStatus).filter(x => x.status === 'HELD').length)),
      !ctx.can('set_offline') ? null : h('div', { class: 'row' }, h('button', { class: 'btn sec', id: 'wk-offline', 'data-do': 'set_offline', onclick: () => ctx.act('set_offline', { offline: !off }) }, off ? L('Go online', 'ऑनलाइन करें') : L('Simulate offline', 'ऑफ़लाइन अनुकरण')), q || off ? h('button', { class: 'btn sec', 'data-do': 'sync_queue', onclick: () => ctx.act('sync_queue', {}) }, t('act.sync_queue')) : null),
      panel(L('Incoming deliveries', 'आने वाली आपूर्ति'), table([{ label: t('col.id') }, { label: t('col.qty'), num: true }, { label: t('col.eta') }, { label: t('col.actions') }], inc.map(x => h('tr', {}, h('th', { scope: 'row' }, x.id), h('td', { class: 'num' }, nf0(x.qty)), h('td', {}, fmtMin(x.etaMin, ctx.lang)), h('td', {}, h('button', { class: 'btn', 'data-do': 'receive', onclick: () => ctx.act('receive', { transitId: x.id }) }, t('act.receive'))))), { dense: true, empty: L('Nothing inbound.', 'कुछ आ नहीं रहा।') }), { id: 'wk-in' }), tasks, h('p', {}, go('stock', t('nav.stock')))];
  } else if (role === 'qc') {
    const lots = Object.entries(st.stock).flatMap(([w, gs]) => Object.entries(gs).flatMap(([grd, ls]) => ls.map(l => ({ w, grd, id: l.id, qty: l.qty, s: (st.lotStatus[l.id] || {}).status || 'CLEAR' })))).filter(l => l.grd === gr).sort((a, b) => (a.s === 'HELD' ? -1 : 0) - (b.s === 'HELD' ? -1 : 0)).slice(0, 14);
    body = [h('div', { class: 'tiles' }, tile(L('Lots on hold', 'रोके गए लॉट'), Object.values(st.lotStatus).filter(x => x.status === 'HELD').length), tile(L('Open QC reviews', 'खुली गुणवत्ता समीक्षाएँ'), open.length), tile(L('Routes on hold', 'रोके गए मार्ग'), Object.keys(st.routeHolds).length)),
      panel(L('Lots', 'लॉट'), h('div', {}, h('div', { class: 'row' }, U.field(L('Reason / note (min 3 characters)', 'कारण / टिप्पणी (कम से कम 3 अक्षर)'), h('input', { id: 'wk-reason', type: 'text', value: local.lotReason, oninput: e => { local.lotReason = e.target.value; } })), U.field(L('Sample reference (to clear)', 'नमूना संदर्भ (हटाने के लिए)'), h('input', { id: 'wk-ref', type: 'text', value: local.lotRef, oninput: e => { local.lotRef = e.target.value; } }))),
        table([{ label: t('col.lot') }, { label: t('col.warehouse') }, { label: t('col.qty'), num: true }, { label: t('col.status') }, { label: t('col.actions') }], lots.map(l => h('tr', { 'data-lot': l.id }, h('th', { scope: 'row' }, l.id), h('td', {}, l.w), h('td', { class: 'num' }, nf0(l.qty)), h('td', {}, badge(l.s, l.s === 'HELD' ? 'bad' : 'ok')), h('td', {}, l.s === 'HELD' ? h('button', { class: 'btn sec', 'data-do': 'clear_lot', onclick: () => ctx.act('clear_lot', { lotId: l.id, note: local.lotReason, sampleRef: local.lotRef }) }, t('act.clear_lot')) : h('button', { class: 'btn danger', 'data-do': 'hold_lot', onclick: () => ctx.act('hold_lot', { lotId: l.id, reason: local.lotReason }) }, t('act.hold_lot'))))), { dense: true }), h('p', { class: 'hint' }, L('Holding a lot makes any approved plan using it stale until it is revalidated.', 'लॉट रोकने पर उसे उपयोग करने वाली स्वीकृत योजना अमान्य हो जाती है जब तक पुनः पुष्टि न हो।'))), { id: 'wk-lots' }), tasks];
  } else if (role === 'research') {
    const cs = Object.values(st.cases), cnt = k => cs.filter(c => E.soilStatus(st, c) === k).length;
    body = [h('div', { class: 'tiles' }, tile(L('Farms with fresh soil', 'ताज़ा मृदा वाले खेत'), cnt('FRESH')), tile(L('Stale soil', 'पुरानी मृदा'), cnt('STALE')), tile(L('No soil record (abstain)', 'मृदा रिकॉर्ड नहीं (संयम)'), cnt('NO_DATA'))),
      panel(L('Research intelligence is separate from recommendations', 'अनुसंधान जानकारी अनुशंसा से अलग है'), h('div', {}, h('p', {}, L('This workspace is read-only. Trial analysis and the Nutrient Discovery Lab are exploratory; nothing here authorises a dose, a transfer or a release.', 'यह कार्यक्षेत्र केवल पढ़ने के लिए है। परीक्षण विश्लेषण और पोषक खोज प्रयोगशाला खोजपरक हैं; यहाँ से कोई मात्रा, स्थानांतरण या रिलीज़ अधिकृत नहीं होता।')), h('div', { class: 'row' }, go('models', t('nav.models')), go('graph', t('nav.graph')))), { id: 'wk-res' }),
      panel(L('Soil evidence by district', 'जिलेवार मृदा प्रमाण'), table([{ label: t('col.district') }, { label: 'FRESH', num: true }, { label: 'STALE', num: true }, { label: 'NO_DATA', num: true }], Object.values(st.districts).map(x => h('tr', {}, h('th', { scope: 'row' }, dn(x.id)), ...['FRESH', 'STALE', 'NO_DATA'].map(k => h('td', { class: 'num' }, cs.filter(c => c.districtId === x.id && E.soilStatus(st, c) === k).length)))), { dense: true }), { id: 'wk-soil-d' })];
  }
  else body = role === 'all' ? [] : [tasks];
  const X = g.URV.workX && g.URV.workX[role] ? g.URV.workX[role](ctx) : [];
  return h('div', { class: 'cols one wk wk-' + role }, head, ...X, ...body);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
