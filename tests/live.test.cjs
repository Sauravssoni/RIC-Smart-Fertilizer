/* Live replay script tests. Scope: SOURCE HARNESS (Node, deterministic, synthetic). The whole chain runs on the real engine. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), LS = require('../dashboard/src/live-script.js');
require('../dashboard/src/i18n.js');
function sim() {
  let s = E.createState(); const events = [];
  return { getState: () => s, getEvents: () => events, state: () => s, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
}
function runAll() { const h = sim(), res = LS.STEPS.map((_, i) => LS.runStep(h, i)); return { h, res }; }

test('the full chain completes: every step is accepted by the real engine', () => {
  const { h, res } = runAll(); res.forEach(r => assert.ok(r.ok, r.id + ' failed: ' + r.note));
  const s = h.getState(), a = Object.values(s.lm.allocs)[0], b = Object.values(s.lm.bookings)[0];
  assert.equal(a.status, 'DISPATCHED'); assert.equal(b.status, 'COLLECTED'); assert.equal(s.lm.dtransit.at(-1).state, 'RECEIVED');
  assert.ok(Object.values(s.plans).some(p => p.status === 'RECEIVED' && !p.seed), 'the inter-district plan was received');
});

test('before and after values are real: forecast rises, risk class changes, stock and shelf move', () => {
  const { res } = runAll(), by = id => res.find(r => r.id === id);
  assert.ok(by('sales').after.demandT > by('sales').before.demandT && by('bookings').after.demandT > by('sales').after.demandT, 'forecast up at each report');
  assert.deepEqual([by('sales').before.risk, by('sales').after.risk], ['ok', 'watch'], 'the sales report changes the risk class');
  assert.ok(by('bookings').after.coverDays < by('bookings').before.coverDays, 'cover falls as bookings arrive');
  assert.deepEqual([by('receive').before.risk, by('receive').after.risk], ['watch', 'ok'], 'receipt restores cover');
  assert.ok(LS.transitions(res).length >= 2);
  assert.ok(by('receive').after.warehouseT > by('receive').before.warehouseT, 'receipt raises district warehouse stock');
  assert.ok(by('dispatch_dealer').after.warehouseT < by('dispatch_dealer').before.warehouseT, 'dispatch to dealer lowers warehouse stock');
  assert.equal(by('dispatch_dealer').after.shelfT, 0, 'dispatch alone does not put stock on the shelf');
  assert.equal(by('receive_dealer').after.shelfT, 20); assert.equal(by('book').after.freeBags, by('book').before.freeBags - 2);
  assert.ok(by('collect').after.collectedT > 0 && by('collect').after.bookedT === 0);
});

test('every human decision is flagged scripted in the audit trail; system steps are not decisions', () => {
  const { h, res } = runAll(); const human = res.filter(r => r.who !== 'system'); assert.ok(human.length >= 8);
  human.forEach(r => { assert.ok(r.audit.length > 0, r.id); assert.ok(r.audit.every(a => a.scripted === true), r.id + ' must be scripted'); });
  assert.ok(h.getState().audit.filter(a => a.actor && a.actor.role !== 'all' && a.type === 'ACTION').every(a => a.actor.scripted));
});

test('quantity is conserved through the whole chain and replay is deterministic', () => {
  const { h } = runAll(); const c = E.conservation(h.getState()); assert.ok(c.ok !== false, JSON.stringify(c));
  const again = E.replay(h.getEvents()); assert.deepEqual(again.lm, h.getState().lm); assert.equal(again.audit.length, h.getState().audit.length);
});

test('a step that cannot run reports the reason instead of faking success', () => {
  const h = sim(); const r = LS.runStep(h, 3); assert.equal(r.ok, false); assert.match(r.note, /NO_PLAN/); assert.equal(LS.runStep(h, 99).ok, false);
});

test('step titles exist in both languages', () => { LS.STEPS.forEach(s => { assert.ok(s.en && s.hi && s.who && s.phase, s.id); assert.notEqual(s.en, s.hi); }); });
