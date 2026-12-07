/* Stock & lots: ledger/conservation, warehouse lots, QC holds, in-transit lots, dealer offline queue. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine, S = g.URV.seed;
const { h, nf, nf0, badge, panel, table, fmtMin } = U;
const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };

V.stock = function (ctx) {
  const t = ctx.t, st = ctx.state(), gr = ctx.filters.grade, lang = ctx.lang, cons = E.conservation(st), role = ctx.role;
  const ledger = S.GRADES.map(k => { const c = cons.grades[k], l = st.ledger[k]; return h('tr', { 'data-grade': k, 'data-ok': c.ok }, h('th', { scope: 'row' }, k), h('td', { class: 'num' }, nf0(l.opening)), h('td', { class: 'num' }, nf(l.adjustments)), h('td', { class: 'num' }, nf0(c.onHand)), h('td', { class: 'num' }, nf0(c.inTransit)), h('td', { class: 'num' }, nf0(c.expected)), h('td', {}, badge(c.ok ? t('cons.ok') : t('cons.bad'), c.ok ? 'ok' : 'bad'))); });
  const whRows = Object.keys(st.stock).map(w => { const m = E.metrics(st, E.distOf(w), gr, 1), prov = st.provisional[w] && st.provisional[w][gr];
    return h('tr', { 'data-wh': w }, h('th', { scope: 'row' }, P.nodeName(ctx, w)), h('td', { class: 'num' }, nf0(m.stock)), h('td', { class: 'num' }, nf0(m.issuable)), h('td', { class: 'num' }, prov == null ? '—' : nf0(prov)), h('td', { class: 'num' }, nf(m.cover)), h('td', {}, badge(t('risk.' + m.risk), U.riskCls[m.risk]))); });
  const lotsSel = ctx.sel.node && st.stock[ctx.sel.node] ? ctx.sel.node : 'WH-' + (ctx.sel.district || 'SIK'), lots = E.lotsAt(st, lotsSel, gr);
  const lotRows = lots.map(l => { const x = st.lotStatus[l.id], s = x ? x.status : 'AVAILABLE', qcId = 'q-' + l.id;
    return h('tr', { 'data-lot': l.id, 'data-lotstatus': s }, h('th', { scope: 'row' }, l.id), h('td', { class: 'num' }, nf0(l.qty)), h('td', {}, badge(t('lot.' + s), s === 'AVAILABLE' || s === 'CLEARED' ? 'ok' : 'bad'), x && x.reason ? ' ' + x.reason : '', x && x.note ? ' ' + x.note : ''),
      h('td', {}, role === 'qc' ? h('div', { class: 'inline' }, h('input', { id: qcId, type: 'text', 'aria-label': t('task.noteReason'), placeholder: t('task.noteReason') }), h('input', { id: qcId + '-ref', type: 'text', 'aria-label': t('task.sampleRef'), placeholder: t('task.sampleRef') }),
        h('button', { class: 'btn sec', 'data-do': 'hold_lot', onclick: () => ctx.act('hold_lot', { lotId: l.id, reason: val(qcId) }) }, t('act.hold_lot')), h('button', { class: 'btn sec', 'data-do': 'clear_lot', onclick: () => ctx.act('clear_lot', { lotId: l.id, note: val(qcId), sampleRef: val(qcId + '-ref') }) }, t('act.clear_lot'))) : '—'));
  });
  const trRows = st.transit.map(x => { const R = x.state === 'IN_TRANSIT' ? E.canReceive(st, x) : [], held = st.routeHolds[E.corridor(x.from, x.to)];
    return h('tr', { 'data-transit': x.id, 'data-state': x.state }, h('th', { scope: 'row' }, x.id), h('td', {}, P.nodeName(ctx, x.from) + ' → ' + P.nodeName(ctx, x.to)), h('td', { class: 'num' }, nf0(x.qty) + ' ' + x.grade), h('td', {}, x.lots.map(l => l.id).join(', ')), h('td', {}, fmtMin(x.etaMin, lang)),
      h('td', {}, badge(t('transit.' + x.state), x.state === 'RECEIVED' ? 'ok' : 'info'), held ? ' ' + badge(t('route.HELD'), 'bad') : '', R.length ? h('small', { class: 'hint' }, ' ' + R.map(r => t('reason.' + r)).join(', ')) : null),
      h('td', {}, x.state === 'IN_TRANSIT' && role === 'qc' ? (held ? h('button', { class: 'btn sec', 'data-do': 'clear_route', onclick: () => ctx.act('clear_route', { from: x.from, to: x.to, note: val('rt-note') || '' }) }, t('act.clear_route')) : h('button', { class: 'btn sec', 'data-do': 'hold_route', onclick: () => ctx.act('hold_route', { from: x.from, to: x.to, reason: val('rt-note') || '' }) }, t('act.hold_route'))) : '', x.state === 'IN_TRANSIT' && role === 'dealer' ? h('button', { class: 'btn', 'data-do': 'receive', 'data-transit': x.id, onclick: () => ctx.act('receive', { transitId: x.id }) }, t('act.receive')) : ''));
  });
  const q = st.offlineQueue.dealer || [];
  const dealerDev = h('div', {}, h('p', { class: 'meta' }, t('dev.state', { s: st.offline.dealer ? t('dev.offline') : t('dev.online'), n: q.length })),
    role === 'dealer' ? h('div', { class: 'row' }, h('button', { class: 'btn sec', id: 'toggleOffline', onclick: () => ctx.act('set_offline', { offline: !st.offline.dealer }) }, st.offline.dealer ? t('dev.goOnline') : t('dev.goOffline')), h('button', { class: 'btn', id: 'syncQueue', disabled: st.offline.dealer || !q.length, onclick: () => ctx.act('sync_queue', {}) }, t('dev.sync'))) : h('small', { class: 'hint' }, t('gate.switch', { roles: t('role.dealer') })),
    h('ul', { class: 'queue' }, q.map(e => h('li', { 'data-key': e.key }, h('code', {}, e.key), ' ', badge(e.origin === 'SIM_DEVICE' ? t('dev.simulated') : t('dev.queued')), ' ', fmtMin(e.queuedMin, lang)))), h('small', { class: 'hint' }, t('dev.note')));
  return h('div', { class: 'cols one' },
    panel(t('stock.ledger'), h('div', {}, table([{ label: t('col.grade') }, { label: t('ledger.opening'), num: true }, { label: t('ledger.adj'), num: true }, { label: t('ledger.onhand'), num: true }, { label: t('ledger.transit'), num: true }, { label: t('ledger.expected'), num: true }, { label: t('col.status') }], ledger, { dense: true, caption: t('stock.ledger') }), h('p', { class: 'hint' }, t('stock.ledger.rule'))), { id: 'ledger' }),
    panel(t('stock.wh', { g: gr }), h('div', {}, U.field(t('filters.grade'), U.select('f-grade', S.GRADES.map(x => [x, x]), gr, v => ctx.setFilter('grade', v))), table([{ label: t('col.warehouse') }, { label: t('col.onhand'), num: true }, { label: t('col.issuable'), num: true }, { label: t('col.provisional'), num: true }, { label: t('col.cover'), num: true }, { label: t('col.risk') }], whRows, { dense: true, caption: t('stock.wh', { g: gr }) })), { id: 'wh' }),
    panel(t('stock.lots', { wh: P.nodeName(ctx, lotsSel), g: gr }), h('div', {}, role === 'qc' ? h('p', { class: 'hint' }, t('stock.qc.hint')) : h('p', { class: 'hint' }, t('gate.switch', { roles: t('role.qc') })), table([{ label: t('col.lot') }, { label: t('col.qty'), num: true }, { label: t('col.status') }, { label: t('col.actions') }], lotRows, { dense: true, caption: t('stock.lots', { wh: lotsSel, g: gr }) })), { id: 'lots' }),
    panel(t('stock.transit'), h('div', {}, role === 'qc' ? U.field(t('task.noteReason'), h('input', { id: 'rt-note', type: 'text' })) : null, table([{ label: t('col.transit') }, { label: t('col.route') }, { label: t('col.qty'), num: true }, { label: t('col.lots') }, { label: t('col.eta') }, { label: t('col.status') }, { label: t('col.actions') }], trRows, { dense: true, caption: t('stock.transit') })), { id: 'transit' }),
    panel(t('stock.device'), dealerDev, { id: 'device' }));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
