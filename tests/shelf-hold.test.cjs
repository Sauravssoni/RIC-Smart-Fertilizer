/* Quality-hold propagation to goods already on a dealer shelf (engine rules 2). Scope: SOURCE HARNESS (Node, deterministic, synthetic).
 * Existing behaviour under test: dealer receipt puts goods on the shelf; farmer booking and collection draw only on the shelf. New behaviour: shelf goods
 * remember their lot, and under rules 2 goods from a held or flagged lot cannot be booked or collected. No earlier test file covers this.
 * User instruction: "retain the outstanding dealer-shelf quality-hold propagation ... preserve historical event replay". */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), ST = require('../dashboard/src/store.js'), AD = require('../dashboard/src/adapters.js'), SEED = require('../dashboard/src/seed.js');

/** rules: stamp events with a rule set (omit to behave like an event recorded before the stamp existed). */
function sim(rules) {
  let s = E.createState(); const events = [];
  const st = { getState: () => s, getEvents: () => events, dispatch(e) { e = Object.assign({}, e, { seq: events.length }); if (rules) e.rules = rules; events.push(e); s = E.reduce(s, e); return e; } };
  st.act = (role, action, params) => { st.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  return st;
}
const DL = 'DL-SIK-1', CASE = 'CASE-SIK-001', CASE2 = 'CASE-SIK-002';
const accepted = a => { assert.equal(a.outcome, 'ACCEPTED', a.action + ' -> ' + a.reason); return a; };
function onShelf(st, qty = 40) {
  const a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty })), d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }));
  accepted(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId })); return st.getState().lm.dtransit.find(x => x.id === d.result.dtId);
}
const shelfSum = (s, n, g) => E.shelfLotsOf(s, n, g).reduce((a, l) => a + l.qty, 0);

test('shelf goods remember their lots: lot quantities always sum to the traced shelf, through receipt, collection and counts', () => {
  const st = sim(E.RULES), dt = onShelf(st, 40); let s = st.getState();
  assert.equal(E.shelfOf(s, DL, 'DAP'), 40); assert.ok(Math.abs(shelfSum(s, DL, 'DAP') - 40) < 1e-9); assert.deepEqual(E.shelfLotsOf(s, DL, 'DAP').map(l => l.id).sort(), dt.lots.map(l => l.id).sort());
  const b = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE, bags: 4 })); accepted(st.act('farmer', 'collect', { bookingId: b.result.bookingId })); s = st.getState();
  assert.equal(E.shelfOf(s, DL, 'DAP'), 39.8); assert.ok(Math.abs(shelfSum(s, DL, 'DAP') - 39.8) < 1e-9, 'collection draws the lots down');
  accepted(st.act('dealer', 'reconcile_shelf', { dealerId: DL, grade: 'DAP', countedT: 41 })); s = st.getState(); assert.ok(Math.abs(shelfSum(s, DL, 'DAP') - 41) < 1e-9); assert.ok(E.shelfLotsOf(s, DL, 'DAP').some(l => l.id === 'UNTRACED' && Math.abs(l.qty - 1.2) < 1e-9), 'a counted surplus has no lot and says so');
  accepted(st.act('dealer', 'reconcile_shelf', { dealerId: DL, grade: 'DAP', countedT: 39 })); s = st.getState(); assert.ok(Math.abs(shelfSum(s, DL, 'DAP') - 39) < 1e-9); assert.ok(!E.shelfLotsOf(s, DL, 'DAP').some(l => l.id === 'UNTRACED'), 'a shortfall is taken from untraced goods first');
  assert.equal(E.conservation(s).ok, true);
});

test('a partial receipt puts only the accepted part of each lot on the shelf', () => {
  const st = sim(E.RULES), a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 40 })), d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }));
  accepted(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId, acceptQty: 25, note: 'Torn bags (synthetic)' })); const s = st.getState();
  assert.equal(E.shelfOf(s, DL, 'DAP'), 25); assert.ok(Math.abs(shelfSum(s, DL, 'DAP') - 25) < 1e-9); assert.equal(E.conservation(s).ok, true);
});

test('rules 2: a hold placed AFTER receipt reaches the shelf, so new bookings and collections of those goods are refused until QC clears it', () => {
  const st = sim(E.RULES), dt = onShelf(st, 40), lot = dt.lots[0].id;
  const early = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE, bags: 2 }));
  accepted(st.act('qc', 'hold_lot', { lotId: lot, reason: 'Moisture fail on retest (synthetic)' })); let s = st.getState();
  assert.equal(E.shelfOf(s, DL, 'DAP'), 40, 'the goods are still physically there'); assert.equal(E.shelfHeld(s, DL, 'DAP'), 40); assert.equal(E.shelfSellable(s, DL, 'DAP'), 0);
  const r = st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE2, bags: 1 }); assert.equal(r.outcome, 'REJECTED'); assert.equal(r.reason, 'LOT_HOLD'); assert.equal(r.detail.heldT, 40);
  const c = st.act('farmer', 'collect', { bookingId: early.result.bookingId }); assert.equal(c.outcome, 'REJECTED'); assert.equal(c.reason, 'LOT_HOLD'); assert.equal(st.getState().lm.bookings[early.result.bookingId].status, 'BOOKED', 'the booking stays open and can be cancelled');
  accepted(st.act('farmer', 'cancel_booking', { bookingId: early.result.bookingId }));
  accepted(st.act('qc', 'clear_lot', { lotId: lot, note: 'Re-sampled, within limit (synthetic)', sampleRef: 'SMP-SYN-9' })); s = st.getState();
  assert.equal(E.shelfHeld(s, DL, 'DAP'), 0); assert.equal(E.shelfSellable(s, DL, 'DAP'), 40);
  accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE2, bags: 1 })); assert.equal(E.conservation(st.getState()).ok, true);
});

test('rules 2: only the held share of a shelf is blocked; goods from cleared lots stay sellable, and a flagged lot counts as held', () => {
  const st = sim(E.RULES); onShelf(st, 40); const s0 = st.getState(); s0.lm.shelfLots[DL].DAP = [{ id: 'LOT-DAP-JAI-A', qty: 15 }, { id: 'LOT-DAP-SIK-A', qty: 25 }];
  const probe = Object.assign({}, s0, { lotStatus: Object.assign({}, s0.lotStatus, { 'LOT-DAP-JAI-A': { status: 'HELD' } }) });
  assert.equal(E.shelfHeld(probe, DL, 'DAP'), 15); assert.equal(E.shelfSellable(probe, DL, 'DAP'), 25);
  const flagged = Object.assign({}, s0, { lotStatus: { 'LOT-DAP-SIK-A': { status: 'FLAGGED' } } }); assert.equal(E.shelfHeld(flagged, DL, 'DAP'), 25, 'a flagged lot is treated as held until QC clears it');
});

test('a quality failure reported through the QC source (not only a manual hold) reaches goods already on a shelf', () => {
  const st = sim(E.RULES), dt = onShelf(st, 40), lot = dt.lots[0].id;
  st.dispatch({ type: 'ENVELOPE', envelope: AD.makeEnvelope({ id: 'ENV-QC-T', sourceId: 'RAJAGRIQC', kind: 'LOT_RESULT', payload: { lotId: lot, result: 'FAIL', sampleRef: 'SYN-SAMPLE-0099' }, asOfMin: 0 }) });
  const s = st.getState(); assert.equal(E.lotOk(s, lot), false, 'the failed lot is no longer cleared'); assert.ok(E.shelfHeld(s, DL, 'DAP') > 0, 'so it is held on the shelf');
  assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE, bags: 1 }).reason, 'LOT_HOLD');
});

test('history is untouched: events recorded before the rule stamp existed replay exactly as they did, hold or no hold', () => {
  const run = rules => { const st = sim(rules), dt = onShelf(st, 40); st.act('qc', 'hold_lot', { lotId: dt.lots[0].id, reason: 'Moisture fail on retest (synthetic)' }); const r = st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', farmerRef: CASE, bags: 2 }); return { st, r }; };
  const old = run(0), neu = run(E.RULES);
  assert.equal(old.r.outcome, 'ACCEPTED', 'an unstamped (earlier) event keeps the earlier outcome'); assert.equal(neu.r.reason, 'LOT_HOLD');
  const again = E.replay(old.st.getEvents()); assert.deepEqual(again.audit.map(a => a.outcome + ':' + a.reason), old.st.getState().audit.map(a => a.outcome + ':' + a.reason), 'replay of an old log reproduces its recorded outcomes');
  assert.equal(E.replay(neu.st.getEvents()).audit.slice(-1)[0].reason, 'LOT_HOLD', 'a stamped log replays under its own rules forever');
});

test('the store stamps every event it appends with the current rule set, and still replays unstamped logs', () => {
  const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, key: i => Object.keys(m)[i] || null, get length() { return Object.keys(m).length; } }; };
  const store = ST.create({ storage: mem(), channel: null }); store.dispatch({ type: 'CLOCK', minutes: 5, role: 'all' });
  assert.equal(store.getEvents()[0].rules, E.RULES);
  const seeded = mem(); seeded.setItem('urvara.slic.sim.v1', JSON.stringify({ schema: 1, seedId: SEED.SEED_ID, events: [{ type: 'CLOCK', minutes: 7, role: 'all', seq: 0 }] }));
  const legacy = ST.create({ storage: seeded, channel: null }); assert.equal(legacy.getEvents()[0].rules, undefined, 'the earlier event is left unstamped');
  assert.equal(legacy.getState().simMin, E.createState().simMin + 7, 'an earlier, unstamped log loads and replays');
});

test('district network cover is shown beside warehouse cover: moving stock to a dealer shelf lowers warehouse cover but not network cover, and risk still follows the warehouse', () => {
  const st = sim(E.RULES), m0 = E.metrics(st.getState(), 'SIK', 'DAP', 1); assert.equal(m0.shelf, 0); assert.ok(Math.abs(m0.netCover - m0.cover) < 1e-9, 'with empty shelves the two agree');
  const dt = onShelf(st, 40), m1 = E.metrics(st.getState(), 'SIK', 'DAP', 1);
  assert.ok(m1.cover < m0.cover, 'authorising stock for a dealer lowers warehouse cover (unchanged behaviour)'); assert.equal(m1.shelf, 40); assert.ok(Math.abs(m1.netStock - m0.stock) < 1e-9, 'network stock is conserved'); assert.ok(Math.abs(m1.netCover - m0.cover) < 1e-9, 'network cover is not lowered by the move');
  assert.equal(m1.risk, E.riskOf(m1.cover), 'planning and risk still use warehouse cover, so plans and old logs are unchanged');
  accepted(st.act('qc', 'hold_lot', { lotId: dt.lots[0].id, reason: 'Moisture fail on retest (synthetic)' })); const m2 = E.metrics(st.getState(), 'SIK', 'DAP', 1);
  assert.equal(m2.shelf, 0, 'goods on hold do not count as network cover'); assert.ok(m2.netCover < m1.netCover);
  const rows = E.districtRows(st.getState(), 'DAP', 1).find(r => r.districtId === 'SIK'); assert.equal(rows.netCover, m2.netCover);
});
