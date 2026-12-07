#!/usr/bin/env node
/* LIVE-DEPLOYMENT checks over HTTP (not browser flows, not physical devices).
 * Usage: node tests/live-check.cjs <deployment-url> <scope> <expected-build-commit> <expected-code-commit>
 * Auth: `vercel curl` (the CLI's own login mints a short-lived bypass per call). No bypass secret is created or stored.
 * Protection is never disabled. The unauthenticated request is recorded to prove protection is still on. */
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const [url, scope, buildCommit, codeCommit] = process.argv.slice(2), root = path.resolve(__dirname, '..');
if (!url || !scope) { console.error('usage: live-check.cjs <url> <scope> <buildCommit> <codeCommit>'); process.exit(2); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'urv-live-')), results = [];
const rec = (name, ok, detail) => { results.push({ name, ok, detail }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); };
function get(p) {
  const body = path.join(tmp, crypto.randomBytes(6).toString('hex')), hdr = body + '.h';
  const r = cp.spawnSync('vercel', ['curl', p, '--deployment', url, '--scope', scope, '--', '-sL', '-o', body, '-D', hdr, '-w', '%{http_code}'], { encoding: 'utf8' });
  const code = +((r.stdout || '').trim().slice(-3)) || 0; return { code, body: fs.existsSync(body) ? fs.readFileSync(body) : Buffer.alloc(0), headers: fs.existsSync(hdr) ? fs.readFileSync(hdr, 'utf8').toLowerCase() : '' };
}
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const un = p => cp.spawnSync('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', url + p], { encoding: 'utf8' }).stdout.trim();
// 1. protection still on
const u1 = un('/'), u2 = un('/dashboard/'); rec('protection still on: unauthenticated / and /dashboard/ are not served (302/401/403)', ['302', '401', '403'].includes(u1) && ['302', '401', '403'].includes(u2), u1 + ' ' + u2);
// 2. authenticated paths
let r = get('/'); rec('GET / (authenticated) 200', r.code === 200, r.code); r = get('/dashboard/'); const html = r.body.toString('utf8');
rec('GET /dashboard/ 200 and is the new app shell', r.code === 200 && /RAJ-URVARA AI/.test(html) && /src\/app\.js/.test(html) && /id="app"/.test(html), r.code);
rec('security headers on /dashboard/ (nosniff, referrer-policy)', /x-content-type-options: nosniff/.test(r.headers) && /referrer-policy: strict-origin-when-cross-origin/.test(r.headers), r.headers.slice(0, 200));
r = get('/dashboard/legacy/'); rec('rollback copy /dashboard/legacy/ 200', r.code === 200 && /RAJ-URVARA/.test(r.body.toString()), r.code);
for (const pth of ['/dashboard/jury', '/dashboard/slic', '/dashboard/pilot-research']) { r = get(pth); rec('older page ' + pth + ' still served', r.code === 200, r.code); }
r = get('/dashboard/does-not-exist-xyz'); rec('unknown path is 404', r.code === 404, r.code);
// 3. byte-for-byte: every tracked dashboard file as deployed equals the repository file
const tracked = cp.execFileSync('git', ['ls-files', 'dashboard'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean).filter(f => !/\.(html)$/.test(f) || f === 'dashboard/index.html');
let same = 0; const diff = [];
for (const f of tracked) { const rr = get('/' + f.replace(/(^dashboard\/)index\.html$/, '$1')); const local = fs.readFileSync(path.join(root, f)); if (rr.code === 200 && sha(rr.body) === sha(local)) same++; else diff.push(f + ' (' + rr.code + ')'); }
rec(`deployed files are byte-identical to the repository (${same}/${tracked.length})`, diff.length === 0, diff.slice(0, 6).join(', '));
// 4. build stamp + evidence
r = get('/dashboard/build.json'); let b = {}; try { b = JSON.parse(r.body.toString()); } catch (e) { /* ignore */ }
rec('build.json stamps the deployed commit', r.code === 200 && b.commit === buildCommit, JSON.stringify(b)); rec('build.json says this is a preview, not production', b.env === 'preview', b.env);
r = get('/dashboard/test-report.json'); let tr = {}; try { tr = JSON.parse(r.body.toString()); } catch (e) { /* ignore */ }
rec('deployed test-report.json is for the code commit and has no failures', r.code === 200 && tr.commit === codeCommit && tr.totals && tr.totals.failed === 0, JSON.stringify({ c: tr.commit, t: tr.totals }));
const out = { scope: 'live-deployment (HTTP only, authenticated via vercel curl)', url, expectedBuildCommit: buildCommit, codeCommit, generatedAt: new Date().toISOString(), total: results.length, passed: results.filter(x => x.ok).length, failed: results.filter(x => !x.ok).length, results,
  notRun: ['Browser flows against the protected preview (would need a protection-bypass secret; none was created)', 'Physical Safari / microphone'] };
fs.writeFileSync(path.join(root, 'evidence', 'live-check-preview.json'), JSON.stringify(out, null, 1) + '\n'); console.log(`\n${out.passed}/${out.total} live checks passed`); process.exit(out.failed ? 1 : 0);
