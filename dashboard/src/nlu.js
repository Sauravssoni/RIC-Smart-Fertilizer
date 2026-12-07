/* Deterministic Hindi / Hinglish / English understanding for the farmer service preview.
 * Rule-based on purpose: no model, no network, no generated agronomy. It (1) normalises natural
 * spelling variants and Devanagari digits, (2) extracts a quantity only with an explicit unit and
 * flags every ambiguity, (3) abstains on dose questions, and (4) answers ONLY from simulated state. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';

function normalize(text) {
  let t = String(text == null ? '' : text).normalize('NFD').replace(/\u093c/g, '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\u0901/g, '\u0902');
  t = t.replace(/[\u0966-\u096f]/g, c => String(c.charCodeAt(0) - 0x0966)).normalize('NFC').toLowerCase();
  t = t.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2');          // 1,500 -> 1500 ; 2,5 -> 2.5
  t = t.replace(/[\u0964|?!,;:()"'\u2018\u2019\u201c\u201d]/g, ' ').replace(/(?<!\d)\.|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  return t;
}
const N = normalize;
const KW = {
  grade: { DAP: ['डीएपी', 'डी ए पी', 'डाप', 'dap', 'di ap', 'diye pee', 'dee ay pee', 'di a p'], UREA: ['यूरिया', 'यूरीया', 'युरिया', 'urea', 'yuriya'], NPKS: ['एनपीके', 'एन पी के', 'npk', 'npks', 'एनपीकेएस'], MOP: ['एमओपी', 'एम ओ पी', 'पोटाश', 'mop', 'potash', 'म्यूरेट'] },
  intent: {
    DOSE: ['kitna', 'kitni', 'kitne', 'dalu', 'dalna', 'कितना', 'कितनी', 'मात्रा', 'खुराक', 'डालूं', 'डालना', 'डालें', 'डाल', 'प्रति बीघा', 'प्रति हेक्टेयर', 'प्रति एकड़', 'एकड़ में', 'बीघा में', 'dose', 'how much', 'per acre', 'per bigha', 'per hectare', 'kg per', 'लगेगी', 'लगेगा'],
    RECEIPT: ['रसीद', 'प्राप्ति', 'पहुंचा', 'पहुंची', 'पहुंचेगा', 'आएगी', 'आयेगी', 'आएगा', 'आया', 'आई', 'ट्रक', 'receipt', 'received', 'delivery', 'truck', 'arrive', 'arrived'],
    REPORT: ['मिट्टी', 'मृदा', 'रिपोर्ट', 'जांच', 'स्वास्थ्य कार्ड', 'एसएचसी', 'soil', 'report', 'health card', 'shc', 'sample', 'नमूना'],
    STOCK: ['स्टॉक', 'उपलब्ध', 'उपलब्धता', 'मिलेगा', 'मिलेगी', 'मिल', 'कहां', 'दुकान', 'भंडार', 'गोदाम', 'मौजूद', 'चाहिए', 'stock', 'available', 'availability', 'where', 'shop', 'dealer', 'need'],
  },
};
const KWN = { grade: {}, intent: {} };
for (const k of Object.keys(KW.grade)) KWN.grade[k] = KW.grade[k].map(N);
for (const k of Object.keys(KW.intent)) KWN.intent[k] = KW.intent[k].map(N);
const has = (padded, compact, kw) => padded.includes(' ' + kw + ' ') || (/[^\x00-\x7f]/.test(kw) && compact.includes(kw.replace(/ /g, '')));

const NUMWORDS = { 'आधा': 0.5, 'आधी': 0.5, 'डेढ': 1.5, 'ढाई': 2.5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बीस': 20, 'पचास': 50, 'सौ': 100 };
const NW = {}; for (const k of Object.keys(NUMWORDS)) NW[N(k)] = NUMWORDS[k];
const UNITS = [
  [['किलोग्राम', 'किलो ग्राम', 'किलो', 'किग्रा', 'kg', 'kgs', 'kilo', 'kilos', 'kilogram'], 'kg', 1],
  [['क्विंटल', 'क्विन्टल', 'quintal', 'quintals', 'qtl'], 'q', 100],
  [['टन', 'ton', 'tons', 'tonne', 'tonnes', 't'], 't', 1000],
  [['बोरी', 'बोरियां', 'बोरे', 'बोरा', 'bag', 'bags', 'bori', 'sack', 'sacks'], 'bag', 50],
].map(([ws, unit, kg]) => [ws.map(N), unit, kg]);
const MAX_KG = 100000;

function parseQuantity(norm) {
  const toks = norm.split(' '), found = [], flags = [], uOf = w => UNITS.find(u => u[0].includes(w));
  for (let i = 0; i < toks.length; i++) {
    let v = null; if (/^\d+(\.\d+)?$/.test(toks[i])) v = parseFloat(toks[i]); else if (toks[i] in NW) v = NW[toks[i]];
    if (v === null) continue;
    let j = i + 1, w = toks[j], u = w && uOf(w); if (!u && w && toks[j + 1]) { u = uOf(w + ' ' + toks[j + 1]); if (u) j++; }
    if (u) { found.push({ value: v, unit: u[1], kg: v * u[2], assumedBag: u[1] === 'bag' }); i = j; }
    else if (/^\d+(\.\d+)?$/.test(toks[i])) flags.push('NUMBER_WITHOUT_UNIT');
  }
  let quantity = null;
  if (found.length === 1) quantity = found[0];
  if (found.length > 1) { flags.push('MULTIPLE_QUANTITIES'); }
  if (quantity) {
    if (quantity.assumedBag) flags.push('BAG_SIZE_ASSUMED_50KG');
    if (!(quantity.kg > 0) || quantity.kg > MAX_KG) { flags.push('QUANTITY_IMPLAUSIBLE'); quantity = null; }
    else if (quantity.kg > 5000) flags.push('QUANTITY_LARGE');
  }
  return { quantity, flags };
}

/** Understand one utterance. Never throws; never produces a dose. */
function analyze(text) {
  const input = String(text == null ? '' : text).slice(0, 300), norm = N(input), padded = ' ' + norm + ' ', compact = norm.replace(/ /g, '');
  const flags = [];
  let grade = null; for (const k of Object.keys(KWN.grade)) if (KWN.grade[k].some(w => has(padded, compact, w))) { grade = k; break; }
  let intent = 'UNKNOWN'; for (const k of ['DOSE', 'RECEIPT', 'REPORT', 'STOCK']) if (KWN.intent[k].some(w => has(padded, compact, w))) { intent = k; break; }
  if (!norm) flags.push('EMPTY');
  if (intent === 'UNKNOWN' && (grade || /\d/.test(norm))) { intent = grade || /\d/.test(norm) ? 'STOCK' : intent; flags.push('INTENT_INFERRED'); }
  const q = parseQuantity(norm); flags.push(...q.flags);
  const abstain = intent === 'DOSE' || intent === 'UNKNOWN';
  return { input, normalized: norm, intent, grade, quantity: q.quantity, flags: [...new Set(flags)], abstain, abstainReason: intent === 'DOSE' ? 'DOSE_NOT_PROVIDED' : intent === 'UNKNOWN' ? 'NOT_UNDERSTOOD' : null, needsConfirm: !abstain };
}

/** Ground an answer in simulated state. Returns {kind, key, params, grounding}. E = engine. */
function answer(E, state, a, caseId) {
  if (a.abstain) return { kind: 'ABSTAIN', key: a.abstainReason === 'DOSE_NOT_PROVIDED' ? 'fa.abstain.dose' : 'fa.abstain.unknown', params: {}, grounding: [] };
  const c = state.cases[caseId]; if (!c) return { kind: 'ABSTAIN', key: 'fa.abstain.nocase', params: {}, grounding: [] };
  const d = c.districtId, grade = a.grade || 'DAP', dist = state.districts[d], r1 = x => Math.round(x * 10) / 10;
  const base = { district: d, grade, defaulted: !a.grade };
  if (a.intent === 'STOCK') {
    const m = E.metrics(state, d, grade, 1), dealers = Object.values(state.nodes).filter(n => n.type === 'dealer' && n.districtId === d), dealerT = r1(dealers.reduce((x, n) => x + (state.dealerStock[n.id][grade] || 0), 0));
    const total = r1(m.stock + dealerT), ask = a.quantity ? r1(a.quantity.kg / 1000) : null;
    return { kind: 'ANSWER', key: ask == null ? 'fa.stock' : (ask <= total ? 'fa.stock.qty.ok' : 'fa.stock.qty.over'), params: Object.assign({}, base, { whT: r1(m.stock), dealerT, cover: r1(m.cover), risk: m.risk, askT: ask, askKg: a.quantity ? Math.round(a.quantity.kg) : null }), grounding: [{ ref: 'WH-' + d, kind: 'stock' }].concat(dealers.map(n => ({ ref: n.id, kind: 'dealerStock' }))) };
  }
  if (a.intent === 'REPORT') {
    const st = E.soilStatus(state, c); return { kind: 'ANSWER', key: 'fa.soil.' + st, params: Object.assign({}, base, { caseId, sampleId: c.soil ? c.soil.sampleId : '—', ageDays: c.soil ? Math.floor((state.simMin - c.soil.asOfMin) / 1440) : null }), grounding: [{ ref: caseId, kind: 'soil' }] };
  }
  const trs = state.transit.filter(t => t.to === 'WH-' + d && t.grade === grade && !t.seed), last = trs.length ? trs[trs.length - 1] : (state.transit.find(t => t.to === 'WH-' + d && t.grade === grade) || null);
  if (!last) return { kind: 'ANSWER', key: 'fa.receipt.none', params: base, grounding: [] };
  const rc = state.receipts[last.id];
  return { kind: 'ANSWER', key: rc ? 'fa.receipt.done' : 'fa.receipt.transit', params: Object.assign({}, base, { transitId: last.id, qtyT: last.qty, etaMin: last.etaMin, atMin: rc ? rc.atMin : null }), grounding: [{ ref: last.id, kind: 'transit' }].concat(rc ? [{ ref: rc.id, kind: 'receipt' }] : []) };
}

const api = { normalize, analyze, answer, parseQuantity };
g.URV = g.URV || {}; g.URV.nlu = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
