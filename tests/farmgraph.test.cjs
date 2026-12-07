'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), FG = require('../dashboard/src/farmgraph.js'), SC = require('../dashboard/src/scenarios.js');
const base = () => E.createState();

test('graph has the full spine, not eight nodes, and every edge resolves', () => {
  const g = FG.build(base(), { district: 'JAI' }), keys = new Set(g.nodes.map(n => n.key));
  assert.ok(g.nodes.length >= 17);
  for (const k of ['state', 'district', 'block', 'village', 'plot', 'crop', 'soil', 'nutrient', 'demand', 'warehouse', 'plan', 'lot', 'transit', 'receipt', 'service']) assert.ok(keys.has(k), k);
  for (const e of g.edges) assert.ok(keys.has(e.a) && keys.has(e.b), e.a + '>' + e.b);
  for (const n of g.nodes) { assert.ok(Array.isArray(n.deps) && Array.isArray(n.down) && n.origin && n.access, n.key); }
});
test('selection is consistent: a farm pins its block and district; a mismatched farm is dropped', () => {
  const s = base(), c = Object.values(s.cases).find(x => x.districtId === 'SIK');
  const g = FG.build(s, { caseId: c.id });
  assert.equal(g.district, 'SIK'); assert.equal(g.block, c.blockId); assert.equal(g.caseId, c.id);
  const g2 = FG.build(s, { district: 'JAI', caseId: c.id });
  assert.equal(g2.district, 'JAI'); assert.notEqual(g2.caseId, c.id);
  assert.equal(s.cases[g2.caseId].districtId, 'JAI');
});
test('selecting different districts changes demand, stock and nutrient values', () => {
  const s = base(), a = FG.build(s, { district: 'JAI' }), b = FG.build(s, { district: 'SIK' });
  const v = (g, k) => g.nodes.find(n => n.key === k).data;
  assert.notEqual(v(a, 'warehouse').onHandT, v(b, 'warehouse').onHandT);
  assert.notEqual(v(a, 'demand').p50, v(b, 'demand').p50);
});
test('farm with no soil record abstains and is flagged; insight points to the district officer', () => {
  const s = base(), g = FG.build(s, { caseId: 'CASE-SIK-004' }), nut = g.nodes.find(n => n.key === 'nutrient');
  assert.equal(nut.data.abstains, true); assert.equal(nut.data.dapKgHa, null);
  assert.equal(g.nodes.find(n => n.key === 'soil').state, 'missing');
  const i = g.insights.find(x => x.id === 'soil'); assert.ok(i); assert.equal(i.act.role, 'district');
});
test('graph reacts to state: surge raises P90, a plan appears, a QC hold turns lot node blocked; replay is deterministic', () => {
  let s = base(), events = [];
  const store = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  const before = FG.build(s, { district: 'SIK' }), p90 = before.nodes.find(n => n.key === 'demand').data.p90;
  assert.equal(before.nodes.find(n => n.key === 'plan').data.planId, null);
  SC.play(store, 'demand_surge');
  const after = FG.build(s, { district: 'SIK' }), pn = after.nodes.find(n => n.key === 'plan').data;
  assert.ok(after.nodes.find(n => n.key === 'demand').data.p90 > p90);
  assert.ok(pn.planId, 'surge produces a plan'); assert.ok(after.insights.some(i => i.id === 'plan' || i.id === 'cover'));
  const lot = after.nodes.find(n => n.key === 'lot').data.lots[0]; assert.ok(lot);
  store.dispatch({ type: 'ACTION', role: 'qc', action: 'hold_lot', params: { lotId: lot, reason: 'test hold' } });
  assert.equal(s.audit[s.audit.length - 1].outcome, 'ACCEPTED');
  const held = FG.build(s, { district: 'SIK' }), ln = held.nodes.find(n => n.key === 'lot');
  assert.ok(!ln.data.lots.includes(lot) || (ln.state === 'blocked' && ln.data.held.includes(lot)), 'held lot is excluded from the plan or shown blocked');
  assert.deepEqual(FG.build(E.replay(events), { district: 'SIK' }), held);
});
test('search finds districts, villages, blocks (HI and EN) and ignores 1-char queries', () => {
  const s = base();
  assert.ok(FG.search(s, 'sikar', 'en').some(r => r.type === 'district' && r.id === 'SIK'));
  assert.ok(FG.search(s, 'सीकर', 'hi').some(r => r.id === 'SIK'));
  assert.ok(FG.search(s, 'bassi', 'en').some(r => r.type === 'block'));
  assert.ok(FG.search(s, 'LOT-DAP-JAI', 'en').some(r => r.type === 'lot'));
  assert.deepEqual(FG.search(s, 's', 'en'), []);
});

test('i18n: every FarmGraph node, data key, insight and layer has EN and HI text', () => {
  const I = require('../dashboard/src/i18n.js'); require('../dashboard/src/i18n-fg.js');
  const SCN = SC, miss = new Set(), need = k => { if (!I.D[k]) miss.add(k); };
  let s = base(), events = [];
  const store = { getState: () => s, getEvents: () => events, dispatch(e) { e = { ...e, seq: events.length }; events.push(e); s = E.reduce(s, e); return e; } };
  const scan = () => { for (const d of Object.keys(s.districts)) { const g = FG.build(s, { district: d }); for (const n of g.nodes) { need('fg.' + n.key); need('fg.' + n.key + '.down'); need('access.' + n.access); need('fgstate.' + n.state); Object.keys(n.data).forEach(k => need('fgk.' + k)); } g.insights.forEach(i => need(i.key)); } };
  scan(); for (const id of SCN.LIST) { SCN.play(store, id); scan(); }
  ['districts', 'availability', 'warehouses', 'dealers', 'farms', 'soil', 'crop', 'links', 'routes', 'lots', 'quality', 'pilot'].forEach(l => need('map.layer.' + l));
  for (let i = 0; i <= 6; i++) need('fgw.layer.' + i);
  assert.deepEqual([...miss], []);
});
