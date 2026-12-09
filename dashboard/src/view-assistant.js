/* RAJ-NUTRI assistant panel: available from every view. Typed or spoken question -> editable transcript -> grounded answer.
 * Voice path: consent -> microphone -> Oracle ASR (same-origin relay) -> transcript the user can edit -> Ask. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, A = URV.assistant, V = URV.voice, I = URV.i18n;
const st = { open: false, log: [], busy: false, rec: null, consent: false, vlang: 'hi', speak: false, vstatus: null, vtext: '', cap: null, capAsked: false, draft: '', voiceOpen: false };
let ctxRef = null, root = null;
const SUGG = ['as.s1', 'as.s2', 'as.s3', 'as.s4', 'as.s5', 'as.s6'];

function opts(ctx) { return { district: ctx.sel.district || null, caseId: ctx.sel.caseId || null, grade: ctx.filters.grade, uiLang: ctx.lang, role: ctx.role }; }
function addAnswer(ctx, q) {
  const state = ctx.state(), r = A.ask(state, q, opts(ctx)), lang = r.lang || ctx.lang, out = A.render(I, r, lang, (m, l) => U.fmtMin(m, l));
  st.log.push({ role: 'user', text: q }); st.log.push({ role: 'bot', r, out, lang, at: state.simMin });
  if (st.speak) { const spoken = [out.head, ...out.lines.slice(0, 3)].join('. '); V.speak(spoken, lang).then(res => { if (res !== 'spoken') { st.vstatus = { k: res === 'novoice' ? 'vo.speak.novoice' : 'vo.speak.na', p: { l: lang === 'hi' ? 'Hindi' : 'English' } }; paint(); } }); }
  paint();
}
function ask(ctx) {
  const input = root.querySelector('#as-input'), q = (input && input.value || '').trim(); if (!q) { st.log.push({ role: 'bot', r: { kind: 'EMPTY' }, out: { head: ctx.t('as.empty'), lines: [], notes: [] } }); paint(); return; }
  st.draft = ''; st.vtext = ''; addAnswer(ctx, q);
}
async function checkCap() {
  if (st.capAsked) return; st.capAsked = true;
  try { const r = await g.fetch('/api/voice/capabilities', { cache: 'no-store' }); st.cap = r.ok ? await r.json() : { available: false }; } catch (e) { st.cap = { available: false }; }
  paint();
}
async function startRec(ctx) {
  const t = ctx.t; if (!st.consent) { st.vstatus = { k: 'vo.err.consent' }; paint(); return; }
  try { st.rec = await V.record(left => { st.vstatus = { k: 'vo.recording', p: { s: left } }; paintStatus(); }); } catch (e) { st.vstatus = { k: e.message === 'NO_SUPPORT' ? 'vo.err.nosupport' : 'vo.err.mic' }; st.rec = null; paint(); return; }
  paint(); st.rec.done.then(async blob => {
    st.rec = null; st.vstatus = { k: 'vo.sending' }; st.busy = true; paint();
    const res = await V.transcribe(blob, st.vlang); st.busy = false;
    if (!res.ok) { const k = 'vo.err.' + res.error; st.vstatus = I.D[k] ? { k } : { k: 'vo.err.other', p: { e: res.error } }; }
    else if (!res.text.trim()) st.vstatus = { k: 'vo.nodetect' };
    else { st.vtext = res.text; st.draft = res.text; st.vstatus = { k: 'vo.review' }; }
    paint(); const inp = root.querySelector('#as-input'); if (inp) inp.focus();
  });
}
function stopRec() { if (st.rec) { st.vstatus = { k: 'vo.sending' }; st.rec.stop(); } }

function msg(ctx, m) {
  const t = ctx.t;
  if (m.role === 'user') return h('div', { class: 'as-msg user' }, h('small', {}, t('as.you')), h('p', {}, m.text));
  const o = m.out, r = m.r, basis = (r.refs || []).filter(Boolean);
  return h('div', { class: 'as-msg bot', 'data-intent': r.intent || r.kind }, h('small', {}, t('as.bot')), h('p', { class: 'as-head' }, o.head),
    o.lines.length ? h('ul', {}, o.lines.map(l => h('li', {}, l))) : null, o.notes.map(n => h('p', { class: 'hint' }, n)),
    r.kind === 'CLARIFY' && r.options ? h('div', { class: 'chips' }, r.options.map(id => { const d = ctx.state().districts[id]; return h('button', { class: 'chip-b', 'data-clarify': id, onclick: () => { const inp = root.querySelector('#as-input'); inp.value = r.text.replace(/\s+$/, '') + ' ' + (ctx.lang === 'hi' ? d.hi : d.name); ctx.selectMany({ district: id }); ask(ctx); } }, ctx.lang === 'hi' ? d.hi : d.name); })) : null,
    basis.length || r.district ? h('div', { class: 'chips' }, h('small', {}, t('as.basis') + ': '), r.district ? h('button', { class: 'chip-b', 'data-as-goto': r.district, onclick: () => { ctx.selectMany({ district: r.district, block: null, caseId: null, fgNode: basis[0] || 'demand' }); ctx.nav('graph'); } }, t('as.goto')) : null) : null);
}
function paintStatus() { const el = root && root.querySelector('#as-vstatus'); if (el && st.vstatus) el.textContent = ctxRef.t(st.vstatus.k, st.vstatus.p); }

function paint() {
  const ctx = ctxRef; if (!ctx || !root) return; const t = ctx.t, state = ctx.state(), val = st.draft, focus = document.activeElement && document.activeElement.id === 'as-input';
  const d = ctx.sel.district ? state.districts[ctx.sel.district] : null;
  const fab = h('button', { class: 'as-fab', id: 'as-fab', 'aria-expanded': String(st.open), 'aria-controls': 'as-panel', onclick: () => { st.open = !st.open; if (st.open) checkCap(); paint(); } }, t('as.open'));
  const input = h('input', { type: 'text', id: 'as-input', class: 'as-input', placeholder: t('as.input'), 'aria-label': t('as.input'), value: val || '', lang: ctx.lang === 'hi' ? 'hi' : 'en', oninput: e => { st.draft = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); ask(ctx); } } });
  const capTxt = st.cap ? t('vo.cap', { s: t(st.cap.available ? 'vo.cap.up' : 'vo.cap.down') }) : t('vo.cap', { s: t('vo.cap.unknown') });
  const panel = h('section', { class: 'as-panel', id: 'as-panel', role: 'dialog', 'aria-label': t('as.title'), hidden: !st.open || null },
    h('div', { class: 'as-hd' }, h('strong', {}, t('as.title')), h('button', { class: 'btn sec', id: 'as-close', onclick: () => { st.open = false; paint(); } }, t('as.close'))),
    h('p', { class: 'hint as-ctx', id: 'as-ctx' }, d ? t('as.ctx', { d: ctx.lang === 'hi' ? d.hi : d.name }) : t('as.ctx.none')), h('p', { class: 'hint' }, t('as.note')),
    h('div', { class: 'as-log', id: 'as-log', 'aria-live': 'polite' }, st.log.length ? st.log.map(m => msg(ctx, m)) : [h('p', { class: 'hint' }, t('as.suggest') + ':'), h('div', { class: 'chips' }, SUGG.map(k => h('button', { class: 'chip-b', 'data-sugg': k, onclick: () => { const inp = root.querySelector('#as-input'); inp.value = t(k); ask(ctx); } }, t(k))))]),
    h('div', { class: 'as-row' }, input, h('button', { class: 'btn', id: 'as-send', onclick: () => ask(ctx) }, t('as.send'))),
    h('details', { class: 'as-voice', open: st.vstatus || st.rec || st.consent || st.voiceOpen ? true : null }, h('summary', {}, t('vo.title')),
      h('p', { class: 'hint', id: 'as-cap' }, capTxt),
      h('label', { class: 'chk as-consent' }, h('input', { type: 'checkbox', id: 'as-consent', checked: st.consent, onchange: e => { st.consent = e.target.checked; paint(); } }), ' ' + t('vo.consent')),
      h('div', { class: 'as-row' }, h('label', { for: 'as-vlang', class: 'sr' }, t('vo.lang')), U.select('as-vlang', ['hi', 'en', 'auto'].map(l => [l, t('vo.lang.' + l)]), st.vlang, v => { st.vlang = v; }, t('vo.lang')),
        st.rec ? h('button', { class: 'btn danger', id: 'as-stop', onclick: stopRec }, t('vo.stop')) : h('button', { class: 'btn sec', id: 'as-rec', disabled: st.busy || null, onclick: () => startRec(ctx) }, t('vo.rec'))),
      h('p', { class: 'status ' + (st.vstatus && /err|nodetect/.test(st.vstatus.k) ? 'warn' : ''), id: 'as-vstatus', role: 'status' }, st.vstatus ? t(st.vstatus.k, st.vstatus.p) : ''),
      st.vtext ? h('p', { class: 'hint' }, t('vo.unverified')) : null, h('p', { class: 'hint' }, t('vo.dialect')),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', id: 'as-speak', checked: st.speak, onchange: e => { st.speak = e.target.checked; } }), ' ' + t('vo.speak')), h('p', { class: 'hint' }, t('vo.speak.note'))));
  root.replaceChildren(fab, panel);
  document.body.classList.toggle('as-open', !!st.open);   // lets other floating controls step aside while the assistant is open
  const log = root.querySelector('#as-log'); if (log) log.scrollTop = log.scrollHeight;
  if (focus) { const i = root.querySelector('#as-input'); if (i) { i.focus(); try { i.setSelectionRange(i.value.length, i.value.length); } catch (e) { /* ignore */ } } }
}
function mount(ctx) {
  ctxRef = ctx; if (!root) { root = h('div', { id: 'as-root', class: 'as-root' }); document.body.appendChild(root); }
  if (st.rec || st.busy) { const c = root.querySelector('#as-ctx'); if (c) { const d = ctx.sel.district ? ctx.state().districts[ctx.sel.district] : null; c.textContent = d ? ctx.t('as.ctx', { d: ctx.lang === 'hi' ? d.hi : d.name }) : ctx.t('as.ctx.none'); } return; }
  paint();
}
URV.assistantUI = { mount, open: (ctx, o) => { ctxRef = ctx; st.open = true; st.voiceOpen = !!(o && o.voice); checkCap(); paint(); const f = root && root.querySelector(st.voiceOpen ? '#as-consent' : '#as-input'); if (f) f.focus(); }, ask: (ctx, q) => { ctxRef = ctx; st.open = true; paint(); const i = root.querySelector('#as-input'); i.value = q; ask(ctx); }, state: st };
})(typeof globalThis !== 'undefined' ? globalThis : this);
