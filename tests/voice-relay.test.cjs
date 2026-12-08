'use strict';
/* Tests the constrained Oracle relay against a local FAKE upstream (no shared infrastructure is touched). */
const test = require('node:test'), assert = require('node:assert/strict'), http = require('http');
let up, upUrl, upCalls = [], upDelay = 0, upReply = { code: 200, body: { status: 'TRANSCRIBED_UNVERIFIED', text: 'sikar dap stock', language_requested: 'hi', engine: 'ORACLE_LOCAL_WHISPER', secret: 'MUST_NOT_LEAK', notice: 'n' } };
let relay, base, handler;
test.before(async () => {
  up = http.createServer((q, r) => { const ch = []; q.on('data', c => ch.push(c)); q.on('end', () => { upCalls.push({ url: q.url, method: q.method, ct: q.headers['content-type'], len: Buffer.concat(ch).length }); setTimeout(() => { r.statusCode = upReply.code; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(upReply.body)); }, upDelay); }); });
  await new Promise(r => up.listen(0, r)); upUrl = 'http://127.0.0.1:' + up.address().port + '/api/v1/voice/transcribe';
  process.env.URVARA_ORACLE_ASR_URL = upUrl; delete require.cache[require.resolve('../api/voice/transcribe.js')]; handler = require('../api/voice/transcribe.js');
  relay = http.createServer(handler); await new Promise(r => relay.listen(0, r)); base = relay.address().port;
});
test.after(() => { relay.close(); up.close(); });
test.beforeEach(() => { upCalls = []; upDelay = 0; handler._state.reset(); });
const call = (o = {}) => new Promise(res => { const body = o.body === undefined ? Buffer.alloc(5000, 7) : o.body; const hd = Object.assign({ Host: 'urvara.test', 'Content-Type': 'audio/mp4', 'Content-Length': body.length, Origin: 'http://urvara.test', 'X-Urvara-Consent': 'true', 'X-Forwarded-For': o.ip || '1.1.1.1' }, o.headers || {}); if (o.noOrigin) delete hd.Origin; const r = http.request({ port: base, path: o.path || '/api/voice/transcribe?lang=hi&consent=true', method: o.method || 'POST', headers: hd }, rs => { let d = ''; rs.on('data', c => d += c); rs.on('end', () => res({ code: rs.statusCode, json: (() => { try { return JSON.parse(d); } catch (e) { return null; } })() })); }); r.end(body); });

test('happy path forwards audio once to the fixed upstream with a rebuilt query and returns only whitelisted fields', async () => {
  const r = await call({ path: '/api/voice/transcribe?lang=hi&consent=true&evil=1&url=http://x' }); assert.equal(r.code, 200); assert.equal(r.json.text, 'sikar dap stock'); assert.equal(r.json.saved_audio, false); assert.equal(r.json.secret, undefined);
  assert.equal(upCalls.length, 1); assert.equal(upCalls[0].url, '/api/v1/voice/transcribe?consent=true&lang=hi'); assert.match(upCalls[0].ct, /^multipart\/form-data/); assert.ok(upCalls[0].len >= 5000);
});
test('rejects missing/foreign origin, missing consent (query or header), bad language, non-audio, wrong method, empty and oversize; upstream untouched', async () => {
  const bad = [[{ headers: { Origin: 'https://evil.example' } }, 403], [{ noOrigin: true }, 403], [{ path: '/api/voice/transcribe?lang=hi' }, 422], [{ headers: { 'X-Urvara-Consent': 'no' } }, 422], [{ path: '/api/voice/transcribe?lang=raj-marwari&consent=true' }, 422],
    [{ headers: { 'Content-Type': 'text/html' } }, 415], [{ method: 'GET' }, 405], [{ body: Buffer.alloc(0) }, 422], [{ body: Buffer.alloc(2600000, 1) }, 413]];
  for (const [o, code] of bad) { const r = await call(o); assert.equal(r.code, code, JSON.stringify(Object.keys(o))); }
  assert.equal(upCalls.length, 0);
});
test('per-IP rate limit returns 429 after 6 calls in a window; another IP is still served', async () => {
  for (let i = 0; i < 6; i++) assert.equal((await call({ ip: '9.9.9.9' })).code, 200); assert.equal((await call({ ip: '9.9.9.9' })).code, 429); assert.equal((await call({ ip: '8.8.8.8' })).code, 200);
});
test('browsers that declare Sec-Fetch-Site must be same-origin; cross-site, same-site and none are refused before the upstream', async () => {
  for (const v of ['cross-site', 'same-site', 'none']) assert.equal((await call({ headers: { 'Sec-Fetch-Site': v } })).code, 403, v);
  assert.equal(upCalls.length, 0); assert.equal((await call({ headers: { 'Sec-Fetch-Site': 'same-origin' } })).code, 200);
});
test('hourly caps bound the load on the shared Oracle: 30 per IP and 240 in total per hour, spread across minutes', () => {
  const { limited, reset } = handler._state; reset(); const t0 = 1e9;
  let n = 0; for (let i = 0; i < 40; i++) { if (!limited('7.7.7.7', t0 + i * 61000)) n++; } assert.equal(n, 30, 'one IP is held to 30 calls inside an hour even at one call a minute');
  assert.equal(limited('7.7.7.7', t0 + 3700000 + 40 * 61000), false, 'the window slides: later calls are served again');
  reset(); let served = 0; for (let i = 0; i < 300; i++) { if (!limited('10.0.' + Math.floor(i / 20) + '.' + (i % 20), t0 + i * 10000)) served++; } assert.equal(served, 240, 'the whole site is held to 240 calls inside an hour'); reset();
});
test('only one request is in flight per instance; the second gets 503 BUSY and does not reach upstream', async () => {
  upDelay = 300; const a = call({ ip: '2.2.2.2' }); await new Promise(r => setTimeout(r, 60)); const b = await call({ ip: '3.3.3.3' }); assert.equal(b.code, 503); assert.equal(b.json.error, 'BUSY'); assert.equal((await a).code, 200); assert.equal(upCalls.length, 1);
});
test('upstream errors map to safe codes without leaking upstream bodies', async () => {
  upReply = { code: 429, body: { detail: 'internal detail' } }; let r = await call(); assert.equal(r.code, 429); assert.equal(r.json.detail, undefined);
  upReply = { code: 500, body: { trace: 'stack' } }; r = await call({ ip: '4.4.4.4' }); assert.equal(r.code, 502); assert.equal(r.json.trace, undefined);
});
