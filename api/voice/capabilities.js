/* Read-only relay of the Oracle ASR capability report (GET). Fixed upstream, whitelisted fields, 60 s cache, same-origin only. */
'use strict';
const UPSTREAM = process.env.URVARA_ORACLE_CAPS_URL || 'https://seva.syntheontech.com/api/v1/voice/capabilities';
let cache = null, at = 0;
module.exports = async (req, res) => {
  const send = (c, b) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.end(JSON.stringify(b)); };
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(405, { error: 'METHOD_NOT_ALLOWED' }); }
  const o = req.headers.origin, sec = req.headers['sec-fetch-site'];
  if (o) { try { if (new URL(o).host !== req.headers.host) return send(403, { error: 'SAME_ORIGIN_ONLY' }); } catch (e) { return send(403, { error: 'SAME_ORIGIN_ONLY' }); } } else if (sec && sec !== 'same-origin') return send(403, { error: 'SAME_ORIGIN_ONLY' });
  if (cache && Date.now() - at < 60000) return send(200, cache);
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
  try { const r = await fetch(UPSTREAM, { signal: ctl.signal }); const j = await r.json(); cache = { available: !!j.available, mode: String(j.mode || ''), recording_limit_seconds: Number(j.recording_limit_seconds) || 18, max_upload_bytes: Number(j.max_upload_bytes) || 2500000, languages: Array.isArray(j.languages) ? j.languages.slice(0, 12).map(String) : [], audio_retention: String(j.audio_retention || ''), saves_recordings: !!j.saves_recordings, government_integration: !!j.government_integration }; at = Date.now(); return send(200, cache); }
  catch (e) { return send(200, { available: false, mode: 'UNREACHABLE' }); } finally { clearTimeout(tm); }
};
