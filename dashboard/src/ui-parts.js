/* Shared UI parts: simulation controls, event stream, anomalies, freshness, plan and task cards. */
(function (g) {
'use strict';
const U = g.URV.ui, { h, nf, nf0, badge, fmtMin } = U, E = g.URV.engine, A = g.URV.adapters, SC = g.URV.scenarios;

const roleChip = (ctx, role) => h('span', { class: 'chip role-' + role }, ctx.t('role.' + role));
const srcName = (ctx, id) => { const s = A.SOURCES[id]; return s ? (ctx.lang === 'hi' ? s.hi : s.name) : id; };
const outcomeCls = o => ({ ACCEPTED: 'ok', QUEUED: 'info', SUPPRESSED: 'warn', DUPLICATE_SUPPRESSED: 'warn', QUARANTINED: 'bad', REJECTED: 'bad' }[o] || '');
const nodeName = (ctx, id) => { const n = ctx.state().nodes[id]; return n ? (ctx.lang === 'hi' ? n.hi : n.name) : id; };
const distName = (ctx, id) => { const d = id && ctx.state().districts[id]; return d ? (ctx.lang === 'hi' ? d.hi : d.name) : '—'; };

function simControls(ctx) {
  const t = ctx.t, sel = h('select', { id: 'scenarioSel', 'aria-label': t('sim.scenario') }, SC.LIST.map(id => h('option', { value: id }, t('sc.' + id + '.title'))));
  const desc = h('p', { class: 'hint', id: 'scenarioDesc' }, t('sc.' + SC.LIST[0] + '.desc'));
  sel.addEventListener('change', () => { desc.textContent = t('sc.' + sel.value + '.desc'); });
  return h('div', { class: 'simbox' },
    h('p', { class: 'note' }, t('sim.note')),
    h('div', { class: 'row' }, h('label', { for: 'scenarioSel' }, t('sim.scenario')), sel,
      h('button', { class: 'btn', id: 'runScenario', onclick: () => ctx.runScenario(sel.value) }, t('sim.run'))),
    desc,
    h('div', { class: 'row' }, h('span', { class: 'lbl' }, t('sim.clock', { now: fmtMin(ctx.state().simMin, ctx.lang) })),
      [60, 360, 1440].map(m => h('button', { class: 'btn sec', 'data-adv': m, onclick: () => ctx.advance(m) }, '+' + (m >= 1440 ? m / 1440 + t('unit.dShort') : m / 60 + t('unit.hShort'))))),
    h('div', { class: 'row' }, h('button', { class: 'btn sec', id: 'runScripted', onclick: () => ctx.runScripted() }, t('sim.scripted')), h('small', { class: 'hint' }, t('sim.scripted.note'))));
}

function auditText(ctx, a) {
  const t = ctx.t, bits = [];
  bits.push(a.type === 'ENVELOPE' ? t('kind.' + a.action) : a.type === 'CLOCK' ? t('act.clock', { m: a.refs ? a.refs.minutes : '' }) : t('act.' + a.action));
  if (a.refs && (a.refs.planId || a.refs.transitId || a.refs.lotId || a.refs.envId)) bits.push(a.refs.planId || a.refs.transitId || a.refs.lotId || a.refs.envId);
  return bits.join(' · ');
}
function eventStream(ctx, limit = 10) {
  const t = ctx.t, rows = ctx.state().audit.slice(-limit).reverse();
  return h('ol', { class: 'stream', 'aria-live': 'off' }, rows.length ? rows.map(a => h('li', { class: 'ev', 'data-outcome': a.outcome },
    h('time', {}, fmtMin(a.atMin, ctx.lang)),
    h('span', { class: 'chip ' + (a.actor && a.actor.scripted ? 'scripted' : '') }, a.actor && a.actor.role === 'SIM' ? t('actor.sim') : (a.actor ? t('role.' + a.actor.role) : '—') + (a.actor && a.actor.scripted ? ' · ' + t('actor.scripted') : '')),
    h('span', { class: 'evt' }, auditText(ctx, a)), badge(t('outcome.' + a.outcome), outcomeCls(a.outcome)), a.reason && a.reason !== 'OK' ? h('small', { class: 'hint' }, t('reason.' + a.reason)) : null,
    a.type === 'ENVELOPE' ? h('button', { class: 'link', onclick: () => { ctx.select('env', a.refs.envId); ctx.nav('sources'); } }, t('act.details')) : null)) : h('li', { class: 'empty' }, t('empty.events')));
}
function anomalyList(ctx, limit = 6, filterFn) {
  const t = ctx.t, st = ctx.state(), rows = st.anomalies.filter(a => a.status === 'OPEN' && ctx.inScopeAnomaly(a) && (!filterFn || filterFn(a))).slice(-limit).reverse(), can = ['district', 'state', 'qc', 'dealer', 'warehouse'].includes(ctx.role);
  return h('ul', { class: 'anoms' }, rows.length ? rows.map(a => h('li', { class: 'anom sev-' + a.severity, 'data-type': a.type },
    h('strong', {}, t('anom.' + a.type)), h('span', { class: 'hint' }, ' ' + t('anom.' + a.type + '.d', Object.assign({}, a.params, { errors: a.params && a.params.errors ? a.params.errors.join(', ') : '' }))),
    h('small', { class: 'hint' }, ' · ' + t('anom.reviewOnly') + ' · ' + a.id), can && ctx.can('ack_anomaly', { anomId: a.id }) ? h('button', { class: 'link', 'data-ack': a.id, onclick: () => ctx.act('ack_anomaly', { anomId: a.id }) }, t('act.ack')) : null)) : h('li', { class: 'empty' }, t('empty.anoms')));
}
function freshnessStrip(ctx) {
  const fr = E.freshnessTable(ctx.state()), t = ctx.t;
  return h('ul', { class: 'fresh' }, Object.values(A.SOURCES).map(s => {
    const rows = fr.filter(x => x.sourceId === s.id), worst = rows.some(x => x.status === 'STALE') ? 'STALE' : rows.every(x => x.status === 'NO_DATA') ? 'NO_DATA' : rows.some(x => x.status === 'NO_DATA') ? 'PARTIAL' : 'FRESH';
    return h('li', { class: 'fr fr-' + worst, 'data-src': s.id, title: t('fresh.' + worst) }, h('span', { class: 'dot' }), srcName(ctx, s.id), h('small', {}, t('fresh.' + worst)));
  }));
}

/* ----- plan card ----- */
function planCard(ctx, p, opts = {}) {
  const t = ctx.t, st = ctx.state(), lang = ctx.lang, R = p.status === 'APPROVED' ? E.canDispatch(st, p) : [];
  const legs = U.table([{ label: t('col.donor') }, { label: t('col.qty'), num: true }, { label: t('col.lots') }, { label: t('col.coverAfter'), num: true }],
    p.legs.map(l => h('tr', {}, h('th', { scope: 'row' }, nodeName(ctx, l.from)), h('td', { class: 'num' }, nf0(l.q)), h('td', {}, l.lots.map(a => a.lotId + ' (' + nf0(a.q) + ')').join(', ')), h('td', { class: 'num' }, nf(l.after) + ' / ' + E.CONST.RESERVE_DAYS))), { dense: true, empty: t('plan.nolegs'), caption: t('plan.legs') });
  const tl = h('ol', { class: 'timeline' }, p.history.map(x => h('li', {}, h('time', {}, fmtMin(x.atMin, lang)), ' ', badge(t('plan.status.' + x.status)), ' ' + t(x.by === 'FLOWOPT' ? 'actor.flowopt' : x.by === 'SEED_FIXTURE' ? 'actor.seed' : 'role.' + x.by) + (x.note ? ' — ' + x.note : ''))));
  return h('article', { class: 'plan', 'data-plan': p.id, 'data-status': p.status },
    h('header', {}, h('h3', {}, p.id + ' · ' + distName(ctx, p.districtId) + ' · ' + p.grade), badge(t('plan.status.' + p.status), p.status === 'APPROVED' || p.status === 'RECEIVED' ? 'ok' : p.status === 'REJECTED' || p.status === 'RETURNED' ? 'bad' : 'info'), p.partial ? badge(t('plan.partial', { u: nf0(p.unserved) }), 'warn') : null, p.seed ? badge(t('plan.seed'), '') : null),
    h('p', { class: 'meta' }, t('plan.summary', { need: nf0(p.need), qty: nf0(p.qty), dest: nodeName(ctx, p.dest), p90: p.f ? nf0(p.f.hi) : '—' })),
    legs, h('p', { class: 'hint' }, t('plan.rule', { r: E.CONST.RESERVE_DAYS, tg: E.CONST.TARGET_DAYS })),
    p.recommendation ? h('p', { class: 'meta' }, t('plan.recommended', { note: p.recommendation.note })) : null,
    p.approval && !p.seed ? h('p', { class: 'meta' }, t('plan.approval', { until: fmtMin(p.approval.validUntilMin, lang), exp: st.simMin > p.approval.validUntilMin ? t('plan.expired') : '' })) : null,
    R.length ? h('p', { class: 'status bad', role: 'alert', 'data-blockers': R.join(',') }, t('plan.blocked') + ' ' + R.map(r => t('reason.' + r)).join(' · ')) : null,
    opts.actions || null, h('details', {}, h('summary', {}, t('plan.timeline')), tl));
}

/* ----- task cards ----- */
function noteBox(ctx, id, labelKey) { return h('div', { class: 'field' }, h('label', { for: id }, ctx.t(labelKey)), h('input', { id, type: 'text', maxlength: 200, autocomplete: 'off' })); }
const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
function roleGate(ctx, roles, body) {
  if (roles.includes(ctx.role)) return body;
  return h('div', { class: 'gate' }, h('small', { class: 'hint' }, ctx.t('gate.switch', { roles: roles.map(r => ctx.t('role.' + r)).join(' / ') })),
    ctx.role === 'all' ? h('button', { class: 'btn sec', 'data-switch': roles[0], onclick: () => ctx.setRole(roles[0]) }, ctx.t('gate.switchBtn', { role: ctx.t('role.' + roles[0]) })) : null);
}
function taskCard(ctx, task) {
  const t = ctx.t, st = ctx.state(), lang = ctx.lang, pid = task.id;
  const head = h('header', {}, h('h3', {}, t('task.' + task.type)), roleChip(ctx, task.ownerRole), task.districtId ? badge(distName(ctx, task.districtId)) : null, task.grade ? badge(task.grade) : null, h('small', { class: 'hint' }, task.id + ' · ' + fmtMin(task.createdMin, lang)));
  let body = null; const plan = st.plans[task.refId];
  switch (task.type) {
    case 'TRANSFER_RECOMMEND': body = h('div', {}, planCard(ctx, plan), roleGate(ctx, ['district'], h('div', { class: 'actions' }, noteBox(ctx, 'note-' + pid, 'task.noteEvidence'),
      h('button', { class: 'btn', 'data-do': 'recommend_plan', onclick: () => ctx.act('recommend_plan', { planId: plan.id, note: val('note-' + pid) }) }, t('act.recommend_plan')),
      h('button', { class: 'btn sec', 'data-do': 'return_plan', onclick: () => ctx.act('return_plan', { planId: plan.id, note: val('note-' + pid) }) }, t('act.return_plan'))))); break;
    case 'TRANSFER_APPROVE': body = h('div', {}, planCard(ctx, plan), roleGate(ctx, ['state'], h('div', { class: 'actions' }, noteBox(ctx, 'note-' + pid, 'task.noteReason'),
      h('button', { class: 'btn', 'data-do': 'approve_plan', onclick: () => ctx.act('approve_plan', { planId: plan.id }) }, t('act.approve_plan')),
      h('button', { class: 'btn sec', 'data-do': 'reject_plan', onclick: () => ctx.act('reject_plan', { planId: plan.id, note: val('note-' + pid) }) }, t('act.reject_plan'))))); break;
    case 'DISPATCH': { const R = E.canDispatch(st, plan), stale = R.some(x => x === 'STALE_AUTHORIZATION' || x === 'APPROVAL_EXPIRED' || x === 'RESERVE_BREACH');
      body = h('div', {}, planCard(ctx, plan), roleGate(ctx, ['warehouse', 'dealer'], h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-do': 'dispatch', disabled: R.length > 0, onclick: () => ctx.act('dispatch', { planId: plan.id }) }, t('act.dispatch')), R.length ? h('small', { class: 'hint' }, t('plan.dispatchBlocked')) : null)),
        stale ? roleGate(ctx, ['state'], h('div', { class: 'actions' }, h('button', { class: 'btn sec', 'data-do': 'revalidate_plan', onclick: () => ctx.act('revalidate_plan', { planId: plan.id }) }, t('act.revalidate_plan')))) : null); break; }
    case 'RECEIPT': { const tr = st.transit.find(x => x.id === task.refId), R = E.canReceive(st, tr);
      body = h('div', {}, h('p', { class: 'meta' }, t('transit.summary', { id: tr.id, from: nodeName(ctx, tr.from), to: nodeName(ctx, tr.to), q: nf0(tr.qty), lots: tr.lots.map(l => l.id).join(', '), eta: fmtMin(tr.etaMin, lang) })),
        R.length ? h('p', { class: 'status bad', role: 'alert', 'data-blockers': R.join(',') }, t('plan.blocked') + ' ' + R.map(r => t('reason.' + r)).join(' · ')) : null,
        roleGate(ctx, ['warehouse', 'dealer'], h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-do': 'receive', 'data-transit': tr.id, disabled: R.length > 0 && !ctx.state().offline.dealer, onclick: () => ctx.act('receive', { transitId: tr.id }) }, t('act.receive')), st.offline.dealer ? h('small', { class: 'hint' }, t('dealer.offlineWillQueue')) : null))); break; }
    case 'DEALER_DISPATCH': body = g.URV.lm.dispatchCard(ctx, task); break;
    case 'DEALER_RECEIPT': body = g.URV.lm.receiptCard(ctx, task); break;
    case 'SOIL_RETEST': { const c = st.cases[task.refId]; body = h('div', {}, h('p', { class: 'meta' }, t('task.soil', { id: c.id, status: t('soil.' + E.soilStatus(st, c)) })),
      roleGate(ctx, ['district'], h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-do': 'request_refresh', onclick: () => ctx.act('request_refresh', { caseId: c.id }) }, t('act.request_refresh')), h('small', { class: 'hint' }, t('task.refresh.note'))))); break; }
    case 'QC_REVIEW': { const x = st.lotStatus[task.refId]; body = h('div', {}, h('p', { class: 'meta' }, t('task.qc', { lot: task.refId, ref: x ? x.sampleRef : '—', status: x ? t('lot.' + x.status) : '' })),
      roleGate(ctx, ['qc'], h('div', { class: 'actions' }, noteBox(ctx, 'note-' + pid, 'task.noteReason'), noteBox(ctx, 'ref-' + pid, 'task.sampleRef'),
        h('button', { class: 'btn', 'data-do': 'hold_lot', onclick: () => ctx.act('hold_lot', { lotId: task.refId, reason: val('note-' + pid) }) }, t('act.hold_lot')),
        h('button', { class: 'btn sec', 'data-do': 'clear_lot', onclick: () => ctx.act('clear_lot', { lotId: task.refId, note: val('note-' + pid), sampleRef: val('ref-' + pid) }) }, t('act.clear_lot'))))); break; }
    case 'ROUTE_REVIEW': { const tr = st.transit.find(x => x.id === task.refId); body = h('div', {}, h('p', { class: 'meta' }, t('task.route', { id: tr.id, from: nodeName(ctx, tr.from), to: nodeName(ctx, tr.to), eta: fmtMin(tr.etaMin, lang) })),
      roleGate(ctx, ['qc'], h('div', { class: 'actions' }, noteBox(ctx, 'note-' + pid, 'task.noteReason'),
        h('button', { class: 'btn', 'data-do': 'hold_route', onclick: () => ctx.act('hold_route', { from: tr.from, to: tr.to, reason: val('note-' + pid) }) }, t('act.hold_route')),
        h('button', { class: 'btn sec', 'data-do': 'clear_route', onclick: () => ctx.act('clear_route', { from: tr.from, to: tr.to, note: val('note-' + pid) }) }, t('act.clear_route'))))); break; }
    case 'COUNT_RECONCILE': { const [node, grade] = task.refId.split(':'), q = st.provisional[node] && st.provisional[node][grade]; body = h('div', {}, h('p', { class: 'meta' }, t('task.count', { node: nodeName(ctx, node), grade, rep: nf0(q), led: nf0(E.onHand(st, node, grade)) })),
      roleGate(ctx, ['dealer', 'warehouse'], h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-do': 'reconcile_count', onclick: () => ctx.act('reconcile_count', { nodeId: node, grade }) }, t('act.reconcile_count'))))); break; }
    case 'PARTIAL_PLAN': body = h('div', {}, plan ? h('p', { class: 'status warn' }, t('task.partial', { u: nf0(plan.unserved), g: plan.grade })) : null, h('small', { class: 'hint' }, t('task.partial.note'))); break;
    default: body = null;
  }
  return h('article', { class: 'task', 'data-task': task.id, 'data-type': task.type, 'data-status': task.status }, head, body);
}
g.URV.parts = { simControls, eventStream, anomalyList, freshnessStrip, planCard, taskCard, roleChip, srcName, nodeName, distName, outcomeCls, auditText };
})(typeof globalThis !== 'undefined' ? globalThis : this);
