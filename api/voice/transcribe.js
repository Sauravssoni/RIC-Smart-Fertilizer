/* Constrained same-origin relay to the existing Syntheon Oracle ASR (POST /api/v1/voice/transcribe).
 * Why it exists: the Oracle's CORS allowlist is an environment setting that does not include this site, so a browser
 * cannot call it directly. This relay is NOT a general proxy:
 *   - one fixed upstream URL, one fixed method, query values rebuilt from a whitelist (never copied from the client);
 *   - same-origin only (Origin host must equal Host); explicit consent required (query and header);
 *   - audio content types only, hard 2.5 MB cap (the Oracle's own cap), ~18 s clips are the Oracle's cap too;
 *   - browsers must declare Sec-Fetch-Site: same-origin when they send it (cross-site and same-site callers are refused);
 *   - best-effort per-IP and global rate limits, per minute and per hour, plus one in-flight request per function instance;
 *   - response reduced to a fixed set of fields; audio is never written to disk or logged here.
 * Limits are in memory per instance (honest limitation); the Oracle enforces its own queue and 8/min limit as well.
 * No credentials are used or stored. */
'use strict';

const UPSTREAM = process.env.URVARA_ORACLE_ASR_URL || 'https://seva.syntheontech.com/api/v1/voice/transcribe';
const MAX_BYTES = 2500000, LANGS = new Set(['hi', 'en', 'auto']), TIMEOUT_MS = 40000;
const PER_IP = 6, GLOBAL = 24, WINDOW_MS = 60000;
const PER_IP_HOUR = 30, GLOBAL_HOUR = 240, HOUR_MS = 3600000;   // bounds the load this site can put on the shared Oracle in any hour
const hits = new Map(); let globalHits = [], inflight = 0;

const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'video/webm': 'webm', 'video/mp4': 'mp4' };
const send = (res, code, body, extra) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); if (extra) Object.entries(extra).forEach(([k, v]) => res.setHeader(k, v)); res.end(JSON.stringify(body)); };
const ipOf = req => String((req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || 'unknown').trim();

function limited(ip, now) {
  globalHits = globalHits.filter(t => t > now - HOUR_MS);
  const mineHour = (hits.get(ip) || []).filter(t => t > now - HOUR_MS), mineMin = mineHour.filter(t => t > now - WINDOW_MS), gMin = globalHits.filter(t => t > now - WINDOW_MS);
  if (globalHits.length >= GLOBAL_HOUR || mineHour.length >= PER_IP_HOUR || gMin.length >= GLOBAL || mineMin.length >= PER_IP) { hits.set(ip, mineHour); return true; }
  mineHour.push(now); globalHits.push(now); hits.set(ip, mineHour);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.some(t => t > now - HOUR_MS)) hits.delete(k);
  return false;
}
function sameOrigin(req) {
  const o = req.headers.origin; if (!o) return false;
  try { return new URL(o).host === String(req.headers.host || ''); } catch (e) { return false; }
}
async function readBody(req) {
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > MAX_BYTES) { const e = new Error('TOO_LARGE'); e.code = 'TOO_LARGE'; throw e; } chunks.push(c); }
  return Buffer.concat(chunks, n);
}

async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'METHOD_NOT_ALLOWED' }, { Allow: 'POST' });
  if (!sameOrigin(req)) return send(res, 403, { error: 'SAME_ORIGIN_ONLY' });
  const fetchSite = req.headers['sec-fetch-site']; if (fetchSite && fetchSite !== 'same-origin') return send(res, 403, { error: 'SAME_ORIGIN_ONLY' });
  const url = new URL(req.url, 'http://x'), lang = url.searchParams.get('lang') || 'auto';
  if (url.searchParams.get('consent') !== 'true' || req.headers['x-urvara-consent'] !== 'true') return send(res, 422, { error: 'CONSENT_REQUIRED' });
  if (!LANGS.has(lang)) return send(res, 422, { error: 'LANGUAGE_NOT_SUPPORTED' });
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!EXT[type]) return send(res, 415, { error: 'AUDIO_TYPE_NOT_SUPPORTED' });
  const cl = Number(req.headers['content-length']); if (Number.isFinite(cl) && cl > MAX_BYTES) return send(res, 413, { error: 'AUDIO_TOO_LARGE' });
  if (limited(ipOf(req), Date.now())) return send(res, 429, { error: 'RATE_LIMITED' }, { 'Retry-After': '30' });
  if (inflight >= 1) return send(res, 503, { error: 'BUSY' }, { 'Retry-After': '10' });
  inflight++;
  try {
    let blob; try { blob = await readBody(req); } catch (e) { return send(res, e.code === 'TOO_LARGE' ? 413 : 400, { error: e.code === 'TOO_LARGE' ? 'AUDIO_TOO_LARGE' : 'BAD_BODY' }); }
    if (blob.length < 201) return send(res, 422, { error: 'AUDIO_TOO_SHORT' });
    const form = new FormData(); form.append('file', new Blob([blob], { type: type }), 'clip.' + EXT[type]);
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let up; try { up = await fetch(UPSTREAM + '?consent=true&lang=' + encodeURIComponent(lang), { method: 'POST', body: form, signal: ctl.signal }); }
    catch (e) { return send(res, 504, { error: e && e.name === 'AbortError' ? 'ASR_TIMEOUT' : 'ASR_UNREACHABLE' }); }
    finally { clearTimeout(tm); }
    let j = null; try { j = await up.json(); } catch (e) { /* non-JSON upstream */ }
    if (!up.ok || !j) return send(res, up.status === 429 ? 429 : up.status === 422 ? 422 : 502, { error: up.status === 429 ? 'ASR_RATE_LIMITED' : up.status === 422 ? 'ASR_REJECTED_AUDIO' : 'ASR_UNAVAILABLE', upstreamStatus: up.status });
    return send(res, 200, { status: j.status, text: String(j.text || '').slice(0, 300), language_requested: j.language_requested, engine: j.engine, saved_audio: false, notice: j.notice });
  } finally { inflight--; }
}
module.exports = handler;
module.exports._state = { hits, limited, reset() { hits.clear(); globalHits = []; inflight = 0; } };
