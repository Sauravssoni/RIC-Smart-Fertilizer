#!/usr/bin/env node
/* Runs every suite and writes evidence/test-report.json (machine-readable, exact commit).
 * Scopes are never merged: source-harness (this script) vs live-deployment (tests/live-check.cjs) vs physical devices (not run). */
'use strict';
const cp = require('child_process'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), ev = path.join(root, 'evidence'); fs.mkdirSync(ev, { recursive: true });
const sh = (cmd, args, opt = {}) => cp.spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const git = a => (sh('git', a).stdout || '').trim();
const commit = git(['rev-parse', 'HEAD']), dirty = git(['status', '--porcelain', '--', '.', ':!evidence']).split('\n').filter(Boolean);
const suites = [];
function nodeSuite(name, file) {
  const r = sh('node', ['--test', '--test-reporter=tap', file]), out = r.stdout || '', top = out.split('\n').filter(l => /^(not ok|ok) /.test(l));
  const passed = top.filter(l => l.startsWith('ok ')).length, failed = top.filter(l => l.startsWith('not ok')).length;
  suites.push({ name, scope: 'source-harness', runner: 'node:test', file, total: passed + failed, passed, failed, failures: top.filter(l => l.startsWith('not ok')).map(l => l.slice(0, 160)) }); return r.status === 0;
}
let ok = true;
ok = nodeSuite('Preserved legacy logic (18 checks, benchmark, verbatim copy)', 'tests/legacy-checks.test.cjs') && ok;
ok = nodeSuite('Engine, adapters, i18n, NLU, audit and witness', 'tests/engine.test.cjs') && ok;
ok = nodeSuite('Conflict-aware allocation and scenarios', 'tests/allocation.test.cjs') && ok;
ok = nodeSuite('FarmGraph model, search and insights', 'tests/farmgraph.test.cjs') && ok;
ok = nodeSuite('RAJ-NUTRI assistant grounding (Hindi, English, Hinglish, ASR drift)', 'tests/assistant.test.cjs') && ok;
ok = nodeSuite('Voice relay constraints (mocked upstream)', 'tests/voice-relay.test.cjs') && ok;
ok = nodeSuite('Last-mile distribution chain (conservation, holds, partial fulfilment)', 'tests/lastmile.test.cjs') && ok;
ok = nodeSuite('Live operational replay script', 'tests/live.test.cjs') && ok;
ok = nodeSuite('Application shell data layer (notifications, inbox, search, preferences)', 'tests/shell.test.cjs') && ok;
ok = nodeSuite('RajSSO sandbox data layer (personas, session, honesty)', 'tests/sso.test.cjs') && ok;
ok = nodeSuite('Officer seats: jurisdiction audit of every action, task scope, briefings, honesty', 'tests/officers.test.cjs') && ok;
ok = nodeSuite('Dealer-shelf quality-hold propagation, rule stamp and history replay, network cover', 'tests/shelf-hold.test.cjs') && ok;
/* Completeness guard: a Node test file that is not registered above would silently drop out of the acceptance evidence, so an unregistered file fails the run. */
{ const reg = new Set(suites.map(s => s.file)), missing = fs.readdirSync(path.join(root, 'tests')).filter(f => /\.test\.cjs$/.test(f)).map(f => 'tests/' + f).filter(f => !reg.has(f));
  suites.push({ name: 'Every tests/*.test.cjs file is registered in this run', scope: 'source-harness', runner: 'run-all', file: 'tests/run-all.cjs', total: 1, passed: missing.length ? 0 : 1, failed: missing.length ? 1 : 0, failures: missing.map(f => 'unregistered: ' + f) }); if (missing.length) { ok = false; console.log('FAIL unregistered test files: ' + missing.join(', ')); } }
const py = sh('python3', ['-m', 'pytest', 'tests/test_release_gates.py', '-q', '-p', 'no:cacheprovider']), m = /(\d+) passed/.exec(py.stdout || ''), f = /(\d+) failed/.exec(py.stdout || '');
suites.push({ name: 'Existing release gates (Python)', scope: 'source-harness', runner: 'pytest', file: 'tests/test_release_gates.py', total: (m ? +m[1] : 0) + (f ? +f[1] : 0), passed: m ? +m[1] : 0, failed: f ? +f[1] : 0 }); ok = py.status === 0 && ok;
const stamp = sh('node', ['scripts/stamp-build.cjs']); if (stamp.status !== 0) ok = false;
const br = sh('node', ['browser.cjs'], { cwd: path.join(root, 'tests'), stdio: ['ignore', 'pipe', 'pipe'] }); process.stdout.write((br.stdout || '').split('\n').filter(l => /^(FAIL|\d+\/)/.test(l)).join('\n') + '\n'); ok = br.status === 0 && ok;
let browser = null; try { browser = JSON.parse(fs.readFileSync(path.join(ev, 'browser-results-source-harness.json'), 'utf8')); } catch (e) { ok = false; }
if (browser) for (const eng of browser.engines) { const rs = browser.results.filter(r => r.engine === eng); suites.push({ name: `Browser flows, ${eng}`, scope: 'source-harness', runner: 'playwright', file: 'tests/browser.cjs', viewports: [...new Set(rs.map(r => r.viewport))], total: rs.length, passed: rs.filter(r => r.ok).length, failed: rs.filter(r => !r.ok).length, failures: rs.filter(r => !r.ok).map(r => r.name + ': ' + r.error) }); }
const report = {
  schema: 1, commit, branch: git(['rev-parse', '--abbrev-ref', 'HEAD']), dirtyFilesOutsideEvidence: dirty, generatedAt: new Date().toISOString(), node: process.version, playwright: browser ? require('./node_modules/playwright/package.json').version : null,
  suites, totals: { total: suites.reduce((a, s) => a + s.total, 0), passed: suites.reduce((a, s) => a + s.passed, 0), failed: suites.reduce((a, s) => a + s.failed, 0) },
  scopeNote: 'All suites above are SOURCE-HARNESS tests against a local static server. Live-deployment checks are in evidence/live-check-*.json. Physical-device checks were not run.',
  notVerified: ['Physical Safari on iPad/iPhone (WebKit engine under Playwright is not Safari on a device)', 'Physical microphone / speech recognition', 'BHASHINI or approved Oracle voice endpoint (not configured)', 'Any real government endpoint (none connected)', 'Security certification / penetration test (none performed)', 'Forecast accuracy on real Rajasthan data (none used)'],
};
fs.writeFileSync(path.join(ev, 'test-report.json'), JSON.stringify(report, null, 1) + '\n'); console.log(`\nreport: ${report.totals.passed}/${report.totals.total} passed @ ${commit.slice(0, 12)}${dirty.length ? ' (DIRTY tree)' : ''}`); process.exit(ok && !dirty.length ? 0 : 1);
