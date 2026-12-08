'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../dashboard/src/engine.js'), A = require('../dashboard/src/assistant.js'), SC = require('../dashboard/src/scenarios.js'), I = require('../dashboard/src/i18n.js');
require('../dashboard/src/i18n-fg.js'); require('../dashboard/src/i18n-as.js'); require('../dashboard/src/i18n-gd.js');
const mkStore = () => { let s = E.createState(), ev = []; return { getState: () => s, getEvents: () => ev, dispatch(e) { e = { ...e, seq: ev.length }; ev.push(e); s = E.reduce(s, e); return e; } }; };
const fmt = m => 'T+' + m;
const show = (s, q, o) => { const r = A.ask(s, q, o); return { r, txt: A.render(I, r, r.lang, fmt) }; };

test('required example questions resolve to the right intent, district and language', () => {
  const s = E.createState(), cases = [
    ['सीकर में डीएपी का कितना स्टॉक है?', 'STOCK', 'SIK', 'hi'], ['जयपुर में खाद की मांग कितनी है?', 'DEMAND', 'JAI', 'hi'], ['मेरी खाद कब पहुंचेगी?', 'DELIVERY', 'SIK', 'hi'],
    ['इस जिले में खाद की कमी क्यों है?', 'WHY', 'SIK', 'hi'], ['Which districts need immediate redistribution?', 'LIST_RISK', null, 'en'], ['Why is this fertilizer lot on hold?', 'LOT', null, 'en'],
    ['sikar me dap ka kitna stock hai', 'STOCK', 'SIK', 'hi'], ['jaipur mein khad ki mang kitni hai', 'DEMAND', 'JAI', 'hi'], ['Kota me urea ki kami kyon hai', 'WHY', 'KOT', 'hi'], ['how much dap stock in Ajmer', 'STOCK', 'AJM', 'en']];
  for (const [q, intent, d, lang] of cases) { const r = A.ask(s, q, { district: 'SIK' }); assert.equal(r.intent, intent, q); assert.equal(r.lang, lang, q); if (d) assert.equal(r.district, d, q); assert.equal(r.kind, 'ANSWER', q); }
});
test('actual Oracle ASR outputs for the test clips (Roman / Urdu-script drift) still resolve or ask, never guess silently', () => {
  const s = E.createState();
  const a = A.ask(s, 'Sea Kar Me Dha Pika Ki Tna Stalk', { district: 'JAI' }); assert.equal(a.kind, 'ANSWER'); assert.equal(a.intent, 'STOCK'); assert.equal(a.district, 'SIK');
  const b = A.ask(s, 'جیکور میں خاد کی مامک کیٹنی ہے', { district: 'BIK' }); assert.equal(b.kind, 'CLARIFY'); assert.ok(b.options.includes('JAI') && b.options.length >= 2);
  const c = A.ask(s, 'کیسکر میں دیپی کا کتنسٹوگ ہے', { district: 'BIK' }); assert.equal(c.kind, 'ANSWER'); assert.equal(c.intent, 'STOCK'); assert.equal(c.district, 'SIK');
  const e = A.ask(s, 'سیکر میں دیپی کا کتنستوى ہے', { district: 'JAI' }); assert.equal(e.intent, 'STOCK'); assert.equal(e.district, 'SIK');
  const d = A.ask(s, 'which districts need immediate redistribution.', {}); assert.equal(d.intent, 'LIST_RISK');
});
test('answers are grounded: the stock figure equals engine state and changes when state changes', () => {
  const st = mkStore(), q = 'How much DAP stock is there in Sikar?';
  const before = A.ask(st.getState(), q, {}), m0 = E.metrics(st.getState(), 'SIK', 'DAP', 1); assert.equal(before.p.wh, Math.round(m0.stock));
  SC.play(st, 'demand_surge');
  const after = A.ask(st.getState(), q, {}), m1 = E.metrics(st.getState(), 'SIK', 'DAP', 1);
  assert.equal(after.p.cover, Math.round(m1.cover * 10) / 10); assert.notEqual(after.p.cover, before.p.cover);
  const w0 = A.ask(E.createState(), 'Why is there a shortage in Sikar?', {}), w1 = A.ask(st.getState(), 'Why is there a shortage in Sikar?', {});
  assert.equal(w0.key, 'as.why.none'); assert.equal(w1.key, 'as.why'); assert.ok(w1.lines.some(l => l.key === 'as.why.shock'));
});
test('redistribution list and allocation answers follow real plans; a QC hold changes the lot answer', () => {
  const st = mkStore(); SC.play(st, 'demand_surge');
  const list = A.ask(st.getState(), 'Which districts need immediate redistribution?', {}); assert.equal(list.key, 'as.list'); assert.ok(list.districts.includes('SIK'));
  const al = A.ask(st.getState(), 'allocation recommendation for Sikar', {}); assert.equal(al.key, 'as.alloc'); const plan = Object.values(st.getState().plans).filter(p => p.districtId === 'SIK' && !p.seed).pop(); assert.equal(al.p.id, plan.id);
  assert.equal(A.ask(st.getState(), 'Why is this fertilizer lot on hold?', {}).key, 'as.lot.none');
  const lot = plan.legs[0].lots[0].lotId; st.dispatch({ type: 'ACTION', role: 'qc', action: 'hold_lot', params: { lotId: lot, reason: 'moisture out of range' } });
  const hold = A.ask(st.getState(), 'Why is this fertilizer lot on hold?', {}); assert.equal(hold.key, 'as.lot'); assert.ok(hold.lines[0].p.reason.includes('moisture')); assert.equal(hold.lines[0].p.id, lot);
});
test('dose questions abstain in Hindi, English and Hinglish; nothing numeric is produced', () => {
  const s = E.createState();
  for (const q of ['मुझे कितना डीएपी डालना चाहिए प्रति एकड़', 'how much urea should I apply per acre', 'mujhe kitna dap dalna chahiye per bigha', 'what is the dose for wheat']) { const r = A.ask(s, q, { district: 'SIK' }); assert.equal(r.kind, 'ABSTAIN', q); assert.equal(r.key, 'as.dose'); assert.equal(r.lines, undefined); }
});
test('government infrastructure answer lists every source as not connected and counts real envelopes', () => {
  const st = mkStore(); SC.play(st, 'normal'); const r = A.ask(st.getState(), 'which government systems are connected?', {}); assert.equal(r.key, 'as.infra'); assert.equal(r.lines.length, 8);
  const total = r.lines.reduce((a, l) => a + l.p.a + l.p.d + l.p.q, 0); assert.equal(total, st.getState().envelopes.length); assert.ok(total > 0);
  assert.match(A.render(I, r, 'en', fmt).head, /None is connected/);
});
test('rendering: every result renders in EN and HI with no missing keys; Hindi output is Devanagari', () => {
  const st = mkStore(); SC.play(st, 'demand_surge'); SC.play(st, 'bad_lot'); const s = st.getState();
  const qs = ['stock in Sikar', 'demand in Jaipur', 'when will my fertilizer arrive', 'why shortage in Sikar', 'redistribution', 'lot on hold', 'soil evidence in Sikar', 'allocation for Sikar', 'service requests Sikar', 'government systems', 'dose per acre', 'hello', '', 'stock'];
  for (const q of qs) for (const lang of ['en', 'hi']) { const r = A.ask(s, q, { uiLang: lang, district: q === 'stock' ? null : 'SIK' }), o = A.render(I, r, lang, fmt), all = [o.head, ...o.lines, ...o.notes].join(' | '); assert.doesNotMatch(all, /⟦/, q + lang); assert.ok(o.head.length > 3); }
  const hi = A.render(I, A.ask(s, 'सीकर में डीएपी स्टॉक', {}), 'hi', fmt); assert.match(hi.head, /[ऀ-ॿ]/); assert.match(hi.head, /सीकर/);
});
test('the six evaluator questions (Hindi and English) are answered from state, in the right language, and the answer changes when the simulation changes', () => {
  const Q = [['सीकर में डीएपी का कितना स्टॉक है?', 'STOCK', 'hi'], ['जयपुर में खाद की मांग कितनी है?', 'DEMAND', 'hi'], ['किन जिलों में उर्वरक की कमी होने की संभावना है?', 'LIST_RISK', 'hi'],
    ['इस उर्वरक लॉट को क्यों रोका गया है?', 'LOT', 'hi'], ['मेरी खाद कब पहुंचेगी?', 'DELIVERY', 'hi'], ['Which districts require redistribution?', 'LIST_RISK', 'en']];
  const st = mkStore(), text = (s, q, lang) => { const r = A.ask(s, q, { district: 'SIK', uiLang: lang }), o = A.render(I, r, r.lang || lang, fmt); assert.equal(r.kind, 'ANSWER', q); return { r, all: [o.head, ...o.lines, ...o.notes].join(' | ') }; };
  const before = Q.map(([q, intent, lang]) => { const x = text(st.getState(), q, lang); assert.equal(x.r.intent, intent, q); assert.equal(x.r.lang, lang, q); assert.doesNotMatch(x.all, /⟦/, q); if (lang === 'hi') assert.match(x.all, /[ऀ-ॿ]/, q); return x.all; });
  SC.play(st, 'demand_surge'); SC.play(st, 'bad_lot');
  const after = Q.map(([q, , lang]) => text(st.getState(), q, lang).all);
  for (const i of [0, 2, 3, 5]) assert.notEqual(after[i], before[i], 'answer must change with state: ' + Q[i][0]);
});
test('missing district asks instead of guessing; context district is used for "this district"', () => {
  const s = E.createState(); assert.equal(A.ask(s, 'what is the stock', {}).kind, 'CLARIFY');
  const r = A.ask(s, 'why is there a shortage in this district', { district: 'JOD' }); assert.equal(r.district, 'JOD');
});
