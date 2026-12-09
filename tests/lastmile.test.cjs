/* Last-mile distribution tests. Scope: SOURCE HARNESS (Node, deterministic, synthetic).
 * Warehouse stock -> authorised dealer allocation -> dealer dispatch -> dealer receipt -> shelf -> farmer booking -> collection. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), SC = require('../dashboard/src/scenarios.js'), H = require('../dashboard/src/hash.js'), I = require('../dashboard/src/i18n.js');
require('../dashboard/src/i18n-fg.js'); require('../dashboard/src/i18n-as.js'); require('../dashboard/src/i18n-gd.js'); require('../dashboard/src/i18n-ev.js'); require('../dashboard/src/i18n-lm.js');

function sim() {
  let s = E.createState(); const events = [];
  const st = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  st.act = (role, action, params) => { st.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  return st;
}
const DL = 'DL-SIK-1', DL2 = 'DL-SIK-2', CASE = 'CASE-SIK-001', CASE2 = 'CASE-SIK-002', WH = 'WH-SIK';
const accepted = a => { assert.equal(a.outcome, 'ACCEPTED', a.action + ' -> ' + a.reason); return a; };
const cons = st => { const c = E.conservation(st.getState()); assert.equal(c.ok, true, JSON.stringify(c)); return c; };
/** allocate -> dispatch -> receive, returning the ids. */
function chain(st, qty = 40, accept) {
  const a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty })), allocId = a.result.allocId;
  const d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId })), dtId = d.result.dtId;
  const r = accept == null ? st.act('dealer', 'receive_dealer', { dtId }) : st.act('dealer', 'receive_dealer', { dtId, acceptQty: accept, note: 'Damaged bags on arrival' });
  return { allocId, dtId, r };
}

test('a warehouse receipt alone never creates dealer shelf stock or availability', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const p = Object.values(st.getState().plans).filter(x => x.districtId === 'SIK' && !x.seed).pop();
  st.act('district', 'recommend_plan', { planId: p.id, note: 'Field officer confirmed demand' }); st.act('state', 'approve_plan', { planId: p.id }); accepted(st.act('warehouse', 'dispatch', { planId: p.id }));
  const tr = st.getState().transit.find(t => t.planId === p.id); accepted(st.act('warehouse', 'receive', { transitId: tr.id }));
  const s = st.getState(); assert.equal(E.shelfOf(s, DL, 'DAP'), 0); assert.equal(E.shelfFree(s, DL, 'DAP'), 0); assert.equal(E.shelfOf(s, DL2, 'DAP'), 0); cons(st);
  const b = st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: CASE }); assert.equal(b.outcome, 'REJECTED'); assert.equal(b.reason, 'INSUFFICIENT_SHELF');
});

test('full chain: quantities are conserved at every step and the shelf reflects only recorded dealer receipts', () => {
  const st = sim(), w0 = E.onHand(st.getState(), WH, 'DAP');
  const a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 40 })); cons(st); assert.equal(E.allocPending(st.getState(), WH, 'DAP'), 40); assert.equal(E.onHand(st.getState(), WH, 'DAP'), w0);
  const d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId })); const c1 = cons(st); assert.equal(E.onHand(st.getState(), WH, 'DAP'), w0 - 40); assert.equal(c1.grades.DAP.dealerChannel, 40); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 0);
  accepted(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId })); const c2 = cons(st); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 40); assert.equal(c2.grades.DAP.dealerChannel, 40);
  const bk = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 4, farmerRef: CASE })); assert.equal(bk.result.qtyT, 0.2); assert.equal(E.shelfFree(st.getState(), DL, 'DAP'), 39.8); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 40); cons(st);
  accepted(st.act('farmer', 'collect', { bookingId: bk.result.bookingId })); const c3 = cons(st); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 39.8); assert.equal(st.getState().lm.collected.DAP, 0.2); assert.equal(c3.grades.DAP.dealerChannel, 40);
  assert.equal(st.getState().lm.bookings[bk.result.bookingId].status, 'COLLECTED'); assert.equal(st.getState().lm.allocs[a.result.allocId].status, 'DISPATCHED');
  assert.equal(Object.values(st.getState().tasks).filter(t => t.status === 'OPEN' && ['DEALER_DISPATCH', 'DEALER_RECEIPT'].includes(t.type)).length, 0);
});

test('role permissions: each step belongs to its own role', () => {
  const st = sim(); const deny = (role, action, params) => assert.equal(st.act(role, action, params).reason, 'ROLE_NOT_PERMITTED', role + ' ' + action);
  for (const role of ['all', 'state', 'warehouse', 'dealer', 'qc', 'farmer']) deny(role, 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 5 });
  const { allocId, dtId } = chain(st, 20);
  for (const role of ['all', 'state', 'district', 'dealer', 'qc', 'farmer']) deny(role, 'dispatch_dealer', { allocId });
  for (const role of ['all', 'state', 'district', 'warehouse', 'qc', 'farmer']) deny(role, 'receive_dealer', { dtId });
  for (const role of ['all', 'state', 'district', 'warehouse', 'dealer', 'qc']) { deny(role, 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: CASE }); deny(role, 'collect', { bookingId: 'BKG-001' }); }
  assert.equal(E.can('warehouse', 'dispatch'), true); assert.equal(E.can('dealer', 'dispatch'), true, 'legacy dealer role keeps warehouse transfers'); assert.equal(E.can('farmer', 'dispatch'), false);
});

test('over-allocation is refused and pending allocations are committed stock that transfer plans cannot spend', () => {
  const st = sim(), s0 = st.getState(), free = E.issuable(s0, WH, 'DAP');
  const r = st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: free + 1 }); assert.equal(r.reason, 'OVER_ALLOCATION'); assert.ok(r.detail === null || r.detail.freeT >= 0);
  for (const q of [0, -3, NaN, 'x', 5000]) assert.equal(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: q }).reason, 'BAD_QTY');
  assert.equal(st.act('district', 'allocate_dealer', { dealerId: 'WH-SIK', grade: 'DAP', qty: 5 }).reason, 'ENTITY_UNKNOWN');
  accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: free - 10 }));
  assert.equal(st.act('district', 'allocate_dealer', { dealerId: DL2, grade: 'DAP', qty: 11 }).reason, 'OVER_ALLOCATION');
  accepted(st.act('district', 'allocate_dealer', { dealerId: DL2, grade: 'DAP', qty: 10 })); assert.equal(E.allocPending(st.getState(), WH, 'DAP'), free); cons(st);
});

test('partial fulfilment: a held lot limits the dispatch, the rest stays open and can be closed and released', () => {
  const st = sim(), lots = E.lotsAt(st.getState(), WH, 'DAP'); assert.ok(lots.length >= 2);
  const q = lots[0].qty + 30, a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: q }));
  accepted(st.act('qc', 'hold_lot', { lotId: lots[lots.length - 1].id, reason: 'Sample failed moisture check' }));
  const free = E.issuable(st.getState(), WH, 'DAP'); assert.ok(free < E.onHand(st.getState(), WH, 'DAP'));
  const d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId, qty: q })); assert.ok(d.result.qtyT <= free); cons(st);
  const al = st.getState().lm.allocs[a.result.allocId];
  if (d.result.qtyT < q) { assert.equal(al.status, 'PARTIAL'); assert.equal(d.result.shortT > 0, true); const more = st.act('warehouse', 'dispatch_dealer', { allocId: al.id }); if (more.outcome === 'ACCEPTED') cons(st); }
  const al2 = st.getState().lm.allocs[al.id];
  if (al2.status === 'PARTIAL') { accepted(st.act('warehouse', 'close_allocation', { allocId: al.id })); assert.equal(st.getState().lm.allocs[al.id].status, 'CLOSED_SHORT'); assert.equal(E.allocPending(st.getState(), WH, 'DAP'), 0); }
  assert.equal(st.act('warehouse', 'dispatch_dealer', { allocId: al.id }).outcome, 'REJECTED'); cons(st);
});

test('quality hold on goods in transit blocks acceptance; the dealer can reject them back to the warehouse', () => {
  const st = sim(), w0 = E.onHand(st.getState(), WH, 'DAP');
  const a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 30 })), d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }));
  const dt = st.getState().lm.dtransit.find(x => x.id === d.result.dtId); accepted(st.act('qc', 'hold_lot', { lotId: dt.lots[0].id, reason: 'Retest requested by laboratory' }));
  assert.equal(st.act('dealer', 'receive_dealer', { dtId: dt.id }).reason, 'LOT_HOLD'); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 0);
  assert.equal(st.act('dealer', 'receive_dealer', { dtId: dt.id, acceptQty: 0 }).reason, 'NOTE_REQUIRED');
  const rj = accepted(st.act('dealer', 'receive_dealer', { dtId: dt.id, acceptQty: 0, note: 'Held by quality control' })); assert.equal(rj.result.rejectedT, 30);
  const s = st.getState(); assert.equal(s.lm.dtransit.find(x => x.id === dt.id).state, 'REJECTED'); assert.equal(E.shelfOf(s, DL, 'DAP'), 0); assert.equal(E.onHand(s, WH, 'DAP'), w0); cons(st);
  assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: CASE }).reason, 'INSUFFICIENT_SHELF');
});

test('a route hold on the warehouse-to-dealer corridor stops dispatch and receipt', () => {
  const st = sim(); accepted(st.act('qc', 'hold_route', { from: WH, to: DL, reason: 'Road closed for repair' }));
  const a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 10 })); assert.equal(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }).reason, 'ROUTE_HOLD');
  accepted(st.act('qc', 'clear_route', { from: WH, to: DL, note: 'Reopened after inspection' })); const d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }));
  accepted(st.act('qc', 'hold_route', { from: WH, to: DL, reason: 'Flooding on the same road' })); assert.equal(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId }).reason, 'ROUTE_HOLD'); cons(st);
});

test('partial receipt: only accepted bags reach the shelf, the rejected part returns, and a reason is mandatory', () => {
  const st = sim(), w0 = E.onHand(st.getState(), WH, 'DAP'), a = accepted(st.act('district', 'allocate_dealer', { dealerId: DL, grade: 'DAP', qty: 50 })), d = accepted(st.act('warehouse', 'dispatch_dealer', { allocId: a.result.allocId }));
  assert.equal(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId, acceptQty: 45 }).reason, 'NOTE_REQUIRED'); assert.equal(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId, acceptQty: 51, note: 'too many' }).reason, 'BAD_QTY');
  assert.equal(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId, acceptQty: -1, note: 'negative' }).reason, 'BAD_QTY');
  const r = accepted(st.act('dealer', 'receive_dealer', { dtId: d.result.dtId, acceptQty: 45, note: 'Five bags torn in transit' })); assert.deepEqual([r.result.acceptedT, r.result.rejectedT], [45, 5]);
  const s = st.getState(), dt = s.lm.dtransit.find(x => x.id === d.result.dtId); assert.equal(dt.state, 'PARTIAL_RECEIVED'); assert.equal(E.shelfOf(s, DL, 'DAP'), 45); assert.equal(E.onHand(s, WH, 'DAP'), w0 - 45); cons(st);
});

test('duplicate protection: receipts, collections and bookings cannot be repeated', () => {
  const st = sim(), { dtId, r } = chain(st, 30); accepted(r);
  assert.equal(st.act('dealer', 'receive_dealer', { dtId }).outcome, 'SUPPRESSED'); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 30);
  const b = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 2, farmerRef: CASE })); assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 2, farmerRef: CASE }).reason, 'DUPLICATE_BOOKING');
  accepted(st.act('farmer', 'collect', { bookingId: b.result.bookingId })); assert.equal(st.act('farmer', 'collect', { bookingId: b.result.bookingId }).outcome, 'SUPPRESSED'); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 29.9);
  assert.equal(st.act('farmer', 'cancel_booking', { bookingId: b.result.bookingId }).reason, 'BAD_STATE'); assert.equal(st.act('farmer', 'collect', { bookingId: 'BKG-999' }).reason, 'BOOKING_UNKNOWN');
  accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: CASE })); cons(st);
});

test('booking guards: shelf limit, bag limit, district and unknown entities; cancel frees the shelf', () => {
  const st = sim(); chain(st, 1);                                       // 1 t = 20 bags
  assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 11, farmerRef: CASE }).reason, 'BAD_QTY'); assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 0, farmerRef: CASE }).reason, 'BAD_QTY'); assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1.5, farmerRef: CASE }).reason, 'BAD_QTY');
  assert.equal(st.act('farmer', 'book', { dealerId: 'DL-JAI-1', grade: 'DAP', bags: 1, farmerRef: CASE }).reason, 'OUT_OF_DISTRICT'); assert.equal(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: 'CASE-NOPE' }).reason, 'ENTITY_UNKNOWN');
  const b1 = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 10, farmerRef: CASE })); const b2 = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 10, farmerRef: CASE2 }));
  assert.equal(E.shelfFree(st.getState(), DL, 'DAP'), 0); const over = st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 1, farmerRef: 'CASE-SIK-003' }); assert.equal(over.reason, 'INSUFFICIENT_SHELF'); assert.equal(over.detail.availableBags, 0);
  accepted(st.act('farmer', 'cancel_booking', { bookingId: b2.result.bookingId })); assert.equal(E.shelfFree(st.getState(), DL, 'DAP'), 0.5); assert.equal(st.getState().lm.bookings[b1.result.bookingId].status, 'BOOKED'); cons(st);
});

test('shelf reconciliation adjusts the ledger without breaking conservation and cannot go below booked stock', () => {
  const st = sim(); chain(st, 10); const b = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 4, farmerRef: CASE }));
  assert.equal(st.act('dealer', 'reconcile_shelf', { dealerId: DL, grade: 'DAP', countedT: 0.1 }).reason, 'BELOW_BOOKINGS');
  const r = accepted(st.act('dealer', 'reconcile_shelf', { dealerId: DL, grade: 'DAP', countedT: 9.5 })); assert.equal(r.result.deltaT, -0.5); assert.equal(E.shelfOf(st.getState(), DL, 'DAP'), 9.5); cons(st);
  accepted(st.act('farmer', 'collect', { bookingId: b.result.bookingId })); cons(st);
});

test('the chain replays deterministically and survives a replay from the stored events', () => {
  const st = sim(); const { dtId } = chain(st, 25); const b = accepted(st.act('farmer', 'book', { dealerId: DL, grade: 'DAP', bags: 3, farmerRef: CASE })); st.act('farmer', 'collect', { bookingId: b.result.bookingId });
  const replayed = E.replay(JSON.parse(JSON.stringify(st.getEvents()))); assert.equal(H.canonical(replayed), H.canonical(st.getState())); assert.equal(E.conservation(replayed).ok, true); assert.ok(dtId);
});

test('older event logs (before the last-mile model) replay unchanged and stay conserved', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const p = Object.values(st.getState().plans).filter(x => x.districtId === 'SIK' && !x.seed).pop();
  st.act('district', 'recommend_plan', { planId: p.id, note: 'Field officer confirmed demand' }); st.act('state', 'approve_plan', { planId: p.id }); st.act('dealer', 'dispatch', { planId: p.id });
  const tr = st.getState().transit.find(t => t.planId === p.id); st.act('dealer', 'receive', { transitId: tr.id }); const s = E.replay(st.getEvents());
  assert.equal(E.conservation(s).ok, true); assert.equal(s.lm.dtransit.length, 0); assert.equal(Object.values(s.tasks).some(t => t.type === 'DISPATCH' && t.ownerRole === 'warehouse'), true);
});

test('i18n: every last-mile action, reason, status and task has English and Hindi text', () => {
  const need = []; const add = (pre, list) => list.forEach(k => { if (!I.D[pre + k]) need.push(pre + k); });
  add('act.', ['allocate_dealer', 'dispatch_dealer', 'close_allocation', 'receive_dealer', 'reconcile_shelf', 'book', 'collect', 'cancel_booking']); add('task.', ['DEALER_DISPATCH', 'DEALER_RECEIPT']); add('role.', E.ROLES);
  add('reason.', ['ALLOC_UNKNOWN', 'DTRANSIT_UNKNOWN', 'BOOKING_UNKNOWN', 'OVER_ALLOCATION', 'NO_STOCK', 'BAD_QTY', 'OUT_OF_DISTRICT', 'DUPLICATE_BOOKING', 'INSUFFICIENT_SHELF', 'BELOW_BOOKINGS', 'LOT_HOLD', 'ROUTE_HOLD', 'NOTE_REQUIRED', 'BAD_STATE', 'NOT_IN_TRANSIT', 'ENTITY_UNKNOWN']);
  add('alloc.status.', ['AUTHORISED', 'PARTIAL', 'DISPATCHED', 'CLOSED_SHORT', 'CANCELLED']); add('dt.status.', ['IN_TRANSIT', 'RECEIVED', 'PARTIAL_RECEIVED', 'REJECTED']); add('bk.status.', ['BOOKED', 'COLLECTED', 'CANCELLED']);
  assert.deepEqual(need, []); assert.equal(I.parity().ok, true);
  const src = require('fs').readFileSync(require.resolve('../dashboard/src/engine.js'), 'utf8'), codes = new Set([...src.matchAll(/\bno\((?:held \? )?'([A-Z_]+)'(?: : '([A-Z_]+)')?/g)].flatMap(m => [m[1], m[2]]).filter(c => c && !c.endsWith('_')));
  const miss = [...codes].filter(c => !I.D['reason.' + c]); assert.deepEqual(miss, []);
});
