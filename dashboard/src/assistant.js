/* RAJ-NUTRI grounded assistant: deterministic intent + entity resolution over the SHARED simulated state.
 * No language model, no network. Handles Devanagari, English, Hinglish (Latin Hindi) and the Roman/Urdu-script
 * spellings that speech recognition sometimes returns for Hindi audio (phonetic consonant skeletons, edit distance 1).
 * When an entity is ambiguous it asks instead of guessing. It never produces a dose and never approves anything.
 * ask() returns structured facts + i18n keys; the UI renders them in the chosen language. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const E = nodeReq ? require('./engine.js') : g.URV.engine;
const A = nodeReq ? require('./adapters.js') : g.URV.adapters;
const S = nodeReq ? require('./seed.js') : g.URV.seed;
const r1 = v => Math.round(v * 10) / 10, r0 = v => Math.round(v);

/* ---- phonetic skeletons: consonants only, script-independent ---- */
const DEV = { 'क': 'k', 'ख': 'k', 'ग': 'g', 'घ': 'g', 'च': 'c', 'छ': 'c', 'ज': 'j', 'झ': 'j', 'ट': 't', 'ठ': 't', 'ड': 'd', 'ढ': 'd', 'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n', 'ण': 'n', 'प': 'p', 'फ': 'p', 'ब': 'b', 'भ': 'b', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 's', 'ष': 's', 'स': 's', 'ह': 'h', 'ळ': 'l' };
const URD = { 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's', 'ج': 'j', 'چ': 'c', 'ح': 'h', 'خ': 'k', 'د': 'd', 'ڈ': 'd', 'ذ': 'z', 'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'z', 'س': 's', 'ش': 's', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': '', 'غ': 'g', 'ف': 'p', 'ق': 'k', 'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': '', 'ہ': 'h', 'ھ': '', 'ء': '', 'ی': 'y', 'ے': 'y', 'ا': '', 'آ': '', 'ئ': '' };
function skel(word) {
  let out = '';
  for (const ch of String(word).normalize('NFC').toLowerCase()) {
    if (DEV[ch]) out += DEV[ch]; else if (URD[ch] !== undefined) out += URD[ch]; else if (/[a-z]/.test(ch)) out += ch;
  }
  out = out.replace(/ph/g, 'p').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/ch/g, 'c').replace(/sh/g, 's').replace(/[aeiouyh]/g, '').replace(/w/g, 'v').replace(/q/g, 'k').replace(/z/g, 's').replace(/(.)\1+/g, '$1');
  return out;
}
function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let prev = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; }
const norm = t => String(t == null ? '' : t).normalize('NFC').toLowerCase().replace(/[।?!,.;:()"'‘’“”]/g, ' ').replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();
const toks = t => norm(t).split(' ').filter(Boolean);
const hasDev = t => /[ऀ-ॿ]/.test(t), hasUrdu = t => /[؀-ۿ]/.test(t);

/* ---- entities ---- */
const DIST_EXTRA = { JAI: ['jaipur', 'जयपुर', 'जैपुर', 'jaipure', 'gulabi'], SIK: ['sikar', 'सीकर', 'सिकर', 'seekar'], BIK: ['bikaner', 'बीकानेर'], ALW: ['alwar', 'अलवर'], BHP: ['bharatpur', 'भरतपुर'], AJM: ['ajmer', 'अजमेर'], KOT: ['kota', 'कोटा'], JOD: ['jodhpur', 'जोधपुर'], UDA: ['udaipur', 'उदयपुर'], SGN: ['sri ganganagar', 'sriganganagar', 'ganganagar', 'श्रीगंगानगर', 'श्री गंगानगर'], BHL: ['bhilwara', 'भीलवाड़ा', 'भीलवाडा'], NAG: ['nagaur', 'नागौर'] };
const GRADE_ALIAS = { DAP: ['dap', 'डीएपी', 'डी ए पी', 'डाप', 'di a p', 'dee ay pee', 'diye pee'], UREA: ['urea', 'यूरिया', 'यूरीया', 'yuriya', 'uriya'], NPKS: ['npk', 'npks', 'एनपीके', 'एन पी के'], MOP: ['mop', 'एमओपी', 'potash', 'पोटाश'] };

function findDistricts(text, state) {
  const raw = norm(text), ts = toks(text), found = new Map();
  const add = (id, score, via) => { if (!found.has(id) || found.get(id).score > score) found.set(id, { id, score, via }); };
  for (const id of Object.keys(state.districts)) for (const a of DIST_EXTRA[id] || []) if (raw.includes(norm(a))) add(id, 0, a);
  if (found.size) return [...found.values()].sort((a, b) => a.score - b.score);
  const keys = Object.keys(state.districts).map(id => ({ id, sk: skel(state.districts[id].name) }));
  for (let n = 1; n <= 3; n++) for (let i = 0; i + n <= ts.length; i++) {
    const w = ts.slice(i, i + n).join(''), sk = skel(w); if (sk.length < 3) continue;
    for (const k of keys) { const d = lev(sk, k.sk); if (d <= (n === 1 && k.sk.length >= 3 ? 1 : 0)) add(k.id, d, ts.slice(i, i + n).join(' ')); }
  }
  return [...found.values()].sort((a, b) => a.score - b.score);
}
function findGrade(text) {
  const raw = ' ' + norm(text) + ' ';
  for (const [gr, al] of Object.entries(GRADE_ALIAS)) for (const a of al) { const n = norm(a); if (raw.includes(' ' + n + ' ') || (hasDev(a) && raw.includes(n))) return gr; }
  return null;
}

/* ---- intents (priority order) ---- */
const KW = {
  DOSE: ['डालूं', 'डालना', 'डालें', 'डालो', 'मात्रा', 'खुराक', 'प्रति बीघा', 'प्रति एकड़', 'per acre', 'per bigha', 'per hectare', 'dose', 'dosage', 'how much should i apply', 'kitna dalu', 'kitna dalna', 'dalna chahiye', 'apply how much'],
  LOT: ['lot', 'लॉट', 'लोट', 'hold', 'held', 'होल्ड', 'रोक', 'गुणवत्ता', 'quality', 'flagged', 'quarantine', 'gunvatta', 'sample', 'नमूना फेल'],
  LIST_RISK: ['redistribution', 'redistribute', 'rebalance', 'transfer', 'पुनर्वितरण', 'स्थानांतरण', 'ट्रांसफर', 'which districts', 'कौन से जिले', 'किन जिलों', 'kaun se zile', 'kin zilon', 'immediate'],
  DELIVERY: ['پہنچ', 'ٹرک', 'deliver', 'delivery', 'shipment', 'truck', 'arrive', 'reach', 'pending', 'ट्रक', 'पहुंच', 'पहुँच', 'पहुंचेगी', 'पहुंचेगा', 'आएगी', 'आयेगी', 'आएगा', 'कब तक', 'kab pahunch', 'kab aayegi', 'pahunchegi', 'dispatch', 'in transit'],
  WHY: ['کمی', 'کیوں', 'why', 'क्यों', 'क्यूं', 'kyon', 'kyun', 'reason', 'कारण', 'shortage', 'कमी', 'kami', 'कम है', 'short'],
  DEMAND: ['مانگ', 'مامک', 'ڈیمانڈ', 'طلب', 'demand', 'मांग', 'माँग', 'maang', 'mang', 'requirement', 'जरूरत', 'ज़रूरत', 'zarurat', 'forecast', 'पूर्वानुमान', 'need', 'आवश्यकता', 'consumption', 'खपत'],
  STOCK: ['اسٹاک', 'سٹاک', 'سٹوگ', 'ستوى', 'ستوگ', 'ستاک', 'ٹاک', 'stock', 'स्टॉक', 'स्टोक', 'availability', 'available', 'उपलब्ध', 'उपलब्धता', 'भंडार', 'मौजूद', 'मिलेगा', 'मिलेगी', 'inventory', 'godown', 'गोदाम', 'dukan', 'दुकान'],
  SOIL: ['soil', 'मिट्टी', 'मृदा', 'mitti', 'shc', 'health card', 'स्वास्थ्य कार्ड', 'retest', 'पुनः जाँच'],
  ALLOC: ['allocation', 'allocate', 'recommend', 'recommendation', 'plan', 'आवंटन', 'योजना', 'सिफारिश', 'अनुशंसा', 'sifarish', 'awantan'],
  SERVICE: ['service request', 'requests', 'complaint', 'शिकायत', 'सेवा अनुरोध', 'अनुरोध', 'helpdesk', 'sewa dwaar', 'सेवा द्वार', 'helpline'],
  INFRA: ['government', 'govt', 'sarkari', 'सरकारी', 'infrastructure', 'integration', 'integrated', 'connected', 'systems', 'ifms', 'dbt', 'agristack', 'rajdharaa', 'imd', 'ffs', 'rajagriqc', 'sso', 'source', 'स्रोत', 'प्रणाली', 'कनेक्ट', 'जुड़ा'],
};
const KWN = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, v.map(norm)]));
const KSK = Object.fromEntries(Object.entries(KW).map(([k, v]) => [k, v.filter(x => /^[a-z ]+$/.test(x) && x.length >= 4 && !x.includes(' ')).map(x => [x, skel(x)])]));
const ORDER = ['DOSE', 'LOT', 'LIST_RISK', 'DELIVERY', 'WHY', 'DEMAND', 'STOCK', 'SOIL', 'ALLOC', 'SERVICE', 'INFRA'];
const DSK = Object.values(DIST_EXTRA).map(a => skel(a[0])).filter(s => s.length >= 3);
const isDistrictTok = w => { const sk = skel(w); return sk.length >= 3 && DSK.some(d => lev(sk, d) <= 1); };
function exactHit(intent, raw) {
  const padded = ' ' + raw + ' ';
  for (const k of KWN[intent]) { if (!k) continue; if (/[^\x00-\x7f]/.test(k) ? raw.includes(k) : padded.includes(' ' + k + ' ') || (k.length >= 5 && padded.includes(' ' + k))) return k; }
  return null;
}
function fuzzyHit(intent, ts) {
  for (const w of ts) {
    if (isDistrictTok(w)) continue; const sk = skel(w); if (sk.length < 3) continue; const nonLatin = hasUrdu(w) || hasDev(w);
    for (const [kw, ks] of KSK[intent]) if (ks.length >= 3 && lev(sk, ks) <= 1 && (nonLatin || Math.abs(w.length - kw.length) <= 2)) return kw + '~' + w;
  }
  return null;
}
function detectIntent(text) {
  const raw = norm(text), ts = toks(text), hits = {};
  for (const i of ORDER) { const h = exactHit(i, raw); if (h) hits[i] = h; }
  if (!Object.keys(hits).length) for (const i of ORDER) { const h = fuzzyHit(i, ts); if (h) hits[i] = h; }
  let intent = ORDER.find(i => hits[i]) || 'UNKNOWN';
  if (intent === 'WHY' && /(which|कौन|किन|kaun|kin)\b/.test(raw) && (hits.LIST_RISK || /district|जिल|zile/.test(raw))) intent = 'LIST_RISK';
  if (intent === 'DELIVERY' && hits.LOT) intent = 'LOT';
  return { intent, matched: hits[intent] || null, all: hits };
}
function detectLang(text, fallback) {
  if (hasDev(text) || hasUrdu(text)) return 'hi';
  const raw = ' ' + norm(text) + ' ';
  const HIN = [' kab ', ' kitna ', ' kitni ', ' mein ', ' me ', ' hai ', ' kya ', ' kyon ', ' kyun ', ' mera ', ' meri ', ' khad ', ' khaad ', ' ka ', ' ki ', ' ko ', ' zile ', ' jile ', ' pahunch', ' mang ', ' maang ', ' kami ', ' sarkari ', ' dalu ', ' kaun ', ' kahan '];
  if (HIN.some(w => raw.includes(w))) return 'hi';
  return /[a-z]{3}/.test(raw) ? 'en' : (fallback || 'en');
}

/* ---- grounded answers ---- */
const MINUTES_LBL = (s, min) => min;
function dealerT(state, d, gr) { return Object.values(state.nodes).filter(n => n.type === 'dealer' && n.districtId === d).reduce((a, n) => a + (state.dealerStock[n.id][gr] || 0), 0); }
function planFor(state, d, gr) { return Object.values(state.plans).filter(p => !p.seed && p.districtId === d && p.grade === gr && p.status !== 'SUPERSEDED').pop() || null; }
function reasonsFor(state, d, gr) {
  const m = E.metrics(state, d, gr, 1), out = [], plan = planFor(state, d, gr);
  if (m.cover < E.CONST.TARGET_DAYS) out.push({ key: 'as.why.cover', p: { cover: r1(m.cover), target: E.CONST.TARGET_DAYS } });
  if (m.f.shock >= 5) out.push({ key: 'as.why.shock', p: { shock: r0(m.f.shock) } });
  if (m.f.booking > 0) out.push({ key: 'as.why.booking', p: { t: r0(m.f.booking) } });
  if (m.f.farmT > 0) out.push({ key: 'as.why.farm', p: { t: r1(m.f.farmT) } });
  if (m.issuable < m.stock - 0.5) out.push({ key: 'as.why.reserve', p: { held: r0(m.stock - m.issuable), days: E.CONST.RESERVE_DAYS } });
  if (plan && plan.partial) out.push({ key: 'as.why.partial', p: { id: plan.id, u: r0(plan.unserved), q: r0(plan.qty) } });
  if (plan && plan.contested) out.push({ key: 'as.why.contested', p: { id: plan.id } });
  const held = Object.entries(state.lotStatus).filter(([id, x]) => x.status !== 'CLEARED' && id.includes('-' + d + '-')).map(([id]) => id);
  if (held.length) out.push({ key: 'as.why.held', p: { lots: held.join(', ') } });
  const tr = state.transit.find(x => x.to === 'WH-' + d && x.state === 'IN_TRANSIT'); if (tr && state.simMin > tr.etaMin + E.CONST.LATE_GRACE_MIN) out.push({ key: 'as.why.late', p: { id: tr.id } });
  return { m, reasons: out, plan };
}
function dName(state, d, lang) { return lang === 'hi' ? state.districts[d].hi : state.districts[d].name; }
function whenLbl(min) { return min; }

function answerFor(state, intent, ctx) {
  const { d, gr, lang, grAssumed, caseId } = ctx, refs = [];
  const need = () => ({ clarify: { key: 'as.clarify.district', p: {} } });
  const nm = d ? dName(state, d, lang) : '';
  switch (intent) {
    case 'DOSE': return { kind: 'ABSTAIN', key: 'as.dose', p: {}, refs: [] };
    case 'STOCK': {
      if (!d) return need(); const m = E.metrics(state, d, gr, 1), dl = dealerT(state, d, gr);
      /* Three different numbers, never merged: warehouse stock, the dealers' own reported figure, and the traced shelf built from recorded dealer receipts. */
      const dls = Object.values(state.nodes).filter(n => n.type === 'dealer' && n.districtId === d), shelf = dls.reduce((a, n) => a + E.shelfOf(state, n.id, gr), 0), free = dls.reduce((a, n) => a + E.shelfFree(state, n.id, gr), 0);
      const flight = ((state.lm && state.lm.dtransit) || []).filter(x => x.state === 'IN_TRANSIT' && x.grade === gr && dls.some(n => n.id === x.to)).reduce((a, x) => a + x.qty, 0);
      const lines = [{ key: shelf > 0 ? 'as.stock.shelf' : 'as.stock.shelf0', p: { sh: r1(shelf), bags: Math.max(0, Math.floor(free / E.BAG_T + 1e-9)), dl: r1(dl) } }];
      if (flight > 0) lines.push({ key: 'as.stock.flight', p: { t: r1(flight) } });
      return { kind: 'ANSWER', key: 'as.stock', p: { d: nm, gr, wh: r0(m.stock), iss: r0(m.issuable), dl: r1(dl), cover: r1(m.cover), risk: 'risk.' + m.risk }, lines, tr: ['risk'], refs: ['warehouse', 'dealer'], facts: [`WH-${d} ${gr} on hand ${r1(m.stock)} t`, `dealers reported ${r1(dl)} t`, `traced shelf ${r1(shelf)} t`] };
    }
    case 'DEMAND': {
      if (!d) return need(); const m = E.metrics(state, d, gr, 1);
      return { kind: 'ANSWER', key: 'as.demand', p: { d: nm, gr, p50: r0(m.week.mid), lo: r0(m.week.lo), hi: r0(m.week.hi), shock: r0(m.f.shock), booking: r0(m.f.booking) }, refs: ['demand'], facts: [`week-1 P10/P50/P90 ${r0(m.week.lo)}/${r0(m.week.mid)}/${r0(m.week.hi)} t`] };
    }
    case 'DELIVERY': {
      if (!d) return need(); const dest = 'WH-' + d, trs = state.transit.filter(x => x.to === dest && x.state === 'IN_TRANSIT'), plan = planFor(state, d, gr), lines = [];
      for (const x of trs) lines.push({ key: 'as.deliv.transit', p: { id: x.id, q: r0(x.qty), from: x.from.replace('WH-', ''), eta: x.etaMin } , etaMin: x.etaMin });
      if (plan && !trs.length && plan.status !== 'RECEIVED') lines.push({ key: 'as.deliv.plan.' + plan.status, p: { id: plan.id, q: r0(plan.qty) } });
      return lines.length ? { kind: 'ANSWER', key: 'as.deliv', p: { d: nm }, lines, refs: ['transit', 'plan'] } : { kind: 'ANSWER', key: 'as.deliv.none', p: { d: nm, gr }, refs: ['transit'] };
    }
    case 'WHY': {
      if (!d) return need(); const { m, reasons } = reasonsFor(state, d, gr);
      return reasons.length && m.risk !== 'ok' ? { kind: 'ANSWER', key: 'as.why', p: { d: nm, gr, cover: r1(m.cover), risk: 'risk.' + m.risk }, tr: ['risk'], lines: reasons, refs: ['demand', 'warehouse', 'plan'] } : { kind: 'ANSWER', key: 'as.why.none', p: { d: nm, gr, cover: r1(m.cover), target: E.CONST.TARGET_DAYS }, refs: ['warehouse'] };
    }
    case 'LIST_RISK': {
      const rows = E.districtRows(state, gr, 1).filter(r => r.risk !== 'ok').sort((a, b) => a.cover - b.cover);
      if (!rows.length) return { kind: 'ANSWER', key: 'as.list.none', p: { gr, target: E.CONST.TARGET_DAYS }, refs: [] };
      return { kind: 'ANSWER', key: 'as.list', p: { gr, n: rows.length }, lines: rows.map(r => { const p = planFor(state, r.districtId, gr); return { key: p ? 'as.list.row.plan' : 'as.list.row', p: { d: dName(state, r.districtId, lang), cover: r1(r.cover), risk: 'risk.' + r.risk, id: p ? p.id : '', st: p ? 'plan.status.' + p.status : '' }, tr: ['risk', 'st'] }; }), refs: ['state'], districts: rows.map(r => r.districtId) };
    }
    case 'LOT': {
      const held = Object.entries(state.lotStatus).filter(([, x]) => x.status !== 'CLEARED'), ids = (ctx.text.match(/LOT-[A-Z]+-[A-Z]+-[A-Z0-9]+/gi) || []).map(x => x.toUpperCase());
      const rows = held.filter(([id]) => !ids.length || ids.includes(id));
      if (!rows.length) return { kind: 'ANSWER', key: 'as.lot.none', p: {}, refs: ['lot'] };
      return { kind: 'ANSWER', key: 'as.lot', p: { n: rows.length }, lines: rows.map(([id, x]) => ({ key: 'as.lot.row', p: { id, st: x.status, by: x.by, reason: x.reason || x.sampleRef || '—' } })), refs: ['lot'] };
    }
    case 'SOIL': {
      if (!d && !caseId) return need(); const cs = Object.values(state.cases).filter(c => c.districtId === d), cnt = { FRESH: 0, STALE: 0, NO_DATA: 0 }; cs.forEach(c => { cnt[E.soilStatus(state, c)]++; });
      const c = caseId && state.cases[caseId];
      return c ? { kind: 'ANSWER', key: 'as.soil.farm', p: { id: c.id, s: 'soil.' + E.soilStatus(state, c), age: c.soil ? r0((state.simMin - c.soil.asOfMin) / 1440) : '—' }, tr: ['s'], refs: ['soil', 'nutrient'] } : { kind: 'ANSWER', key: 'as.soil', p: { d: nm, f: cnt.FRESH, s: cnt.STALE, m: cnt.NO_DATA, n: cs.length }, refs: ['soil'] };
    }
    case 'ALLOC': {
      if (!d) return need(); const p = planFor(state, d, gr);
      return p ? { kind: 'ANSWER', key: 'as.alloc', p: { d: nm, id: p.id, st: 'plan.status.' + p.status, q: r0(p.qty), need: r0(p.need), u: r0(p.unserved), donors: p.legs.map(l => l.from.replace('WH-', '') + ' ' + r0(l.q) + ' t').join(', ') || '—' }, tr: ['st'], refs: ['plan'] } : { kind: 'ANSWER', key: 'as.alloc.none', p: { d: nm, gr }, refs: ['plan'] };
    }
    case 'SERVICE': {
      if (!d) return need(); const sr = state.serviceRequests[d] || {}, tot = Object.values(sr).reduce((a, v) => a + (typeof v === 'number' ? v : 0), 0);
      return { kind: 'ANSWER', key: tot ? 'as.svc' : 'as.svc.none', p: { d: nm, n: tot, detail: Object.entries(sr).map(([k, v]) => k + ' ' + v).join(', ') }, refs: ['service'] };
    }
    case 'INFRA': {
      const counts = {}; for (const e of state.envelopes) { const c = counts[e.sourceId] = counts[e.sourceId] || { a: 0, d: 0, q: 0 }; if (e.status === 'ACCEPTED') c.a++; else if (e.status === 'DUPLICATE') c.d++; else c.q++; }
      return { kind: 'ANSWER', key: 'as.infra', p: {}, lines: Object.values(A.SOURCES).map(s => ({ key: 'as.infra.row', p: { name: s.name, nameHi: s.hi, acc: s.access, a: (counts[s.id] || {}).a || 0, d: (counts[s.id] || {}).d || 0, q: (counts[s.id] || {}).q || 0 } })), refs: [] };
    }
    default: return { kind: 'UNKNOWN', key: 'as.unknown', p: {}, refs: [] };
  }
}

/** Resolve a question against the state. opts: { district, caseId, grade, uiLang }. */
function ask(state, text, opts = {}) {
  const t = String(text || '').trim(); if (!t) return { kind: 'EMPTY', key: 'as.empty', p: {}, lang: opts.uiLang || 'en' };
  const lang = detectLang(t, opts.uiLang), { intent, matched } = detectIntent(t);
  const ds = findDistricts(t, state), gradeSaid = findGrade(t), gr = gradeSaid || opts.grade || 'DAP';
  const best = ds.length ? ds[0].score : null, tied = ds.filter(x => x.score === best);
  const ctxual = /\b(this|my|here|our)\b|इस|मेरे|मेरी|मेरा|यहाँ|यहां|हमारे|\bis\b\s*zile|iss\s/i.test(t);
  let d = null, assumed = null;
  if (tied.length === 1 && best === 0) d = tied[0].id;
  else if (tied.length === 1) { d = tied[0].id; assumed = { id: d, via: tied[0].via }; }
  else if (tied.length > 1) return { kind: 'CLARIFY', key: 'as.clarify.which', p: { heard: tied[0].via }, options: tied.map(x => x.id), intent, lang, text: t, matched };
  if (!d && opts.district) { d = opts.district; assumed = ctxual ? null : { id: d, via: null, fromContext: true }; }
  const farmId = opts.caseId && state.cases[opts.caseId] && state.cases[opts.caseId].districtId === d ? opts.caseId : null;
  const out = answerFor(state, intent, { d, gr, lang, grAssumed: !gradeSaid, caseId: ds.length ? null : farmId, text: t });
  if (out.clarify) return { kind: 'CLARIFY', key: out.clarify.key, p: {}, intent, lang, text: t, matched };
  return Object.assign({ intent, district: d, districtNames: d ? { en: state.districts[d].name, hi: state.districts[d].hi } : null, grade: gr, role: opts.role || null, gradeAssumed: !gradeSaid && ['STOCK', 'DEMAND', 'WHY', 'DELIVERY', 'ALLOC'].includes(intent), lang, assumed, matched, text: t }, out);
}

/** Render a result to display text in `lang` using the shared dictionary. fmt(min,lang) formats simulated minutes. */
function render(I, r, lang, fmt) {
  const tt = (k, p, tr) => { const q = Object.assign({}, p); (tr || []).forEach(x => { if (q[x]) q[x] = I.t(lang, q[x]); }); return I.t(lang, k, q); };
  const notes = [];
  if (r.assumed && r.assumed.fromContext) notes.push(I.t(lang, 'as.assumed.ctx', { d: (r.districtNames ? r.districtNames[lang] : r.district) }));
  else if (r.assumed && r.assumed.via) notes.push(I.t(lang, 'as.assumed.near', { via: r.assumed.via, d: (r.districtNames ? r.districtNames[lang] : r.district) }));
  if (r.gradeAssumed) notes.push(I.t(lang, 'as.assumed.grade', { gr: r.grade }));
  if (r.role && r.district && !r.assumed) notes.push(I.t(lang, 'as.scope', { role: I.t(lang, 'role.' + r.role), d: (r.districtNames ? r.districtNames[lang] : r.district) }));
  const lines = (r.lines || []).map(l => { const p = Object.assign({}, l.p); if (l.etaMin != null && fmt) p.eta = fmt(l.etaMin, lang); return tt(l.key, p, l.tr); });
  const p0 = Object.assign({}, r.p); if (r.kind === 'CLARIFY' && r.options) p0.opts = r.options.join(', ');
  return { head: tt(r.key, p0, r.tr), lines, notes };
}
const api = { render, ask, detectIntent, detectLang, findDistricts, findGrade, skel, lev, norm };
g.URV = g.URV || {}; g.URV.assistant = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
