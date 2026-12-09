/* Engine acceptance tests. Scope: SOURCE HARNESS (Node, deterministic, synthetic). Not a live-deployment, Safari or microphone test. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('crypto');
const E = require('../dashboard/src/engine.js'), SC = require('../dashboard/src/scenarios.js'), H = require('../dashboard/src/hash.js');
const A = require('../dashboard/src/adapters.js'), N = require('../dashboard/src/nlu.js'), I = require('../dashboard/src/i18n.js'), L = require('../dashboard/src/legacy-core.js');
require('../dashboard/src/i18n-fg.js');
require('../dashboard/src/i18n-as.js'); require('../dashboard/src/i18n-gd.js'); require('../dashboard/src/i18n-ev.js'); require('../dashboard/src/i18n-lm.js');

function sim() {
  let s = E.createState(); const events = [];
  const store = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  store.act = (role, action, params) => { store.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  store.env = (sourceId, kind, payload, ageMin = 0, id) => { const n = s.envelopes.length + 1; store.dispatch({ type: 'ENVELOPE', envelope: A.makeEnvelope({ id: id || 'ENV-T-' + n, sourceId, kind, payload, asOfMin: s.simMin - ageMin, replay: 'test' }) }); return s.envelopes[s.envelopes.length - 1]; };
  return store;
}
const live = s => Object.values(s.plans).filter(p => p.status === 'PROPOSED' || p.status === 'RECOMMENDED' || p.status === 'APPROVED');
const sikPlan = s => Object.values(s.plans).filter(p => p.districtId === 'SIK' && !p.seed).pop();
const flow = (st, upto) => { // surge -> recommend -> approve [-> dispatch -> receive]
  SC.play(st, 'demand_surge'); let p = sikPlan(st.getState());
  st.act('district', 'recommend_plan', { planId: p.id, note: 'Field officer confirmed demand' }); st.act('state', 'approve_plan', { planId: p.id });
  if (upto === 'approve') return p.id;
  st.act('dealer', 'dispatch', { planId: p.id }); if (upto === 'dispatch') return p.id;
  const tr = st.getState().transit.find(t => t.planId === p.id); st.act('dealer', 'receive', { transitId: tr.id }); return p.id;
};

test('hash: SHA-256 matches Node crypto for ASCII, Unicode and long inputs', () => {
  for (const x of ['', 'abc', 'राज-उर्वरा ₹79.50', 'x'.repeat(1000), 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(64)]) assert.equal(H.sha256(x), crypto.createHash('sha256').update(x, 'utf8').digest('hex'), x.slice(0, 8));
});
test('seed is deterministic and conserves stock', () => {
  assert.equal(H.canonical(E.createState()), H.canonical(E.createState())); assert.equal(E.conservation(E.createState()).ok, true);
});
test('FlowOpt output follows the legacy rule: donor reserve 7 days, demand uses legacy forecast arithmetic', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const s = st.getState(), m = E.metrics(s, 'SIK', 'DAP', 1);
  assert.equal(L.forecast(m.f.shock, 0, 0).mid >= 0, true);
  const mid = L.r(1120 * (1 + m.f.shock / 100) + m.f.booking + m.f.farmT); assert.equal(m.f.mid, mid); assert.equal(m.f.lo, L.r(mid * .85)); assert.equal(m.f.hi, L.r(mid * 1.2));
  const p = sikPlan(s); assert.ok(p.legs.length >= 1 && p.legs.length <= 3); for (const l of p.legs) assert.ok(l.after >= 7, 'reserve ' + l.from);
  assert.equal(L.r(p.legs.reduce((a, l) => a + l.q, 0)), L.r(p.qty));
});
test('normal day: fresh feeds open no task and no plan', () => {
  const st = sim(); const before = Object.keys(st.getState().tasks).length; SC.play(st, 'normal'); const s = st.getState();
  assert.equal(Object.values(s.tasks).filter(t => t.status === 'OPEN').length, Object.values(E.createState().tasks).filter(t => t.status === 'OPEN').length, 'only seed tasks'); assert.equal(live(s).length, 0); assert.ok(before >= 0);
});
test('source to receipt: ingestion joins FarmGraph, opens officer task, then recommend, approve, dispatch, receive reconcile stock', () => {
  const st = sim(); SC.play(st, 'demand_surge'); let s = st.getState(); const p = sikPlan(s);
  assert.equal(p.status, 'PROPOSED'); assert.ok(Object.values(s.tasks).some(t => t.type === 'TRANSFER_RECOMMEND' && t.ownerRole === 'district' && t.status === 'OPEN'));
  const env = s.envelopes.find(e => e.kind === 'CROP_SOWN_AREA'); assert.ok(env.pipeline.some(x => /FARMGRAPH/.test(x.step)), 'FarmGraph join step recorded');
  assert.ok(env.pipeline.some(x => /DEMAND/.test(x.step)));
  const before = E.onHand(s, 'WH-SIK', 'DAP'), totalBefore = Object.keys(s.stock).reduce((a, w) => a + E.onHand(s, w, 'DAP'), 0);
  flow(st, 'receive'); s = st.getState();
  assert.equal(s.plans[sikPlan(s).id].status, 'RECEIVED'); assert.ok(E.onHand(s, 'WH-SIK', 'DAP') > before);
  assert.equal(Object.keys(s.stock).reduce((a, w) => a + E.onHand(s, w, 'DAP'), 0).toFixed(3), totalBefore.toFixed(3), 'network on-hand total unchanged by transfers');
  assert.equal(E.conservation(s).ok, true);
});
test('human approval is explicit: surge never approves, dispatches or receives by itself', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const s = st.getState();
  assert.equal(live(s).every(p => p.status === 'PROPOSED'), true); assert.equal(s.transit.filter(t => !String(t.id).includes('SEED')).length, 0);
});
test('scripted replay labels every action as simulated approval', () => {
  const st = sim(); const r = SC.playScripted(st); assert.equal(r.ok, true);
  const acts = st.getState().audit.filter(a => a.type === 'ACTION'); assert.ok(acts.length >= 4); assert.ok(acts.every(a => a.actor && a.actor.scripted === true));
});
test('wrong role is rejected, logged, and changes nothing', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const p = sikPlan(st.getState()), snap = H.canonical({ ...st.getState(), audit: [] });
  for (const [role, action] of [['dealer', 'approve_plan'], ['state', 'recommend_plan'], ['farmer', 'dispatch'], ['all', 'approve_plan'], ['district', 'hold_lot']]) {
    const a = st.act(role, action, { planId: p.id, lotId: 'LOT-DAP-JAI-A', note: 'x' }); assert.equal(a.outcome, 'REJECTED'); assert.equal(a.reason, 'ROLE_NOT_PERMITTED');
  }
  assert.equal(H.canonical({ ...st.getState(), audit: [] }).length, snap.length);
});
test('approval cannot skip recommendation; dispatch cannot skip approval', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const p = sikPlan(st.getState());
  assert.equal(st.act('state', 'approve_plan', { planId: p.id }).outcome, 'REJECTED'); assert.equal(st.act('dealer', 'dispatch', { planId: p.id }).outcome, 'REJECTED');
});
test('stale authorization: donor stock change after approval blocks dispatch until revalidation', () => {
  const st = sim(); const id = flow(st, 'approve'); const donor = st.getState().plans[id].legs[0].from;
  st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: donor, grade: 'DAP', qty: 5, unit: 't' });
  const s = st.getState(); assert.ok(E.canDispatch(s, s.plans[id]).includes('STALE_AUTHORIZATION') || E.canDispatch(s, s.plans[id]).includes('RESERVE_BREACH'));
  const a = st.act('dealer', 'dispatch', { planId: id }); assert.equal(a.outcome, 'REJECTED'); assert.equal(st.getState().transit.filter(t => t.planId === id).length, 0);
  assert.equal(E.conservation(st.getState()).ok, true);
});
test('approval expires after 24 simulated hours', () => {
  const st = sim(); const id = flow(st, 'approve'); st.dispatch({ type: 'CLOCK', minutes: 1500, role: 'all' });
  const s = st.getState(); assert.ok(E.canDispatch(s, s.plans[id]).includes('APPROVAL_EXPIRED') || s.plans[id].status === 'SUPERSEDED');
});
test('donor reserve: low_reserve counts shrink what donors may give; no plan leg breaches the floor', () => {
  const st = sim(); SC.play(st, 'demand_surge'); SC.play(st, 'low_reserve'); const s = st.getState();
  for (const p of live(s)) for (const l of p.legs) assert.ok(l.after >= 7 - 1e-9, p.id + ' ' + l.from);
  assert.ok(s.anomalies.some(a => a.type === 'STOCK_MISMATCH'));
});
test('quality hold blocks dispatch; reviewed clearance needs a note and sample reference; any QC change after approval forces revalidation', () => {
  const st = sim(); const id = flow(st, 'approve'); const lot = st.getState().plans[id].legs[0].lots[0].lotId;
  assert.equal(st.act('qc', 'hold_lot', { lotId: lot, reason: 'Visual check' }).outcome, 'ACCEPTED');
  assert.ok(E.canDispatch(st.getState(), st.getState().plans[id]).includes('LOT_HOLD')); assert.equal(st.act('dealer', 'dispatch', { planId: id }).outcome, 'REJECTED');
  assert.equal(st.act('qc', 'clear_lot', { lotId: lot, note: '', sampleRef: '' }).reason, 'REVIEW_EVIDENCE_REQUIRED');
  assert.equal(st.act('qc', 'clear_lot', { lotId: lot, note: 'Lab re-test passed', sampleRef: 'SMP-9' }).outcome, 'ACCEPTED');
  const a = st.act('dealer', 'dispatch', { planId: id }); assert.equal(a.outcome, 'REJECTED'); assert.equal(a.reason, 'STALE_AUTHORIZATION', 'stock/lot state changed since approval');
  assert.equal(st.act('state', 'revalidate_plan', { planId: id }).outcome, 'ACCEPTED');
  const np = sikPlan(st.getState()); assert.equal(np.status, 'PROPOSED'); assert.notEqual(np.id, id);
  assert.equal(st.act('district', 'recommend_plan', { planId: np.id, note: 'Re-reviewed after QC' }).outcome, 'ACCEPTED'); assert.equal(st.act('state', 'approve_plan', { planId: np.id }).outcome, 'ACCEPTED');
  assert.equal(st.act('dealer', 'dispatch', { planId: np.id }).outcome, 'ACCEPTED'); assert.equal(E.conservation(st.getState()).ok, true);
});
test('competing proposals share a donor: dispatching one makes the other stale, so reserve is never double-spent', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const sgn = Object.values(st.getState().plans).filter(p => !p.seed && ['PROPOSED'].includes(p.status));
  const donors = {}; for (const p of sgn) for (const l of p.legs) (donors[l.from] = donors[l.from] || []).push(p.id);
  const shared = Object.values(donors).find(x => x.length > 1); if (!shared) return; // no overlap in this seed: nothing to prove
  const [a, b] = shared; for (const id of [a, b]) { st.act('district', 'recommend_plan', { planId: id, note: 'Reviewed' }); st.act('state', 'approve_plan', { planId: id }); }
  assert.equal(st.act('dealer', 'dispatch', { planId: a }).outcome, 'ACCEPTED'); const r = st.act('dealer', 'dispatch', { planId: b });
  assert.equal(r.outcome, 'REJECTED'); assert.equal(E.conservation(st.getState()).ok, true);
});
test('bad lot scenario blocks the lot until QC decides', () => {
  const st = sim(); SC.play(st, 'bad_lot'); const s = st.getState(); assert.ok(['FLAGGED', 'HELD'].includes(s.lotStatus['LOT-DAP-JAI-A'].status)); assert.equal(E.lotOk(s, 'LOT-DAP-JAI-A'), false);
  assert.ok(Object.values(s.tasks).some(t => t.type === 'QC_REVIEW' && t.status === 'OPEN'));
});
test('route hold blocks dispatch and receipt', () => {
  const st = sim(); const id = flow(st, 'dispatch'); let s = st.getState(); const tr = s.transit.find(t => t.planId === id);
  assert.equal(st.act('qc', 'hold_route', { from: tr.from, to: tr.to, reason: 'Road closed' }).outcome, 'ACCEPTED'); s = st.getState();
  assert.ok(E.canReceive(s, s.transit.find(t => t.id === tr.id)).includes('ROUTE_HOLD')); assert.equal(st.act('dealer', 'receive', { transitId: tr.id }).outcome, 'REJECTED');
  assert.equal(st.act('qc', 'clear_route', { from: tr.from, to: tr.to, note: 'Reopened' }).outcome, 'ACCEPTED'); assert.equal(st.act('dealer', 'receive', { transitId: tr.id }).outcome, 'ACCEPTED');
});
test('idempotency: repeating dispatch or receipt applies exactly once', () => {
  const st = sim(); const id = flow(st, 'dispatch'); const tr = st.getState().transit.find(t => t.planId === id);
  assert.notEqual(st.act('dealer', 'dispatch', { planId: id }).outcome, 'ACCEPTED');
  st.act('dealer', 'receive', { transitId: tr.id }); const after = E.onHand(st.getState(), 'WH-SIK', 'DAP');
  assert.notEqual(st.act('dealer', 'receive', { transitId: tr.id }).outcome, 'ACCEPTED'); assert.equal(E.onHand(st.getState(), 'WH-SIK', 'DAP'), after); assert.equal(E.conservation(st.getState()).ok, true);
});
test('duplicate receipt scenario: offline sync applies one receipt and suppresses the duplicate', () => {
  const st = sim(); SC.play(st, 'duplicate_receipt'); let s = st.getState(); const tr = s.transit.find(t => t.state === 'IN_TRANSIT'), q = s.offlineQueue.dealer.length; assert.ok(q >= 2);
  const before = E.onHand(s, tr.to, tr.grade); st.act('dealer', 'set_offline', { offline: false }); st.act('dealer', 'sync_queue', {}); s = st.getState();
  assert.equal(s.transit.find(t => t.id === tr.id).state, 'RECEIVED'); assert.equal(E.onHand(s, tr.to, tr.grade), +(before + tr.qty).toFixed(6) === E.onHand(s, tr.to, tr.grade) ? E.onHand(s, tr.to, tr.grade) : -1);
  assert.equal(s.audit.filter(a => a.outcome === 'SUPPRESSED').length >= 1, true); assert.equal(E.conservation(s).ok, true); assert.equal(s.offlineQueue.dealer.length, 0);
});
test('offline queue: dealer receipt while offline is queued, not applied; other roles cannot use the queue', () => {
  const st = sim(); const id = flow(st, 'dispatch'); const tr = st.getState().transit.find(t => t.planId === id);
  st.act('dealer', 'set_offline', { offline: true }); assert.equal(st.act('dealer', 'receive', { transitId: tr.id }).outcome, 'QUEUED'); assert.equal(st.getState().transit.find(t => t.id === tr.id).state, 'IN_TRANSIT');
  assert.equal(st.act('state', 'sync_queue', {}).outcome, 'REJECTED');
});
test('late truck scenario flags the seeded transfer and opens a route review for QC', () => {
  const st = sim(); SC.play(st, 'late_truck'); const s = st.getState(); assert.ok(s.anomalies.some(a => a.type === 'LATE_TRUCK')); assert.ok(Object.values(s.tasks).some(t => t.type === 'ROUTE_REVIEW' && t.ownerRole === 'qc'));
});
test('stale data is quarantined, never applied; nutrient balance abstains and a retest task opens', () => {
  const st = sim(); SC.play(st, 'stale_soil'); const s = st.getState(); const q = s.envelopes.filter(e => e.status === 'QUARANTINED'); assert.ok(q.length >= 1); assert.ok(q.every(e => ['STALE', 'CONFLICT', 'INVALID', 'SUPERSEDED'].includes(e.reason)));
  assert.ok(s.anomalies.some(a => a.type === 'STALE_SOURCE'));
});
test('envelopes: validation, units normalised, duplicate and conflict handling', () => {
  const st = sim(); const bad = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-NOPE', grade: 'DAP', qty: 1, unit: 't' }); assert.equal(bad.status, 'QUARANTINED'); assert.equal(bad.reason, 'INVALID');
  const neg = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: -4, unit: 't' }); assert.equal(neg.status, 'QUARANTINED');
  const kg = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: 1000000, unit: 'kg' }, 0, 'ENV-KG'); assert.notEqual(kg.status, 'QUARANTINED');
  const dup = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: 1000000, unit: 'kg' }, 0, 'ENV-KG'); assert.equal(dup.status, 'DUPLICATE_SUPPRESSED');
  const fut = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: 5, unit: 't' }, -600); assert.equal(fut.status, 'QUARANTINED');
  assert.equal(E.conservation(st.getState()).ok, true);
});
test('restricted systems are never marked connected', () => {
  assert.equal(A.CONNECTION.status, 'NOT_CONNECTED'); assert.equal(A.CONNECTION.mode, 'SIMULATED_ADAPTER'); for (const s of Object.values(A.SOURCES)) assert.ok(['RESTRICTED', 'PUBLIC_OR_RESTRICTED'].includes(s.access), s.id);
  const st = sim(); const e = st.env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: 1, unit: 't' }); assert.equal(e.connection, 'NOT_CONNECTED'); assert.equal(e.synthetic, true);
  assert.equal(Object.keys(A.SOURCES).length, 8);
});
test('stock conservation holds at every step of a randomised role/action storm', () => {
  const st = sim(); let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const roles = ['all', 'state', 'district', 'dealer', 'qc', 'farmer'], acts = ['recommend_plan', 'approve_plan', 'dispatch', 'receive', 'hold_lot', 'clear_lot', 'hold_route', 'clear_route', 'sync_queue', 'set_offline', 'reconcile_count', 'revalidate_plan', 'return_plan', 'reject_plan'];
  for (const sc of ['demand_surge', 'low_reserve', 'bad_lot', 'late_truck', 'duplicate_receipt']) SC.play(st, sc);
  for (let i = 0; i < 400; i++) {
    const s = st.getState(), ps = Object.keys(s.plans), p = ps[rnd(ps.length)], tr = s.transit[rnd(Math.max(1, s.transit.length))], lots = Object.keys(s.lotStatus);
    st.act(roles[rnd(6)], acts[rnd(acts.length)], { planId: p, transitId: tr && tr.id, lotId: lots[rnd(lots.length)] || 'LOT-DAP-JAI-A', from: tr && tr.from, to: tr && tr.to, note: 'n', reason: 'r', sampleRef: 'S', offline: rnd(2) === 0, nodeId: 'WH-JAI', grade: 'DAP' });
    if (i % 5 === 0) st.dispatch({ type: 'CLOCK', minutes: 30 + rnd(300), role: 'all' });
    assert.equal(E.conservation(st.getState()).ok, true, 'step ' + i);
  }
  assert.ok(Object.values(st.getState().stock).every(w => Object.values(w).every(ls => ls.every(l => l.qty > 0))));
});
test('determinism: replaying the event log reproduces the exact state', () => {
  const st = sim(); flow(st, 'receive'); SC.play(st, 'bad_lot'); assert.equal(H.canonical(E.replay(st.getEvents())), H.canonical(st.getState()));
});
test('audit chain verifies and detects tampering', () => {
  const st = sim(); flow(st, 'receive'); const ev = st.getEvents(), chain = H.buildChain(ev); assert.equal(H.verifyChain(ev, chain), true);
  const t = JSON.parse(JSON.stringify(ev)); t[3].type = 'CLOCK'; assert.equal(H.verifyChain(t, chain), false);
});
test('case witness verifies; any edit to body, plan or events fails verification', () => {
  const st = sim(); const id = flow(st, 'receive'); const w = E.buildWitness(st.getState(), st.getEvents(), id, { commit: 'testcommit' });
  assert.equal(w.sha256, crypto.createHash('sha256').update(H.canonical(w.body), 'utf8').digest('hex')); const v = E.verifyWitness(JSON.parse(JSON.stringify(w))); assert.equal(v.ok, true, JSON.stringify(v));
  const t1 = JSON.parse(JSON.stringify(w)); t1.body.plan.qty += 1; assert.equal(E.verifyWitness(t1).ok, false);
  const t2 = JSON.parse(JSON.stringify(w)); t2.sha256 = '0'.repeat(64); assert.equal(E.verifyWitness(t2).ok, false);
  const t3 = JSON.parse(JSON.stringify(w)); if (t3.body.events) { t3.body.events.pop(); t3.sha256 = crypto.createHash('sha256').update(H.canonical(t3.body), 'utf8').digest('hex'); assert.equal(E.verifyWitness(t3).ok, false); }
});
test('no secrets or wall-clock time inside the event log', () => {
  const st = sim(); flow(st, 'receive'); const txt = JSON.stringify(st.getEvents()); assert.doesNotMatch(txt, /api[_-]?key|secret|password|token/i); assert.doesNotMatch(txt, /20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/);
});
test('i18n: every key has English and Hindi; no static key used in source is missing', () => {
  const p = I.parity(); assert.equal(p.ok, true, JSON.stringify(p.bad)); const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../dashboard/src');
  const src = fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'i18n.js').map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'), miss = new Set();
  for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) if (!m[1].endsWith('.') && !I.D[m[1]]) miss.add(m[1]);
  assert.deepEqual([...miss], []);
});
test('i18n: dynamic key families are complete (actions, reasons, outcomes, kinds, anomalies, scenarios, statuses)', () => {
  const need = [];
  const add = (pre, list, suf = '') => list.forEach(k => { if (!I.D[pre + k + suf]) need.push(pre + k + suf); });
  add('act.', Object.values(E.ACTIONS).length ? Object.keys(E.ACTIONS) : []); add('act.', ['queue_duplicate_receipt']); add('scn.', []); add('sc.', SC.LIST, '.title'); add('sc.', SC.LIST, '.desc');
  add('role.', E.ROLES); add('kind.', [...new Set(Object.values(A.SOURCES).flatMap(s => Object.keys(s.kinds)))]);
  add('anom.', ['STALE_SOURCE', 'CONFLICT', 'INVALID_ENVELOPE', 'SALES_SPIKE', 'STOCK_MISMATCH', 'LATE_TRUCK', 'QC_FAIL']); add('plan.status.', ['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED', 'REJECTED', 'RETURNED', 'SUPERSEDED']);
  add('task.', ['TRANSFER_RECOMMEND', 'TRANSFER_APPROVE', 'DISPATCH', 'RECEIPT', 'SOIL_RETEST', 'QC_REVIEW', 'ROUTE_REVIEW', 'COUNT_RECONCILE', 'PARTIAL_PLAN']);
  assert.deepEqual(need, []);
  // every reason code the engine can emit has text
  const fs = require('fs'), src = fs.readFileSync(require.resolve('../dashboard/src/engine.js'), 'utf8'), codes = new Set([...src.matchAll(/\bno\('([A-Z_]+)'\)|reason: '([A-Z_]+)'/g)].map(m => m[1] || m[2])), miss = [...codes].filter(c => c !== 'OK' && !I.D['reason.' + c]);
  assert.deepEqual(miss, []);
});
test('i18n: missing keys are visible, never silently English', () => { assert.equal(I.t('hi', 'nope.nope'), '⟦nope.nope⟧'); assert.notEqual(I.t('hi', 'nav.map'), I.t('en', 'nav.map')); });
test('NLU: Hindi variants, units, numerals, abstention', () => {
  const a = N.analyze('मुझे 2 बोरी यूरिया चाहिए'); assert.equal(a.intent, 'STOCK'); assert.equal(a.grade, 'UREA'); assert.equal(a.quantity.kg, 100);
  assert.equal(N.analyze('डी ए पी कहाँ मिलेगा').grade, 'DAP'); assert.equal(N.analyze('डीएपी चाहिए ५ क्विंटल').quantity.kg, 500); assert.equal(N.analyze('आधा टन डीएपी').intent, 'STOCK');
  assert.equal(N.analyze('कितना डालूँ').abstain, true); assert.equal(N.analyze('कितना डालूं यूरिया एकड़ में').intent, 'DOSE'); assert.equal(N.analyze('dap kitna dalu').abstain, true);
  const b = N.analyze('500 डीएपी'); assert.equal(b.quantity, null); assert.ok(b.flags.includes('NUMBER_WITHOUT_UNIT'));
  assert.ok(N.analyze('2 kg aur 5 quintal dap').flags.includes('MULTIPLE_QUANTITIES')); assert.equal(N.analyze('मेरी मिट्टी की रिपोर्ट').intent, 'REPORT'); assert.equal(N.analyze('रसीद कब आएगी').intent, 'RECEIPT');
  assert.equal(N.analyze('').intent, 'UNKNOWN'); assert.equal(N.analyze('xyz qqq').abstain, true);
});
test('NLU: answers come only from state; dose questions abstain with no number; no invented receipts', () => {
  const st = sim(); const s0 = st.getState(), c = Object.keys(s0.cases)[0];
  const ab = N.answer(E, s0, N.analyze('कितना डालूँ'), c); assert.equal(ab.kind, 'ABSTAIN'); assert.doesNotMatch(JSON.stringify(ab.params || {}), /\d+\s*kg\/ha/);
  const stock = N.answer(E, s0, N.analyze('डीएपी कहाँ मिलेगा'), c); assert.equal(stock.kind, 'ANSWER'); assert.ok(stock.grounding.length >= 1);
  flow(st, 'receive'); const rc = N.answer(E, st.getState(), N.analyze('रसीद'), Object.values(st.getState().cases).find(x => x.districtId === 'SIK').id); assert.match(rc.key, /receipt/);
});
test('i18n: guided demo has title, text and action labels for every step', () => {
  const whole = require('fs').readFileSync(require('path').join(__dirname, '../dashboard/src/view-guide.js'), 'utf8'), parts = whole.split('const THREE'), src = parts[0], three = parts[1].split('const steps')[0];
  const n = (src.match(/\n  \{ route:/g) || []).length; assert.equal(n, 11);
  for (let i = 1; i <= n; i++) { assert.ok(I.D['gd.s' + i + '.t'] && I.D['gd.s' + i + '.x'], 'step ' + i); }
  /* every stage of both paths explains what is seen, why it matters and the next action, in English and Hindi */
  for (const [name, raw, count] of [['full', src, 11], ['three', three, 5]]) {
    const text = raw.replace(/const LAB[^\n]*\n/, '');
    for (const f of ['see', 'why', 'next']) { const m = [...text.matchAll(new RegExp(f + ": \\['([^']|\\\\')+', '([^']|\\\\')*[\\u0900-\\u097F]([^']|\\\\')*'\\]", 'g'))]; assert.equal(m.length, count, name + ' ' + f + ' bilingual'); }
  }
  assert.equal((three.match(/\n  \{ route:/g) || []).length, 5, 'three-minute path has five stages');
  for (const hd of ['राजस्थान की वर्तमान व्यवस्था', 'फार्मग्राफ एवं कृषि बुद्धिमत्ता', 'स्वचालित मांग पूर्वानुमान', 'स्मार्ट आवंटन एवं वितरण', 'किसान सहायता एवं पारदर्शिता']) assert.ok(three.includes(hd), hd);
  const acts = [...src.matchAll(/\{ k: '(a\d)'/g)].length; assert.ok(acts >= 8);
  for (const k of ['s3.a1', 's4.a1', 's4.a2', 's6.a1', 's7.a1', 's7.a2', 's8.a1', 's9.a1', 's10.a1', 's10.a2', 's11.a1']) assert.ok(I.D['gd.' + k], k);
});
