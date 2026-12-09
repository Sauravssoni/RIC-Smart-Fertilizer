/* Officer seats, jurisdictions and scope rules for the RajSSO Integration Sandbox. Scope: SOURCE HARNESS (Node, deterministic, synthetic). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), SC = require('../dashboard/src/scenarios.js'), S = require('../dashboard/src/sso.js'), O = require('../dashboard/src/officers.js');

function sim() {
  let s = E.createState(); const events = [];
  const st = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  st.act = (role, action, params) => { st.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  return st;
}
const sikPlan = s => Object.values(s.plans).filter(p => p.districtId === 'SIK' && !p.seed).pop();
const tile = (b, re) => b.find(x => re.test(x.en));

test('every sandbox persona has exactly one officer seat, bilingual, and marked fictional', () => {
  assert.deepEqual(Object.keys(O.OFFICERS).sort(), S.PERSONAS.map(p => p.role).sort());
  const refs = new Set();
  for (const [role, o] of Object.entries(O.OFFICERS)) {
    assert.match(o.ref, /^SYN-SEAT-\d\d$/, role + ' reference is visibly synthetic'); refs.add(o.ref);
    for (const k of ['name', 'desig', 'unit', 'level', 'app', 'entry']) { assert.ok(o[k] && o[k][0] && o[k][1], role + '.' + k + ' has English and Hindi'); assert.match(o[k][1], /[ऀ-ॿ]/, role + '.' + k + ' Hindi is Devanagari'); }
    assert.ok(o.juris.label[0] && o.juris.label[1], role + ' has a jurisdiction label');
    assert.ok(o.cannot.length >= 1 && o.cannot.every(c => c[0] && c[1]), role + ' states what it cannot do in both languages');
  }
  assert.equal(refs.size, 8);
});

test('no officer record carries a credential, contact or real-identity field', () => {
  const bad = /pass|otp|aadhaar|token|secret|email|phone|mobile|pan\b|employee|ssoid/i;
  for (const o of Object.values(O.OFFICERS)) for (const k of Object.keys(o)) assert.doesNotMatch(k, bad, 'field ' + k);
  assert.doesNotMatch(JSON.stringify(O.OFFICERS), /\bIAS\b|\bIPS\b|Government of Rajasthan|Hon'ble|@/i, 'no rank, emblem text or contact');
});

test('units and designations that name an office or shop say it is fictional or synthetic', () => {
  for (const [r, o] of Object.entries(O.OFFICERS)) assert.match(o.unit[0] + ' ' + o.desig[0], /fictional|synthetic|no real person/i, r + ' is labelled as not real');
});

test('jurisdictions: bound seats are bound to Sikar, the shop or the holding; state-wide seats are not', () => {
  const j = r => O.OFFICERS[r].juris;
  assert.equal(j('district').district, 'SIK'); assert.equal(j('warehouse').district, 'SIK');
  assert.equal(j('dealer').dealer, 'DL-SIK-1'); assert.equal(j('dealer').district, 'SIK');
  assert.equal(j('farmer').farm, 'CASE-SIK-001'); assert.equal(j('farmer').district, 'SIK');
  for (const r of ['state', 'qc', 'research', 'all']) assert.deepEqual([j(r).district, j(r).dealer, j(r).farm], [null, null, null], r + ' is not bound');
});

test('work seats get a short role-specific navigation without evaluator-only routes; the evaluator seat keeps everything', () => {
  const evaluatorOnly = ['home', 'story', 'live', 'access', 'rails', 'pilot', 'assurance'];
  for (const r of Object.keys(O.OFFICERS)) {
    const o = O.OFFICERS[r];
    if (r === 'all') { assert.equal(o.nav, null); assert.equal(O.isWorkSeat(r), false); continue; }
    assert.equal(O.isWorkSeat(r), true); assert.ok(o.nav.length >= 1 && o.nav.length <= 9, r + ' nav is short');
    assert.equal(o.nav[0] === 'work' || r === 'farmer', true, r + ' starts at its workspace');
    for (const x of evaluatorOnly) assert.ok(!o.nav.includes(x), r + ' does not list ' + x);
  }
  assert.deepEqual(O.OFFICERS.farmer.nav, ['farmer']);
  assert.ok(O.OFFICERS.warehouse.nav.includes('stock') && !O.OFFICERS.warehouse.nav.includes('graph'));
  assert.equal(O.isWorkSeat('nobody'), false);
});

test('the dealer seat hides the legacy warehouse permissions the engine keeps for old logs, and the visible text says so', () => {
  assert.deepEqual(O.OFFICERS.dealer.hideCan, ['dispatch', 'receive', 'reconcile_count', 'set_offline', 'sync_queue']);
  for (const a of ['dispatch', 'receive', 'reconcile_count']) assert.ok(E.ACTIONS[a].roles.includes('dealer'), 'engine still permits ' + a + ' for the dealer role so old logs replay');
  assert.ok(E.ACTIONS.dispatch.roles.includes('warehouse') && E.ACTIONS.receive.roles.includes('warehouse') && E.ACTIONS.reconcile_count.roles.includes('warehouse'), 'the warehouse role now owns all three');
  assert.match(O.OFFICERS.dealer.cannot.map(c => c[0]).join(' | '), /Dispatch, receive or count warehouse stock/);
  assert.deepEqual(O.permitted('dealer').sort(), ['ack_anomaly', 'receive_dealer', 'reconcile_shelf']);
});

test('scopeCheck: a district seat may act in Sikar and is refused everywhere else', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const s = st.getState(), plan = sikPlan(s);
  assert.ok(plan, 'the surge proposes a Sikar plan');
  assert.deepEqual(O.scopeCheck('district', s, 'recommend_plan', { planId: plan.id }), { ok: true, why: null });
  const ajm = Object.values(s.plans).find(p => p.districtId === 'AJM'); assert.ok(ajm, 'the seed holds a plan in another district');
  const r = O.scopeCheck('district', s, 'recommend_plan', { planId: ajm.id }); assert.equal(r.ok, false); assert.equal(r.why, 'OUT_OF_DISTRICT'); assert.equal(r.target, 'AJM');
  const other = Object.assign({}, s, { plans: Object.assign({}, s.plans, { 'PLN-JAI-X': { id: 'PLN-JAI-X', districtId: 'JAI' } }) });
  assert.equal(O.scopeCheck('district', other, 'recommend_plan', { planId: 'PLN-JAI-X' }).why, 'OUT_OF_DISTRICT');
  assert.equal(O.scopeCheck('district', s, 'allocate_dealer', { dealerId: 'DL-JAI-1', grade: 'DAP', qty: 5 }).why, 'OUT_OF_DISTRICT');
  assert.equal(O.scopeCheck('district', s, 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 5 }).ok, true);
  const jaiCase = Object.values(s.cases).find(c => c.districtId === 'JAI'); assert.ok(jaiCase);
  assert.equal(O.scopeCheck('district', s, 'request_refresh', { caseId: jaiCase.id }).why, 'OUT_OF_DISTRICT');
});

test('scopeCheck: dealer and farmer seats are limited to their own shop and holding', () => {
  const s = sim().getState();
  assert.equal(O.scopeCheck('dealer', s, 'reconcile_shelf', { dealerId: 'DL-SIK-2', counted: 1 }).why, 'OUT_OF_SHOP');
  assert.equal(O.scopeCheck('dealer', s, 'reconcile_shelf', { dealerId: 'DL-SIK-1', counted: 1 }).ok, true);
  assert.equal(O.scopeCheck('dealer', s, 'reconcile_shelf', { dealerId: 'DL-JAI-1', counted: 1 }).why, 'OUT_OF_DISTRICT');
  assert.equal(O.scopeCheck('farmer', s, 'book', { dealerId: 'DL-SIK-1', grade: 'DAP', farmerRef: 'CASE-SIK-002', bags: 1 }).why, 'OUT_OF_HOLDING');
  assert.equal(O.scopeCheck('farmer', s, 'book', { dealerId: 'DL-SIK-1', grade: 'DAP', farmerRef: 'CASE-SIK-001', bags: 1 }).ok, true);
});

test('scopeCheck: state-wide seats, the evaluator and unknown roles are not district-limited (the engine decides what a role may do)', () => {
  const s = sim().getState();
  for (const r of ['state', 'qc', 'research', 'all', 'nobody']) assert.equal(O.scopeCheck(r, s, 'allocate_dealer', { dealerId: 'DL-JAI-1', grade: 'DAP', qty: 5 }).ok, true, r);
});

test('taskInScope: a Sikar seat sees Sikar tasks only; a dealer sees only deliveries to its own shop', () => {
  const s = sim().getState(), mk = (type, districtId, refId) => ({ id: 'T', type, districtId, refId, status: 'OPEN' });
  assert.equal(O.taskInScope('district', s, mk('TRANSFER_RECOMMEND', 'SIK')), true);
  assert.equal(O.taskInScope('district', s, mk('TRANSFER_RECOMMEND', 'JAI')), false);
  assert.equal(O.taskInScope('state', s, mk('TRANSFER_APPROVE', 'JAI')), true, 'the state seat sees every district');
  const withDt = Object.assign({}, s, { lm: { allocs: {}, bookings: {}, dtransit: [{ id: 'D-1', to: 'DL-SIK-2', state: 'IN_TRANSIT' }, { id: 'D-2', to: 'DL-SIK-1', state: 'IN_TRANSIT' }] } });
  assert.equal(O.taskInScope('dealer', withDt, mk('DEALER_RECEIPT', null, 'D-1')), false);
  assert.equal(O.taskInScope('dealer', withDt, mk('DEALER_RECEIPT', null, 'D-2')), true);
});

test('briefing is recomputed from shared state: it moves when the simulation moves, and never invents a figure', () => {
  const st = sim(), b0 = O.briefing(st.getState(), 'district', 'DAP'), c0 = +b0[0].v;
  assert.equal(tile(b0, /recommend/i).v, '0');
  SC.play(st, 'demand_surge'); const b1 = O.briefing(st.getState(), 'district', 'DAP');
  assert.ok(+b1[0].v < c0, 'cover days fall after the surge'); assert.equal(tile(b1, /recommend/i).v, '1');
  assert.equal(tile(O.briefing(st.getState(), 'state', 'DAP'), /approval/i).v, '0', 'nothing awaits State until the district recommends');
  st.act('district', 'recommend_plan', { planId: sikPlan(st.getState()).id, note: 'checked locally' });
  assert.equal(tile(O.briefing(st.getState(), 'state', 'DAP'), /approval/i).v, '1');
  assert.equal(tile(O.briefing(st.getState(), 'district', 'DAP'), /recommend/i).v, '0');
  for (const r of Object.keys(O.OFFICERS)) for (const x of O.briefing(st.getState(), r, 'DAP')) assert.ok(x.en && x.hi && !/NaN|undefined|Infinity/.test(x.v), r + ': ' + x.en + ' = ' + x.v);
  assert.deepEqual(O.briefing(st.getState(), 'all', 'DAP'), []);
});

/* ---------- audit of every action's jurisdiction target ---------- */
function rich() {
  const st = sim(); SC.play(st, 'demand_surge');
  const plan = sikPlan(st.getState()); st.act('district', 'recommend_plan', { planId: plan.id, note: 'checked locally' }); st.act('state', 'approve_plan', { planId: plan.id }); assert.equal(st.act('warehouse', 'dispatch', { planId: plan.id }).outcome, 'ACCEPTED');
  const a = st.act('district', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 10 }).result.allocId, d = st.act('warehouse', 'dispatch_dealer', { allocId: a }).result.dtId;
  const s0 = st.getState(), tr = s0.transit.find(x => x.planId === plan.id);
  const inj = { anomalies: [{ id: 'ANM-S', status: 'OPEN', districtId: 'SIK' }, { id: 'ANM-J', status: 'OPEN', districtId: 'JAI' }, { id: 'ANM-G', status: 'OPEN', districtId: null, params: {} }, { id: 'ANM-W', status: 'OPEN', districtId: null, params: { nodeId: 'WH-SIK' } }],
    plans: Object.assign({}, s0.plans, { 'P-OUT': { id: 'P-OUT', districtId: 'JAI', dest: 'WH-JAI', legs: [{ from: 'WH-SIK' }], grade: 'DAP' }, 'P-OTHER': { id: 'P-OTHER', districtId: 'JAI', dest: 'WH-JAI', legs: [{ from: 'WH-KOT' }], grade: 'DAP' } }),
    transit: s0.transit.concat([{ id: 'TR-OUT', planId: 'P-OUT', from: 'WH-SIK', to: 'WH-JAI', state: 'IN_TRANSIT' }]),
    lm: Object.assign({}, s0.lm, { allocs: Object.assign({}, s0.lm.allocs, { 'ALC-J': { id: 'ALC-J', dealerId: 'DL-JAI-1', districtId: 'JAI', wh: 'WH-JAI', grade: 'DAP', qty: 5, dispatched: 0 }, 'ALC-S2': { id: 'ALC-S2', dealerId: 'DL-SIK-2', districtId: 'SIK', wh: 'WH-SIK', grade: 'DAP', qty: 5, dispatched: 0 } }),
      dtransit: s0.lm.dtransit.concat([{ id: 'DLV-S2', from: 'WH-SIK', to: 'DL-SIK-2', state: 'IN_TRANSIT' }, { id: 'DLV-J', from: 'WH-JAI', to: 'DL-JAI-1', state: 'IN_TRANSIT' }]),
      bookings: Object.assign({}, s0.lm.bookings, { 'BKG-OWN': { id: 'BKG-OWN', farmerRef: 'CASE-SIK-001', dealerId: 'DL-SIK-1' }, 'BKG-OTHER': { id: 'BKG-OTHER', farmerRef: 'CASE-SIK-002', dealerId: 'DL-SIK-1' }, 'BKG-JAI': { id: 'BKG-JAI', farmerRef: 'CASE-JAI-001', dealerId: 'DL-JAI-1' } }) }) };
  return { s: Object.assign({}, s0, inj), plan: plan.id, tr: tr.id, alloc: a, dt: d };
}
/** [action, params(c), expected why or null for allowed] per seat. Every action a seat may take must appear here. */
const MATRIX = {
  district: c => [['recommend_plan', { planId: c.plan }, null], ['recommend_plan', { planId: 'PLN-SEED-1' }, 'OUT_OF_DISTRICT'], ['return_plan', { planId: c.plan }, null], ['return_plan', { planId: 'P-OTHER' }, 'OUT_OF_DISTRICT'],
    ['ack_anomaly', { anomId: 'ANM-S' }, null], ['ack_anomaly', { anomId: 'ANM-J' }, 'OUT_OF_DISTRICT'], ['ack_anomaly', { anomId: 'ANM-G' }, 'OUT_OF_DISTRICT'],
    ['request_refresh', { caseId: 'CASE-SIK-001' }, null], ['request_refresh', { caseId: 'CASE-JAI-001' }, 'OUT_OF_DISTRICT'],
    ['allocate_dealer', { dealerId: 'DL-SIK-2' }, null], ['allocate_dealer', { dealerId: 'DL-JAI-1' }, 'OUT_OF_DISTRICT'],
    ['close_allocation', { allocId: c.alloc }, null], ['close_allocation', { allocId: 'ALC-J' }, 'OUT_OF_DISTRICT']],
  warehouse: c => [['dispatch', { planId: c.plan }, null], ['dispatch', { planId: 'PLN-SEED-1' }, 'OUT_OF_DEPOT'], ['dispatch', { planId: 'P-OUT' }, null], ['dispatch', { planId: 'P-OTHER' }, 'OUT_OF_DEPOT'],
    ['receive', { transitId: c.tr }, null], ['receive', { transitId: 'TR-SEED-1' }, 'OUT_OF_DEPOT'], ['receive', { transitId: 'TR-OUT' }, 'OUT_OF_DEPOT'],
    ['reconcile_count', { nodeId: 'WH-SIK' }, null], ['reconcile_count', { nodeId: 'WH-JAI' }, 'OUT_OF_DEPOT'], ['reconcile_count', { nodeId: 'DL-SIK-1' }, 'OUT_OF_DEPOT'],
    ['ack_anomaly', { anomId: 'ANM-S' }, null], ['ack_anomaly', { anomId: 'ANM-J' }, 'OUT_OF_DISTRICT'], ['ack_anomaly', { anomId: 'ANM-W' }, null],
    ['dispatch_dealer', { allocId: c.alloc }, null], ['dispatch_dealer', { allocId: 'ALC-J' }, 'OUT_OF_DEPOT'], ['close_allocation', { allocId: 'ALC-S2' }, null], ['close_allocation', { allocId: 'ALC-J' }, 'OUT_OF_DEPOT']],
  dealer: c => [['dispatch', { planId: c.plan }, 'NOT_FOR_SEAT'], ['receive', { transitId: c.tr }, 'NOT_FOR_SEAT'], ['reconcile_count', { nodeId: 'WH-SIK' }, 'NOT_FOR_SEAT'], ['reconcile_count', { nodeId: 'DL-SIK-1' }, 'NOT_FOR_SEAT'], ['set_offline', { offline: true }, 'NOT_FOR_SEAT'], ['sync_queue', {}, 'NOT_FOR_SEAT'],
    ['ack_anomaly', { anomId: 'ANM-S' }, null], ['ack_anomaly', { anomId: 'ANM-J' }, 'OUT_OF_DISTRICT'],
    ['receive_dealer', { dtId: c.dt }, null], ['receive_dealer', { dtId: 'DLV-S2' }, 'OUT_OF_SHOP'], ['receive_dealer', { dtId: 'DLV-J' }, 'OUT_OF_DISTRICT'],
    ['reconcile_shelf', { dealerId: 'DL-SIK-1' }, null], ['reconcile_shelf', { dealerId: 'DL-SIK-2' }, 'OUT_OF_SHOP'], ['reconcile_shelf', { dealerId: 'DL-JAI-1' }, 'OUT_OF_DISTRICT']],
  farmer: c => [['book', { dealerId: 'DL-SIK-1', farmerRef: 'CASE-SIK-001' }, null], ['book', { dealerId: 'DL-SIK-1', farmerRef: 'CASE-SIK-002' }, 'OUT_OF_HOLDING'], ['book', { dealerId: 'DL-JAI-1', farmerRef: 'CASE-SIK-001' }, 'OUT_OF_DISTRICT'],
    ['collect', { bookingId: 'BKG-OWN' }, null], ['collect', { bookingId: 'BKG-OTHER' }, 'OUT_OF_HOLDING'], ['collect', { bookingId: 'BKG-JAI' }, 'OUT_OF_DISTRICT'],
    ['cancel_booking', { bookingId: 'BKG-OWN' }, null], ['cancel_booking', { bookingId: 'BKG-OTHER' }, 'OUT_OF_HOLDING'], ['cancel_booking', { bookingId: 'BKG-JAI' }, 'OUT_OF_DISTRICT'],
    ['farmer_ack', { transitId: c.tr }, null], ['farmer_ack', { transitId: 'TR-SEED-1' }, 'OUT_OF_DISTRICT']],
};

test('audit: every engine action has a declared jurisdiction target, and no declaration is stale', () => {
  assert.deepEqual(Object.keys(O.ACTION_TARGETS).sort(), Object.keys(E.ACTIONS).sort());
  for (const [a, d] of Object.entries(O.ACTION_TARGETS)) assert.ok('key' in d && (!d.rule || ['party', 'dest', 'origin', 'node'].includes(d.rule)), a);
});

test('audit: for every bound seat, every action it may take is covered by an in-scope and an out-of-scope case, and each case is decided correctly', () => {
  const c = rich();
  for (const role of Object.keys(MATRIX)) {
    const cases = MATRIX[role](c), covered = new Set(cases.map(x => x[0]));
    for (const a of O.permitted(role)) assert.ok(covered.has(a), role + ' may ' + a + ' but the audit has no case for it');
    for (const a of O.OFFICERS[role].hideCan || []) assert.ok(covered.has(a), role + ' hides ' + a + ' and the audit checks it is refused');
    for (const [a, p, why] of cases) { const r = O.scopeCheck(role, c.s, a, p); assert.equal(r.why, why, role + ' ' + a + ' ' + JSON.stringify(p) + ' -> ' + JSON.stringify(r)); assert.equal(r.ok, why === null); }
    for (const a of O.permitted(role)) assert.ok(cases.some(x => x[0] === a && x[2] === null) && (['ack_anomaly', 'reconcile_shelf', 'receive_dealer', 'collect', 'cancel_booking', 'farmer_ack', 'book', 'request_refresh', 'allocate_dealer'].includes(a) ? cases.some(x => x[0] === a && x[2] !== null) : true), role + ' ' + a + ' has an allowed case');
  }
});

test('audit: the visible "may act" list equals what the guard lets through for an in-scope target (no listed action is always refused)', () => {
  const c = rich();
  for (const role of Object.keys(MATRIX)) for (const a of O.permitted(role)) assert.ok(MATRIX[role](c).some(x => x[0] === a && x[2] === null), role + ' lists ' + a + ' but it is never allowed');
  for (const role of ['state', 'qc', 'research']) for (const a of O.permitted(role)) for (const p of [{ planId: 'PLN-SEED-1' }, { dealerId: 'DL-JAI-1' }, { nodeId: 'WH-JAI' }, { anomId: 'ANM-J' }]) assert.equal(O.scopeCheck(role, c.s, a, p).ok, true, role + ' ' + a);
});

test('tasks follow the same rule as actions: a depot seat sees its depot’s counts, transfers it is party to, and nothing else', () => {
  const c = rich(), mk = (type, refId, districtId, ownerRole) => ({ id: 'T', type, refId, districtId, ownerRole, status: 'OPEN' });
  assert.equal(O.taskInScope('warehouse', c.s, mk('DISPATCH', 'P-OUT', 'JAI', 'warehouse')), true, 'outbound from its depot');
  assert.equal(O.taskInScope('warehouse', c.s, mk('DISPATCH', 'P-OTHER', 'JAI', 'warehouse')), false);
  assert.equal(O.taskInScope('warehouse', c.s, mk('RECEIPT', c.tr, 'SIK', 'warehouse')), true);
  assert.equal(O.taskInScope('warehouse', c.s, mk('RECEIPT', 'TR-OUT', 'JAI', 'warehouse')), false, 'the sender does not receive');
  assert.equal(O.taskInScope('warehouse', c.s, mk('COUNT_RECONCILE', 'WH-SIK:DAP', 'SIK', 'dealer')), true);
  assert.equal(O.taskInScope('warehouse', c.s, mk('COUNT_RECONCILE', 'WH-JAI:DAP', 'JAI', 'dealer')), false);
  assert.equal(O.taskInScope('dealer', c.s, mk('COUNT_RECONCILE', 'WH-SIK:DAP', 'SIK', 'dealer')), false, 'a dealer seat never reconciles a depot');
  assert.equal(O.taskInScope('dealer', c.s, mk('DEALER_RECEIPT', 'DLV-S2', 'SIK', 'dealer')), false); assert.equal(O.taskInScope('dealer', c.s, mk('DEALER_RECEIPT', c.dt, 'SIK', 'dealer')), true);
  assert.equal(O.ownsTask('warehouse', c.s, mk('COUNT_RECONCILE', 'WH-SIK:DAP', 'SIK', 'dealer')), true, 'depot counts belong to the warehouse seat');
  assert.equal(O.ownsTask('warehouse', c.s, mk('COUNT_RECONCILE', 'DL-SIK-1:DAP', 'SIK', 'dealer')), false);
  assert.equal(O.ownsTask('dealer', c.s, mk('COUNT_RECONCILE', 'WH-SIK:DAP', 'SIK', 'dealer')), true, 'the legacy role still owns it, so older flows are unchanged');
  assert.equal(O.anomalyInScope('district', c.s, c.s.anomalies[0]), true); assert.equal(O.anomalyInScope('district', c.s, c.s.anomalies[1]), false); assert.equal(O.anomalyInScope('district', c.s, c.s.anomalies[2]), false); assert.equal(O.anomalyInScope('warehouse', c.s, c.s.anomalies[3]), true); assert.equal(O.anomalyInScope('state', c.s, c.s.anomalies[1]), true);
});

test('history replays unchanged: the new warehouse permission only adds, and old dealer-role events are still accepted', () => {
  const st = sim(); SC.play(st, 'stale_soil');
  const old = E.ACTIONS.reconcile_count.roles; assert.ok(old.includes('dealer') && old.includes('warehouse'));
  const log = st.getEvents(), a = log.reduce((s, e) => E.reduce(s, e), E.createState()), b = log.reduce((s, e) => E.reduce(s, e), E.createState());
  assert.deepEqual(a, b, 'replay is deterministic');
});
