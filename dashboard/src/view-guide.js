/* Guided 8-minute demonstration. A floating panel that walks through the end-to-end story on the real simulated state.
 * Navigation steps only move the view. "scripted" buttons dispatch real actions flagged scripted:true (labelled as simulated
 * approvals in the audit trail); everything can also be done by hand in the role workspaces. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, I = URV.i18n;
const MIN = [0.5, 1.25, 0.75, 0.75, 0.5, 0.75, 0.75, 0.75, 0.75, 0.75, 0.5];
const st = { active: false, open: true, step: 0, visited: {}, msg: null, prevLang: null };
let ctxRef = null, root = null;
const key = (n, k) => 'gd.s' + n + '.' + k;
const OPEN = ['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT'];

const livePlan = (s, d) => Object.values(s.plans).filter(p => !p.seed && p.districtId === d && p.grade === 'DAP' && OPEN.includes(p.status)).pop() || null;
function said(ctx, a) {
  if (!a) return { ok: false, m: '—' };
  const ok = a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED', r = a.reason && a.reason !== 'OK' ? (I.D['reason.' + a.reason] ? ctx.t('reason.' + a.reason) : a.reason) : '';
  return { ok, m: ctx.t('act.' + a.action) + (r ? ' · ' + r : ''), a };
}
function setMsg(ctx, r) { st.msg = { ok: r.ok, text: ctx.t(r.ok ? 'gd.done' : 'gd.fail', { m: r.m }) }; }
function drive(ctx, d) {
  let last = { ok: false, m: ctx.t('gd.noplan') }, got = false;
  for (let i = 0; i < 12; i++) {
    const s = ctx.state(), p = livePlan(s, d); if (!p) return got ? { ok: true, m: ctx.t('plan.status.RECEIVED') } : last;
    let a;
    if (p.status === 'PROPOSED') a = ctx.actAs('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED: simulated district recommendation' });
    else if (p.status === 'RECOMMENDED') a = ctx.actAs('state', 'approve_plan', { planId: p.id });
    else if (p.status === 'APPROVED') { a = ctx.actAs('dealer', 'dispatch', { planId: p.id }); if (a && a.outcome === 'REJECTED') a = ctx.actAs('state', 'revalidate_plan', { planId: p.id }); }
    else if (p.status === 'IN_TRANSIT') { s.transit.filter(t => t.planId === p.id && t.state === 'IN_TRANSIT').forEach(t => { a = ctx.actAs('dealer', 'receive', { transitId: t.id }); if (a && a.outcome === 'ACCEPTED') got = true; }); if (got) return said(ctx, a); }
    last = said(ctx, a); if (!last.ok) return got ? { ok: true, m: ctx.t('plan.status.RECEIVED') } : last;
  }
  return last;
}
const A = {
  scenario: id => ctx => { ctx.runScenario(id); return { ok: true, m: ctx.t('sc.' + id + '.title') }; },
  select: sel => ctx => { ctx.selectMany(sel(ctx)); return { ok: true, m: '' }; },
  recommend: ctx => { const p = livePlan(ctx.state(), 'SIK'); if (!p) return { ok: false, m: ctx.t('gd.noplan') }; return said(ctx, p.status === 'PROPOSED' ? ctx.actAs('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED: simulated district recommendation' }) : null); },
  approve: ctx => { const p = livePlan(ctx.state(), 'SIK'); if (!p) return { ok: false, m: ctx.t('gd.noplan') }; return said(ctx, p.status === 'RECOMMENDED' ? ctx.actAs('state', 'approve_plan', { planId: p.id }) : null); },
  holdLot: ctx => {
    const p = livePlan(ctx.state(), 'SIK'); if (!p || !p.legs || !p.legs[0] || !p.legs[0].lots[0]) return { ok: false, m: ctx.t('gd.noplan') };
    return said(ctx, ctx.actAs('qc', 'hold_lot', { lotId: p.legs[0].lots[0].lotId, reason: 'SCRIPTED: simulated sample failure' }));
  },
  deliver: ctx => drive(ctx, 'SIK'),
  ask: q => ctx => { URV.assistantUI.ask(ctx, q); return { ok: true, m: q }; },
  farmerAck: ctx => {
    const t = ctx.state().transit.filter(x => x.to === 'WH-SIK' && x.state === 'RECEIVED').pop(); if (!t) return { ok: false, m: ctx.t('gd.noplan') };
    return said(ctx, ctx.actAs('farmer', 'farmer_ack', { transitId: t.id }));
  },
  exp: ctx => { ctx.exportAudit(); return { ok: true, m: '' }; },
};
const sikSel = (id, ctx) => { const c = ctx.state().cases[id]; return { district: 'SIK', block: c ? c.blockId : null, caseId: id, fgNode: null }; };
const STEPS = [
  { route: 'command', enter: ctx => { ctx.setRole('all'); ctx.clearSel(); }, acts: [] },
  { route: 'graph', enter: ctx => ctx.selectMany({ district: 'JAI', block: 'JAI-B1', caseId: 'CASE-JAI-001', fgNode: null }), acts: [] },
  { route: 'sources', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [{ k: 'a1', run: A.scenario('demand_surge') }] },
  { route: 'models', enter: ctx => ctx.selectMany(sikSel('CASE-SIK-001', ctx)), acts: [{ k: 'a1', run: ctx => { ctx.selectMany(sikSel('CASE-SIK-001', ctx)); return { ok: true, m: '' }; } }, { k: 'a2', run: ctx => { ctx.selectMany(sikSel('CASE-SIK-004', ctx)); return { ok: true, m: '' }; } }] },
  { route: 'command', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [] },
  { route: 'stock', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [{ k: 'a1', run: A.scenario('competing_shortages') }] },
  { route: 'inbox', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.recommend }, { k: 'a2', s: 1, run: A.approve }] },
  { route: 'inbox', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.holdLot }] },
  { route: 'stock', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.deliver }] },
  { route: 'farmer', enter: ctx => { st.prevLang = ctx.lang; ctx.setLang('hi'); ctx.selectMany(sikSel('CASE-SIK-001', ctx)); }, acts: [{ k: 'a1', run: A.ask('सीकर में डीएपी का कितना स्टॉक है?') }, { k: 'a2', s: 1, run: A.farmerAck }] },
  { route: 'assurance', enter: ctx => { if (st.prevLang && st.prevLang !== ctx.lang) ctx.setLang(st.prevLang); st.prevLang = null; }, acts: [{ k: 'a1', run: A.exp }] },
];

function go(ctx, n) {
  const was = st.step; st.step = Math.max(0, Math.min(STEPS.length - 1, n)); st.msg = null; st.visited[st.step] = true;
  if (was === 9 && st.step !== 9 && st.prevLang && st.prevLang !== ctx.lang) { ctx.setLang(st.prevLang); st.prevLang = null; }
  const S = STEPS[st.step]; S.enter(ctx); ctx.nav(S.route); paint();
}
function start(ctx) { st.active = true; st.open = true; st.visited = {}; go(ctx, 0); }
function exit(ctx) { if (st.prevLang && st.prevLang !== ctx.lang) ctx.setLang(st.prevLang); st.prevLang = null; st.active = false; paint(); }

function paint() {
  const ctx = ctxRef; if (!ctx || !root) return; const t = ctx.t, total = MIN.reduce((a, b) => a + b, 0);
  if (!st.active) { root.replaceChildren(h('button', { class: 'btn gd-start', id: 'gd-start', onclick: () => start(ctx) }, t('gd.start'))); return; }
  if (!st.open) { root.replaceChildren(h('button', { class: 'btn gd-pill', id: 'gd-open', onclick: () => { st.open = true; paint(); } }, t('gd.open', { n: st.step + 1, m: STEPS.length }))); return; }
  const i = st.step, S = STEPS[i], n = i + 1;
  const dots = h('ol', { class: 'gd-dots', 'aria-hidden': 'true' }, STEPS.map((x, j) => h('li', { class: (j === i ? 'cur ' : '') + (st.visited[j] ? 'seen' : '') })));
  const acts = S.acts.map(a => h('button', { class: 'btn' + (a.s ? ' sec' : ''), 'data-gd-act': a.k, onclick: () => { const r = a.run(ctx); if (r && r.m !== '') setMsg(ctx, r); else st.msg = null; paint(); } }, t(key(n, a.k))));
  root.replaceChildren(h('section', { class: 'gd-panel', id: 'gd-panel', role: 'region', 'aria-label': t('gd.title') },
    h('div', { class: 'gd-hd' }, h('strong', {}, t('gd.title')), h('span', { class: 'gd-step', id: 'gd-step' }, t('gd.step', { n, m: STEPS.length })), h('button', { class: 'btn sec', id: 'gd-hide', onclick: () => { st.open = false; paint(); } }, t('gd.collapse'))),
    dots, h('h3', { class: 'gd-t', id: 'gd-title' }, t(key(n, 't'))), h('p', { class: 'gd-x' }, t(key(n, 'x'))),
    h('p', { class: 'hint' }, t('gd.time', { m: MIN[i], t: total })),
    acts.length ? h('div', { class: 'row gd-acts' }, acts) : null, S.acts.some(a => a.s) ? h('p', { class: 'hint' }, t('gd.real')) : null,
    st.msg ? h('p', { class: 'status ' + (st.msg.ok ? '' : 'warn'), id: 'gd-msg', role: 'status' }, st.msg.text) : null,
    h('div', { class: 'row gd-nav' }, h('button', { class: 'btn sec', id: 'gd-prev', disabled: i === 0 || null, onclick: () => go(ctx, i - 1) }, t('gd.prev')),
      i < STEPS.length - 1 ? h('button', { class: 'btn', id: 'gd-next', onclick: () => go(ctx, i + 1) }, t('gd.next')) : h('button', { class: 'btn', id: 'gd-finish', onclick: () => exit(ctx) }, t('gd.finish')),
      h('button', { class: 'btn sec', id: 'gd-reset', onclick: async () => { await ctx.confirmReset(); st.visited = {}; go(ctx, 0); } }, t('gd.reset')), h('button', { class: 'btn sec', id: 'gd-exit', onclick: () => exit(ctx) }, t('gd.exit')))));
}
function mount(ctx) { ctxRef = ctx; if (!root) { root = h('div', { id: 'gd-root', class: 'gd-root' }); document.body.appendChild(root); } paint(); }
URV.guide = { mount, start: ctx => start(ctx || ctxRef), state: st, STEPS: STEPS.length };
})(typeof globalThis !== 'undefined' ? globalThis : this);
