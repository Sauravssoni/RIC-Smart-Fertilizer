/* Decision inbox (role tasks), transfer plans register and case-witness download. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, P = g.URV.parts, E = g.URV.engine;
const { h, nf0, badge, panel, table, fmtMin } = U;

V.inbox = function (ctx) {
  const t = ctx.t, st = ctx.state(), role = ctx.role, vis = x => role === 'all' || x.ownerRole === role;
  const open = Object.values(st.tasks).filter(x => x.status === 'OPEN' && vis(x)), done = Object.values(st.tasks).filter(x => x.status !== 'OPEN' && vis(x)).slice(-6).reverse();
  const order = ['COUNT_RECONCILE', 'QC_REVIEW', 'ROUTE_REVIEW', 'TRANSFER_APPROVE', 'DISPATCH', 'RECEIPT', 'TRANSFER_RECOMMEND', 'PARTIAL_PLAN', 'SOIL_RETEST'];
  open.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || (a.id < b.id ? -1 : 1));
  const plans = Object.values(st.plans).filter(p => !p.seed).reverse();
  const planRows = plans.map(p => h('tr', { 'data-plan': p.id, 'data-status': p.status, class: ctx.sel.plan === p.id ? 'sel' : '' }, h('th', { scope: 'row' }, p.id), h('td', {}, P.distName(ctx, p.districtId) + ' · ' + p.grade), h('td', { class: 'num' }, nf0(p.qty) + (p.partial ? ' (+' + nf0(p.unserved) + ' ' + t('plan.unserved') + ')' : '')), h('td', {}, badge(t('plan.status.' + p.status))),
    h('td', {}, ['IN_TRANSIT', 'RECEIVED'].includes(p.status) ? h('button', { class: 'btn sec', 'data-witness': p.id, onclick: () => ctx.exportWitness(p.id) }, t('wit.download')) : '—')));
  return h('div', { class: 'cols one' },
    panel(t('inbox.title', { role: t('role.' + role) }), h('div', {}, role === 'all' ? h('p', { class: 'note' }, t('inbox.evaluator')) : null,
      open.length ? open.map(x => P.taskCard(ctx, x)) : h('p', { class: 'empty' }, t('empty.tasks')), h('div', { class: 'foot' }, h('small', { class: 'hint' }, t('inbox.chain')))), { id: 'tasks', class: 'wide' }),
    panel(t('inbox.plans'), table([{ label: t('col.plan') }, { label: t('col.district') }, { label: t('col.qty'), num: true }, { label: t('col.status') }, { label: t('col.witness') }], planRows, { dense: true, empty: t('empty.plans'), caption: t('inbox.plans') }), { id: 'plans' }),
    ctx.sel.plan && st.plans[ctx.sel.plan] ? panel(t('inbox.planDetail'), P.planCard(ctx, st.plans[ctx.sel.plan]), { id: 'plandetail' }) : null,
    done.length ? panel(t('inbox.done'), h('ul', { class: 'donelist' }, done.map(x => h('li', {}, badge(t('taskstatus.' + x.status), x.status === 'DONE' ? 'ok' : ''), ' ', t('task.' + x.type), ' · ', x.id, ' · ', fmtMin(x.closedMin, ctx.lang)))), { id: 'donep' }) : null);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
