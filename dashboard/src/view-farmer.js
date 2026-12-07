/* Farmer service preview (Hindi-first, mobile). Answers come ONLY from simulated shared state. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, E = g.URV.engine, N = g.URV.nlu, P = g.URV.parts;
const { h, nf, nf0, badge, panel, fmtMin } = U;
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const local = { analysis: null, answer: null, consent: false, mic: 'idle', transcriptSrc: 'typed' };

function understood(ctx, a) {
  const t = ctx.t, parts = [t('fa.intent.' + a.intent)]; if (a.grade) parts.push(a.grade); if (a.quantity) parts.push(t('fa.qty', { v: nf(a.quantity.value, 2).replace(/\.?0+$/, ''), u: t('unit.' + a.quantity.unit), kg: nf0(a.quantity.kg) }));
  return parts.join(' · ');
}
V.farmer = function (ctx) {
  const t = ctx.t, st = ctx.state(), lang = ctx.lang, cases = Object.values(st.cases), caseId = st.cases[ctx.sel.caseId] ? ctx.sel.caseId : cases.find(c => c.districtId === 'SIK').id, c = st.cases[caseId], d = c.districtId;
  const tasks = [];
  const ss = E.soilStatus(st, c); if (ss !== 'FRESH') tasks.push(['soil', t('ftask.soil.' + ss)]);
  const trs = st.transit.filter(x => x.to === 'WH-' + d && x.grade === 'DAP');
  trs.filter(x => x.state === 'IN_TRANSIT').forEach(x => tasks.push(['transit', t('ftask.transit', { eta: fmtMin(x.etaMin, lang), q: nf0(x.qty) }), x]));
  trs.filter(x => x.state === 'RECEIVED').forEach(x => tasks.push(['received', t('ftask.received', { q: nf0(x.qty), at: fmtMin(x.receivedMin, lang) }), x]));
  const input = h('input', { id: 'fa-input', type: 'text', lang: 'hi', inputmode: 'text', autocomplete: 'off', maxlength: 200, placeholder: t('fa.placeholder'), 'aria-label': t('fa.ask') });
  const submit = () => { const a = N.analyze(input.value); local.analysis = a; local.answer = a.abstain ? N.answer(E, st, a, caseId) : null; ctx.render(); };
  const examples = ['डी ए पी कहाँ मिलेगा', 'मुझे 2 बोरी यूरिया चाहिए', 'मेरी मिट्टी की रिपोर्ट', 'रसीद कब आएगी', 'कितना डालूँ'];
  const card = [];
  if (local.analysis) {
    const a = local.analysis;
    if (!local.answer) card.push(h('div', { class: 'confirm', id: 'fa-confirm', role: 'group', 'aria-label': t('fa.confirm.title') }, h('h3', {}, t('fa.confirm.title')), h('p', { class: 'said' }, '“' + a.input + '”'), h('p', {}, t('fa.understood', { u: understood(ctx, a) })),
      a.flags.length ? h('ul', { class: 'flags' }, a.flags.map(f => h('li', { class: 'status warn' }, t('fa.flag.' + f)))) : null, h('div', { class: 'row' }, h('button', { class: 'btn', id: 'fa-yes', onclick: () => { local.answer = N.answer(E, ctx.state(), a, caseId); ctx.render(); } }, t('fa.yes')), h('button', { class: 'btn sec', id: 'fa-no', onclick: () => { local.analysis = null; local.answer = null; ctx.render(); setTimeout(() => document.getElementById('fa-input').focus(), 0); } }, t('fa.no')))));
    else { const r = local.answer, p = Object.assign({}, r.params, { cover: r.params.cover, w: fmtMin(r.params.etaMin, lang), at: r.params.atMin == null ? '' : fmtMin(r.params.atMin, lang), d: ctx.state().districts[d] ? (lang === 'hi' ? ctx.state().districts[d].hi : ctx.state().districts[d].name) : d });
      card.push(h('div', { class: 'answer ' + (r.kind === 'ABSTAIN' ? 'abstain' : ''), id: 'fa-answer', 'data-kind': r.kind, role: 'status' }, h('h3', {}, r.kind === 'ABSTAIN' ? t('fa.abstain.title') : t('fa.answer.title')), h('p', { class: 'ans', lang: lang }, t(r.key, p)),
        r.params && r.params.defaulted ? h('p', { class: 'status warn' }, t('fa.flag.GRADE_DEFAULTED')) : null,
        r.grounding.length ? h('p', { class: 'hint' }, t('fa.grounding') + ': ' + r.grounding.map(x => x.ref).join(', ')) : null, h('p', { class: 'hint' }, t('fa.disclaimer')),
        h('div', { class: 'row' }, typeof speechSynthesis !== 'undefined' ? h('button', { class: 'btn sec', id: 'fa-read', onclick: () => { try { const u = new SpeechSynthesisUtterance(document.querySelector('#fa-answer .ans').textContent); u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* unsupported */ } } }, t('fa.read')) : h('small', { class: 'hint' }, t('fa.read.na')),
          h('button', { class: 'btn sec', id: 'fa-again', onclick: () => { local.analysis = null; local.answer = null; ctx.render(); } }, t('fa.another')))));
    }
  }
  const micOk = !!SR, mic = h('button', { class: 'btn sec', id: 'fa-mic', disabled: !micOk || !local.consent, onclick: () => {
    try { const rec = new SR(); rec.lang = 'hi-IN'; rec.interimResults = false; rec.maxAlternatives = 1; local.mic = 'listening'; ctx.render(); const to = setTimeout(() => { try { rec.stop(); } catch (e) { /* ignore */ } }, 8000);
      rec.onresult = ev => { clearTimeout(to); input.value = ev.results[0][0].transcript; local.mic = 'idle'; local.transcriptSrc = 'voice'; submit(); }; rec.onerror = ev => { clearTimeout(to); local.mic = 'error:' + (ev.error || 'unknown'); ctx.render(); }; rec.onend = () => { if (local.mic === 'listening') { local.mic = 'idle'; ctx.render(); } }; rec.start(); } catch (e) { local.mic = 'error:' + (e.name || 'unsupported'); ctx.render(); } } }, t('fa.mic'));
  return h('div', { class: 'farmerwrap' }, h('p', { class: 'status warn' }, t('fa.synthetic')),
    panel(t('fa.case'), h('div', {}, U.field(t('graph.case'), U.select('fa-case', cases.map(x => [x.id, x.id + ' · ' + (lang === 'hi' ? x.cropHi : x.crop)]), caseId, v => ctx.select('caseId', v))), h('p', { class: 'meta' }, t('fa.case.meta', { crop: lang === 'hi' ? c.cropHi : c.crop, ha: c.areaHa }))), { id: 'facase' }),
    panel(t('fa.tasks'), h('ul', { class: 'ftasks' }, tasks.length ? tasks.map(x => h('li', { 'data-ftask': x[0] }, x[1], x[0] === 'received' ? h('button', { class: 'btn sec', 'data-do': 'farmer_ack', onclick: () => ctx.act('farmer_ack', { transitId: x[2].id }) }, t('act.farmer_ack')) : null)) : h('li', { class: 'empty' }, t('empty.ftasks'))), { id: 'fatasks' }),
    panel(t('fa.ask'), h('form', { onsubmit: e => { e.preventDefault(); submit(); } }, h('div', { class: 'row grow' }, input, h('button', { class: 'btn', type: 'submit', id: 'fa-go' }, t('fa.send'))),
      h('div', { class: 'chips' }, examples.map(x => h('button', { type: 'button', class: 'chip btnchip', onclick: () => { input.value = x; submit(); } }, x))),
      h('fieldset', { class: 'voice' }, h('legend', {}, t('fa.voice')), h('label', { class: 'chk' }, h('input', { type: 'checkbox', id: 'fa-consent', checked: local.consent, onchange: e => { local.consent = e.target.checked; ctx.render(); } }), ' ' + t('fa.voice.consent')), mic,
        h('p', { class: 'hint', id: 'fa-mic-status', 'data-mic': micOk ? local.mic : 'unsupported' }, !micOk ? t('fa.voice.unsupported') : local.mic === 'listening' ? t('fa.voice.listening') : local.mic.startsWith('error') ? t('fa.voice.error', { e: local.mic.slice(6) }) : t('fa.voice.unverified')),
        h('p', { class: 'hint' }, t('fa.voice.bhashini')))), { id: 'faask' }),
    card.length ? h('div', { id: 'fa-result' }, card) : null);
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
