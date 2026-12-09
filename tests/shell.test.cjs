/* Application-shell data layer tests. Scope: SOURCE HARNESS (Node, deterministic, synthetic). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), SC = require('../dashboard/src/scenarios.js'), D = require('../dashboard/src/shell-data.js');

function sim() {
  let s = E.createState(); const events = [];
  const st = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  st.act = (role, action, params) => { st.dispatch({ type: 'ACTION', role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  return st;
}
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, raw: m }; };

test('preferences: defaults, round trip, and invalid or hostile stored values fall back safely', () => {
  const s = mem(); assert.deepEqual(D.loadPrefs(s), D.sanitise(null)); assert.equal(D.loadPrefs(s).grade, 'DAP');
  assert.equal(D.savePrefs(s, { grade: 'UREA', district: 'SIK', crop: 'Wheat', week: 3, textSize: 'large', density: 'compact', lang: 'hi' }), true);
  const p = D.loadPrefs(s); assert.deepEqual([p.grade, p.district, p.crop, p.week, p.textSize, p.density, p.lang], ['UREA', 'SIK', 'Wheat', 3, 'large', 'compact', 'hi']);
  s.setItem(D.PREF_KEY, JSON.stringify({ v: 1, grade: '<script>', district: 'ZZZ', crop: 'Opium', week: 9, textSize: 'huge', density: 'x', lang: 'fr', seenAudit: -4 }));
  const q = D.loadPrefs(s); assert.deepEqual([q.grade, q.district, q.crop, q.week, q.textSize, q.density, q.lang, q.seenAudit], ['DAP', 'ALL', 'ALL', 1, 'normal', 'comfortable', null, 0]);
  s.setItem(D.PREF_KEY, '{not json'); assert.equal(D.loadPrefs(s).grade, 'DAP'); s.setItem(D.PREF_KEY, JSON.stringify({ v: 2, grade: 'UREA' })); assert.equal(D.loadPrefs(s).grade, 'DAP');
  assert.equal(D.loadPrefs(null).district, 'ALL'); assert.equal(D.savePrefs(null, {}), false);
  assert.equal(D.savePrefs({ setItem() { throw new Error('quota'); } }, {}), false);
});

test('notifications: derived from the log, anomalies, district risk and freshness, never invented', () => {
  const st = sim(); let n = D.notifications(st.getState()); assert.equal(n.alerts.filter(a => a.kind === 'anomaly').length, 0); assert.equal(n.events.length, 0);
  SC.play(st, 'demand_surge'); n = D.notifications(st.getState());
  assert.ok(n.events.length > 0 && n.events.every(e => e.kind === 'event' && e.audit)); assert.ok(n.events.every((e, i, a) => i === 0 || a[i - 1].n > e.n), 'newest first');
  const open = st.getState().anomalies.filter(a => a.status === 'OPEN').length; assert.equal(n.alerts.filter(a => a.kind === 'anomaly').length, open);
  assert.ok(n.alerts.every((a, i, arr) => i === 0 || ({ critical: 0, warn: 1, info: 2 })[arr[i - 1].severity] <= ({ critical: 0, warn: 1, info: 2 })[a.severity]), 'critical first');
  st.act('state', 'approve_plan', { planId: 'PLN-404' }); n = D.notifications(st.getState()); assert.equal(n.events[0].audit.outcome, 'REJECTED'); assert.equal(n.events[0].severity, 'warn');
  st.dispatch({ type: 'CLOCK', minutes: 30 * 60, role: 'all' }); assert.ok(D.notifications(st.getState()).events.every(e => e.audit.type !== 'CLOCK'));
});

test('unread count follows the last seen event, and a reset restarts it', () => {
  const st = sim(); assert.equal(D.unreadCount(st.getState(), 0), 0); SC.play(st, 'demand_surge'); const total = D.unreadCount(st.getState(), 0); assert.ok(total > 0);
  const seen = D.latestAuditN(st.getState()); assert.equal(D.unreadCount(st.getState(), seen), 0);
  st.act('district', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 5 }); assert.equal(D.unreadCount(st.getState(), seen), 1);
  assert.equal(D.unreadCount(sim().getState(), 999), 0, 'seen pointer beyond a reset log does not hide new events'); const fresh = sim(); fresh.act('district', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 5 }); assert.equal(D.unreadCount(fresh.getState(), 999), 1);
});

test('freshness summary counts each source feed and flags the worst state', () => {
  const st = sim(), f0 = D.freshnessSummary(st.getState()); assert.equal(f0.total, E.freshnessTable(st.getState()).length); assert.equal(f0.fresh + f0.stale + f0.noData, f0.total); assert.ok(['FRESH', 'PARTIAL', 'STALE'].includes(f0.worst));
  SC.play(st, 'demand_surge'); const f1 = D.freshnessSummary(st.getState()); assert.ok(f1.fresh > f0.fresh, 'accepted envelopes make feeds fresh'); st.dispatch({ type: 'CLOCK', minutes: 20 * 1440, role: 'all' }); assert.equal(D.freshnessSummary(st.getState()).worst, 'STALE');
});

test('task inbox: role-scoped, ordered by urgency, evaluator sees all, routes are valid views', () => {
  const st = sim(); SC.play(st, 'demand_surge'); const s = st.getState();
  const dist = D.taskInbox(s, 'district'); assert.ok(dist.length > 0 && dist.every(t => t.ownerRole === 'district' && t.status === 'OPEN')); assert.equal(D.taskInbox(s, 'farmer').length, 0);
  const all = D.taskInbox(s, 'all'); assert.equal(all.length, Object.values(s.tasks).filter(t => t.status === 'OPEN').length); assert.ok(all.every(t => t.route === 'inbox'));
  const p = Object.values(s.plans).filter(x => x.districtId === 'SIK' && !x.seed).pop(); st.act('district', 'recommend_plan', { planId: p.id, note: 'Confirmed locally' });
  const stt = D.taskInbox(st.getState(), 'state'); assert.ok(stt.some(t => t.type === 'TRANSFER_APPROVE')); const ordered = stt.map(t => D.TASK_ORDER.indexOf(t.type)); assert.deepEqual(ordered, ordered.slice().sort((a, b) => a - b));
  st.act('state', 'approve_plan', { planId: p.id }); st.act('warehouse', 'dispatch', { planId: p.id }); const wh = D.taskInbox(st.getState(), 'warehouse'); assert.ok(wh.some(t => t.type === 'RECEIPT') && wh.every(t => t.route === 'work'));
});

test('search: districts, facilities, farms, lots, plans, allocations and bookings are findable in both languages', () => {
  const st = sim(); SC.play(st, 'demand_surge'); st.act('district', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 12 });
  const s = st.getState(), q = x => D.search(s, x);
  assert.deepEqual(q(''), []); assert.deepEqual(q('s'), []); assert.deepEqual(q('   '), []);
  assert.equal(q('sikar')[0].type, 'district'); assert.equal(q('सीकर')[0].id, 'SIK'); assert.equal(q('सीकर')[0].route, 'twin'); assert.deepEqual(q('sikar')[0].sel.district, 'SIK');
  assert.ok(q('DL-SIK-1').some(r => r.type === 'dealer' && r.route === 'work')); assert.ok(q('WH-SIK').some(r => r.type === 'warehouse' && r.route === 'stock'));
  assert.ok(q('CASE-SIK-001').some(r => r.type === 'farm' && r.sel.caseId === 'CASE-SIK-001')); assert.ok(q('LOT-DAP-SIK-A').some(r => r.type === 'lot'));
  assert.ok(q('PLN-').some(r => r.type === 'plan')); assert.ok(q('ALC-001').some(r => r.type === 'allocation')); assert.equal(q('ALC-001')[0].id, 'ALC-001');
  assert.ok(q('सरसों').every(r => typeof r.label === 'string')); assert.ok(q('सरसों').some(r => r.type === 'farm'), 'Hindi crop name finds farms');
  assert.deepEqual(q('zzzz-nothing'), []); assert.ok(q('a').length === 0); assert.ok(D.search(s, 'sik', 3).length <= 3); assert.ok(q("<img onerror=alert(1)>").length === 0);
  assert.ok(Object.keys(q('sikar')[0]).every(k => k !== 'hay'));
});
