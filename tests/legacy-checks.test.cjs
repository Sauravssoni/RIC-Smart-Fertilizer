/* Preserved logic: the 18 original checks, the synthetic benchmark figures, and verbatim-copy proof.
 * Scope: SOURCE HARNESS (Node). Not a live-deployment or device test. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.resolve(__dirname, '..'), L = require('../dashboard/src/legacy-core.js');

test('all 18 preserved logic checks pass', () => {
  const r = L.selfTest();
  assert.equal(r.total, 18);
  assert.deepEqual(r.cases.filter(c => !c[1]).map(c => c[0]), []);
  assert.equal(r.passed, 18);
  assert.equal(r.scope, 'SYNTHETIC_LOGIC_ONLY');
});
test('synthetic benchmark split and WAPE figures are unchanged (94/26/26, 10 censored; 3.50% vs 18.85%)', () => {
  const b = L.benchmark();
  assert.equal(b.train, 94); assert.equal(b.cal, 26); assert.equal(b.test, 26); assert.equal(b.excluded, 10);
  assert.equal(b.modelWape.toFixed(2), '3.50'); assert.equal(b.baselineWape.toFixed(2), '18.85');
});
test('legacy-core.js is regenerated verbatim from the preserved legacy page (extractor --check)', () => {
  const out = cp.execFileSync('node', ['scripts/extract-legacy-core.cjs', '--check'], { cwd: root }).toString();
  assert.match(out, /up to date/);
});
test('rollback copy of the previous app exists and still contains the original functions', () => {
  const src = fs.readFileSync(path.join(root, 'dashboard/legacy/index.html'), 'utf8');
  for (const f of ['function selfTest', 'function plan(', 'function canDispatch', 'function solveOLS', 'function benchmark']) assert.ok(src.includes(f), f);
});
test('legacy plan keeps donor reserve and mass balance', () => {
  const base = L.init(), p = L.plan(base.stocks, 0, 100, 0);
  assert.ok(p.legs.every(l => l.after >= 7)); assert.equal(p.qty + p.unserved, p.need);
});
