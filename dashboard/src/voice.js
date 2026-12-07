/* Browser side of the voice flow: consent-gated microphone capture (MP4/AAC for Safari, WebM/Opus elsewhere),
 * upload to the same-origin relay (which forwards to the Syntheon Oracle ASR), and optional browser speech output.
 * Nothing is recorded until the user ticks consent and presses Record. No keys or secrets live here. */
(function (g) {
'use strict';
const MAX_S = 18, RELAY = '/api/voice/transcribe', TIMEOUT_MS = 45000;
const TYPES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
const supported = () => !!(g.navigator && g.navigator.mediaDevices && g.navigator.mediaDevices.getUserMedia && g.MediaRecorder);
const pickType = () => TYPES.find(t => { try { return g.MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
const baseType = t => String(t || '').split(';')[0] || 'audio/webm';

/** Start recording. Resolves to a controller { stop(): Promise<Blob>, cancel() }. Rejects with Error('MIC_DENIED') etc. */
async function record(onTick) {
  if (!supported()) throw new Error('NO_SUPPORT');
  let stream; try { stream = await g.navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }); } catch (e) { throw new Error('MIC_DENIED'); }
  const mime = pickType(), rec = mime ? new g.MediaRecorder(stream, { mimeType: mime }) : new g.MediaRecorder(stream), chunks = [];
  let left = MAX_S, done = null, tick = null;
  const release = () => { clearInterval(tick); stream.getTracks().forEach(t => t.stop()); };
  const finished = new Promise(res => { done = res; });
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => { release(); done(new Blob(chunks, { type: baseType(rec.mimeType || mime) })); };
  rec.start(); if (onTick) onTick(left);
  tick = setInterval(() => { left--; if (onTick) onTick(left); if (left <= 0) { try { rec.stop(); } catch (e) { /* already stopped */ } } }, 1000);
  return { done: finished, stop() { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { /* ignore */ } return finished; }, cancel() { chunks.length = 0; try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { release(); } } };
}

/** Upload one clip to the relay. Returns { ok, text, status } or { ok:false, error }. */
async function transcribe(blob, lang) {
  if (!blob || blob.size < 201) return { ok: false, error: 'ASR_REJECTED_AUDIO' };
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await g.fetch(RELAY + '?lang=' + encodeURIComponent(lang) + '&consent=true', { method: 'POST', body: blob, headers: { 'Content-Type': baseType(blob.type), 'X-Urvara-Consent': 'true' }, signal: ctl.signal, credentials: 'omit', cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (e) { /* not json */ }
    if (!r.ok || !j) return { ok: false, error: (j && j.error) || (r.status === 404 ? 'ASR_UNAVAILABLE' : 'HTTP_' + r.status) };
    return { ok: true, text: String(j.text || ''), status: j.status, engine: j.engine };
  } catch (e) { return { ok: false, error: e && e.name === 'AbortError' ? 'ASR_TIMEOUT' : 'ASR_UNREACHABLE' }; }
  finally { clearTimeout(tm); }
}
/** Browser speech output with an honest result: 'spoken' | 'na' | 'novoice'. */
function speak(text, lang) {
  return new Promise(res => {
    const ss = g.speechSynthesis; if (!ss || typeof g.SpeechSynthesisUtterance === 'undefined') return res('na');
    const want = lang === 'hi' ? 'hi' : 'en', voices = ss.getVoices ? ss.getVoices() : [], v = voices.find(x => (x.lang || '').toLowerCase().startsWith(want));
    if (!v && lang === 'hi') return res('novoice');
    const u = new g.SpeechSynthesisUtterance(text); if (v) u.voice = v; u.lang = v ? v.lang : (lang === 'hi' ? 'hi-IN' : 'en-IN'); u.onstart = () => res('spoken'); u.onerror = () => res('na'); ss.cancel(); ss.speak(u); setTimeout(() => res('spoken'), 1500);
  });
}
g.URV = g.URV || {}; g.URV.voice = { supported, record, transcribe, speak, MAX_S, pickType };
})(typeof globalThis !== 'undefined' ? globalThis : this);
