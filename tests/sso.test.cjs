/* RajSSO Integration Sandbox data-layer tests. Scope: SOURCE HARNESS (Node, deterministic, synthetic).
 * The sandbox is a demonstration of a PROPOSED access flow, not authentication; these tests pin that honesty down. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const S = require('../dashboard/src/sso.js'), E = require('../dashboard/src/engine.js');

const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, raw: m }; };
const text = o => JSON.stringify(o);

test('eight fictional personas with unique ids, bilingual names and a workspace each', () => {
  assert.equal(S.PERSONAS.length, 8);
  assert.equal(new Set(S.PERSONAS.map(p => p.id)).size, 8);
  assert.equal(new Set(S.PERSONAS.map(p => p.role)).size, 8);
  for (const p of S.PERSONAS) {
    assert.ok(p.en && p.hi && p.home, p.id + ' has English, Hindi and a home workspace');
    assert.match(p.id, /^DEMO-/, p.id + ' is visibly a demonstration identity');
    assert.ok(Array.isArray(p.scope) && p.scope[0] && p.scope[1], p.id + ' states its scope in both languages');
  }
  assert.deepEqual(S.PERSONAS.map(p => p.role).sort(), ['all', 'dealer', 'district', 'farmer', 'qc', 'research', 'state', 'warehouse']);
});

test('no persona or flow text claims official status, and none carries a credential field', () => {
  const all = text(S.PERSONAS) + text(S.PROPOSED_FLOW);
  for (const p of S.PERSONAS) for (const k of Object.keys(p)) assert.doesNotMatch(k, /pass|otp|aadhaar|token|secret|email|phone|mobile/i, 'persona field ' + k);
  assert.doesNotMatch(all, /official (?:login|portal) of|authenticated by|verified by the state/i);
});

test('the proposed production flow is four steps, shown as proposed, with credentials only at the State portal', () => {
  assert.equal(S.PROPOSED_FLOW.length, 4);
  assert.deepEqual(S.PROPOSED_FLOW.map(x => x.n), [1, 2, 3, 4]);
  for (const x of S.PROPOSED_FLOW) assert.ok(x.en && x.hi && Array.isArray(x.note));
  assert.match(S.PROPOSED_FLOW[0].note[0], /only on the State/i);
});

test('start records a role choice only: simulated, versioned, nothing else', () => {
  const st = mem(), api = S.create(st);
  assert.equal(api.get(), null);
  assert.equal(api.start('dealer', 1000).role, 'dealer');
  const rec = api.get(); assert.equal(rec.role, 'dealer'); assert.equal(rec.simulated, true); assert.equal(rec.v, 1);
  assert.deepEqual(Object.keys(JSON.parse(st.raw[S.KEY])).sort(), ['role', 'simulated', 'since', 'v']);
  assert.equal(api.last(), 'dealer');
});

test('switching persona keeps the original start time; exit forgets the session but remembers the last role; restore brings it back', () => {
  const api = S.create(mem());
  api.start('state', 100); api.start('warehouse', 900);
  assert.equal(api.get().role, 'warehouse'); assert.equal(api.get().since, 100, 'switching is not a new sign-in');
  const had = api.exit(); assert.equal(had.role, 'warehouse'); assert.equal(api.get(), null);
  assert.equal(api.last(), 'warehouse');
  assert.equal(api.restore().role, 'warehouse'); assert.equal(api.get().role, 'warehouse');
  api.exit(); api.clearAll(); assert.equal(api.last(), null); assert.equal(api.restore(), null, 'nothing to restore after a full clear');
});

test('unknown personas are refused, and hostile or stale stored values fall back to no session', () => {
  const st = mem(), api = S.create(st);
  assert.throws(() => api.start('minister'), /UNKNOWN_PERSONA/);
  assert.throws(() => api.start('__proto__'), /UNKNOWN_PERSONA/);
  for (const bad of ['{not json', 'null', '"state"', JSON.stringify({ v: 2, role: 'state' }), JSON.stringify({ v: 1, role: 'president' }), JSON.stringify({ v: 1, role: 'constructor' })]) {
    st.raw[S.KEY] = bad; assert.equal(api.get(), null, 'rejected: ' + bad);
  }
  st.raw[S.LAST] = 'president'; assert.equal(api.last(), null);
});

test('follow() only updates an existing session and ignores unknown roles', () => {
  const api = S.create(mem());
  api.follow('dealer'); assert.equal(api.get(), null, 'no session, nothing to follow');
  api.start('state', 5); api.follow('qc'); assert.equal(api.get().role, 'qc');
  api.follow('nonsense'); assert.equal(api.get().role, 'qc');
});

test('unavailable or throwing storage degrades quietly instead of breaking the page', () => {
  const none = S.create(null); assert.equal(none.get(), null); assert.doesNotThrow(() => { none.start('farmer'); none.exit(); none.clearAll(); });
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() { throw new Error('denied'); } };
  const api = S.create(boom); assert.equal(api.get(), null); assert.doesNotThrow(() => { api.start('qc'); api.exit(); });
});

test('personas grant nothing by themselves: the engine permission table decides, and the evaluator can change nothing', () => {
  let s = E.createState();
  const act = (role, action, params) => { s = E.reduce(s, { type: 'ACTION', seq: s.audit.length, role, action, params: params || {} }); return s.audit[s.audit.length - 1]; };
  const ev = act('all', 'approve_plan', { planId: 'PLN-001' }); assert.equal(ev.outcome, 'REJECTED'); assert.equal(ev.reason, 'ROLE_NOT_PERMITTED');
  const ev2 = act('all', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 1 }); assert.equal(ev2.reason, 'ROLE_NOT_PERMITTED');
  const fm = act('farmer', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 1 }); assert.equal(fm.reason, 'ROLE_NOT_PERMITTED');
  const dl = act('dealer', 'allocate_dealer', { dealerId: 'DL-SIK-1', grade: 'DAP', qty: 1 }); assert.equal(dl.reason, 'ROLE_NOT_PERMITTED');
});
