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

test('the dealer seat hides the legacy dispatch and receive permissions the engine keeps for old logs', () => {
  assert.deepEqual(O.OFFICERS.dealer.hideCan, ['dispatch', 'receive']);
  for (const a of O.OFFICERS.dealer.hideCan) assert.ok(E.ACTIONS[a].roles.includes('dealer'), 'engine still permits ' + a + ' so old logs replay');
  assert.ok(E.ACTIONS.dispatch.roles.includes('warehouse'));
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
