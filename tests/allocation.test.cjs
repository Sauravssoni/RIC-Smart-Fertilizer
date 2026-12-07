/* Conflict-aware allocation: deterministic overload fixture where several districts compete for the SAME donors.
 * Every test asserts its own precondition so none can pass vacuously. Scope: SOURCE HARNESS. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), A = require('../dashboard/src/adapters.js'), H = require('../dashboard/src/hash.js');

function sim() {
  let s = E.createState(); const events = [];
  const st = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  st.act = (role, action, params) => { st.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  st.env = (sourceId, kind, payload, id) => { st.dispatch({ type: 'ENVELOPE', envelope: A.makeEnvelope({ id, sourceId, kind, payload, asOfMin: s.simMin, replay: 'fixture' }) }); return s.envelopes[s.envelopes.length - 1]; };
  return st;
}
const DISTRICTS = ['SIK', 'JOD', 'ALW', 'BHP'];
/** Four districts each book 2,500 t of DAP at once. Fixed, seed-derived, no randomness. */
function overload() { const st = sim(); DISTRICTS.forEach((d, i) => st.env('FFS', 'BOOKINGS', { districtId: d, grade: 'DAP', qty: 2500, unit: 't' }, 'FX-BOOK-' + d)); return st; }
const live = s => Object.values(s.plans).filter(p => !p.seed && p.grade === 'DAP' && ['PROPOSED', 'RECOMMENDED', 'APPROVED'].includes(p.status));
const reserve = (s, w) => E.dem(s, E.distOf(w), 'DAP').mid / 14 * E.CONST.RESERVE_DAYS;

test('fixture precondition: demand genuinely exceeds what donors can transfer, and plans genuinely share donors', () => {
  const s = overload().getState(), plans = live(s), need = plans.reduce((a, p) => a + p.need, 0), served = plans.reduce((a, p) => a + p.qty, 0);
  assert.equal(plans.map(p => p.districtId).sort().join(), [...DISTRICTS].sort().join(), 'one live plan per competing district');
  assert.ok(need > served + 500, `combined need ${need} must clearly exceed transferable ${served}`);
  const users = {}; for (const p of plans) for (const l of p.legs) (users[l.from] = users[l.from] || new Set()).add(p.id);
  const shared = Object.entries(users).filter(([, v]) => v.size >= 2); assert.ok(shared.length >= 1, 'at least one donor must serve two plans; got ' + JSON.stringify(Object.keys(users)));
  assert.ok(plans.some(p => p.contested), 'the engine flagged contested supply');
});
test('shared donors are never double-spent: claims per donor never exceed surplus above the protected reserve', () => {
  const s = overload().getState(), spent = {};
  for (const p of live(s)) for (const l of p.legs) spent[l.from] = (spent[l.from] || 0) + l.q;
  assert.ok(Object.keys(spent).length >= 5, 'several donors involved');
  for (const [w, q] of Object.entries(spent)) assert.ok(E.issuable(s, w, 'DAP') - q >= reserve(s, w) - 1e-6, `${w}: ${q} t claimed leaves ${E.issuable(s, w, 'DAP') - q} < reserve ${reserve(s, w).toFixed(0)}`);
});
test('no lot is promised twice across competing plans', () => {
  const s = overload().getState(), per = {};
  for (const p of live(s)) for (const l of p.legs) for (const a of l.lots) per[a.lotId] = (per[a.lotId] || 0) + a.q;
  assert.ok(Object.keys(per).length >= 5);
  for (const [lot, q] of Object.entries(per)) { const x = Object.values(s.stock).flatMap(w => w.DAP).find(l => l.id === lot); assert.ok(q <= x.qty + 1e-9, `${lot}: ${q} > ${x.qty}`); }
});
test('partial fulfilment is explicit: unserved demand is recorded and escalated, never hidden', () => {
  const s = overload().getState(), plans = live(s), partial = plans.filter(p => p.partial);
  assert.ok(partial.length >= 2, 'several districts are only partly served');
  for (const p of plans) { assert.equal(p.qty + p.unserved, p.need, p.id); assert.equal(p.legs.reduce((a, l) => a + l.q, 0), p.qty); }
  for (const p of partial) assert.ok(Object.values(s.tasks).some(t => t.type === 'PARTIAL_PLAN' && t.refId === p.id && t.status === 'OPEN' && t.ownerRole === 'state'), 'escalation task for ' + p.id);
  const none = plans.filter(p => p.qty === 0); for (const p of none) assert.ok(!Object.values(s.tasks).some(t => t.type === 'TRANSFER_RECOMMEND' && t.refId === p.id && t.status === 'OPEN'), 'no recommend task for an empty plan');
});
test('priority is deterministic and cover-based: the most exposed district is served no worse than the least exposed', () => {
  const a = overload(), b = overload(); assert.equal(H.canonical(a.getState().plans), H.canonical(b.getState().plans), 'same inputs, same plans');
  const s = a.getState(), plans = live(s).map(p => ({ p, cover: E.metrics(s, p.districtId, 'DAP', 1).cover })).sort((x, y) => x.cover - y.cover);
  const ratio = x => x.p.qty / x.p.need; assert.ok(plans.length === 4);
  assert.ok(ratio(plans[0]) >= ratio(plans[3]) - 1e-9, `lowest cover ${plans[0].p.districtId} ratio ${ratio(plans[0])} vs ${plans[3].p.districtId} ${ratio(plans[3])}`);
});
test('destination capacity is respected for every competing plan', () => {
  const s = overload().getState(); for (const p of live(s)) { const room = s.capacity[p.dest].DAP - E.onHand(s, p.dest, 'DAP') - E.inboundTo(s, p.dest, 'DAP', p.id); assert.ok(p.qty <= room + 1e-9, `${p.id}: ${p.qty} > headroom ${room}`); }
});
test('approving and dispatching competing plans one after another keeps every donor at or above its reserve and conserves stock', () => {
  const st = overload(); const ids = live(st.getState()).filter(p => p.qty > 0).map(p => p.id); assert.ok(ids.length >= 3);
  let dispatched = 0;
  for (const id of ids) {
    const p0 = st.getState().plans[id]; if (!p0 || p0.status === 'SUPERSEDED') continue;
    st.act('district', 'recommend_plan', { planId: id, note: 'Reviewed with block officers' }); const ap = st.act('state', 'approve_plan', { planId: id }); assert.equal(ap.outcome, 'ACCEPTED', ap.reason);
  }
  for (const p of live(st.getState()).filter(p => p.status === 'APPROVED')) { const r = st.act('dealer', 'dispatch', { planId: p.id }); if (r.outcome === 'ACCEPTED') dispatched++; assert.equal(E.conservation(st.getState()).ok, true); }
  assert.ok(dispatched >= 2, 'at least two competing plans really dispatched (' + dispatched + ')');
  const s = st.getState(); for (const w of Object.keys(s.stock)) assert.ok(E.issuable(s, w, 'DAP') >= reserve(s, w) - 1e-6 || s.transit.every(t => t.from !== w), `${w} breached its reserve after dispatch`);
});
test('approving one plan re-plans the others around it instead of leaving contradictory proposals', () => {
  const st = overload(); const first = live(st.getState()).filter(p => p.qty > 0)[0]; st.act('district', 'recommend_plan', { planId: first.id, note: 'Reviewed' }); assert.equal(st.act('state', 'approve_plan', { planId: first.id }).outcome, 'ACCEPTED');
  const s = st.getState(), others = live(s).filter(p => p.id !== first.id && p.status !== 'APPROVED'); assert.ok(others.length >= 2);
  const spent = {}; for (const p of live(s)) for (const l of p.legs) spent[l.from] = (spent[l.from] || 0) + l.q;
  for (const [w, q] of Object.entries(spent)) assert.ok(E.issuable(s, w, 'DAP') - q >= reserve(s, w) - 1e-6, w);
});
test('a stale approval is caught when donor stock changes under it', () => {
  const st = overload(); const p = live(st.getState()).filter(x => x.qty > 0)[0]; st.act('district', 'recommend_plan', { planId: p.id, note: 'Reviewed' }); st.act('state', 'approve_plan', { planId: p.id });
  st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: p.legs[0].from, grade: 'DAP', qty: 10, unit: 't' }, 'FX-COUNT'); const s = st.getState();
  assert.ok(['STALE_AUTHORIZATION', 'RESERVE_BREACH'].some(c => E.canDispatch(s, s.plans[p.id]).includes(c))); assert.equal(st.act('dealer', 'dispatch', { planId: p.id }).outcome, 'REJECTED'); assert.equal(E.conservation(st.getState()).ok, true);
});
test('a quality-held donor lot is excluded from every competing plan', () => {
  const st = overload(); const lot = live(st.getState()).flatMap(p => p.legs.flatMap(l => l.lots))[0].lotId; assert.equal(st.act('qc', 'hold_lot', { lotId: lot, reason: 'Sample failed visual check' }).outcome, 'ACCEPTED');
  for (const p of live(st.getState())) for (const l of p.legs) assert.ok(!l.lots.some(a => a.lotId === lot), p.id + ' still uses held lot');
});
test('duplicate receipt of a competing plan applies once', () => {
  const st = overload(); const p = live(st.getState()).filter(x => x.qty > 0)[0]; st.act('district', 'recommend_plan', { planId: p.id, note: 'Reviewed' }); st.act('state', 'approve_plan', { planId: p.id }); st.act('dealer', 'dispatch', { planId: p.id });
  const tr = st.getState().transit.find(t => t.planId === p.id); st.act('dealer', 'receive', { transitId: tr.id }); const once = E.onHand(st.getState(), p.dest, 'DAP'); assert.notEqual(st.act('dealer', 'receive', { transitId: tr.id }).outcome, 'ACCEPTED');
  assert.equal(E.onHand(st.getState(), p.dest, 'DAP'), once); assert.equal(E.conservation(st.getState()).ok, true);
});

test('new scenarios inject only simulated envelopes, never decisions, and each leaves an audit footprint', () => {
  const SC = require('../dashboard/src/scenarios.js');
  for (const id of ['weather_event', 'new_survey', 'competing_shortages', 'duplicate_records']) {
    const st = sim(), before = st.getState().audit.length, acts = st.getState().audit.filter(a => a.type === 'ACTION').length;
    SC.play(st, id);
    const after = st.getState().audit; assert.ok(after.length > before, id + ' produced no audit rows');
    assert.equal(after.filter(a => a.type === 'ACTION').length, acts, id + ' made a decision');
  }
  const st = sim(); SC.play(st, 'duplicate_records'); const stat = st.getState().envelopes.map(e => e.status);
  assert.ok(stat.includes('DUPLICATE_SUPPRESSED') && stat.includes('QUARANTINED'), JSON.stringify(stat));
});
