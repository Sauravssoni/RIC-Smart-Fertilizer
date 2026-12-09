/* Role workspaces, operations section. Each role gets its own information architecture here (different panels, different controls);
 * view-work.js renders this section first and keeps the earlier preview panels beneath it. All panels read the one shared state. */
(function (g) {
'use strict';
const URV = g.URV, E = URV.engine, U = URV.ui, P = URV.parts, LM = URV.lm, { h, nf0, badge, panel, table, tile } = U;
const local = { dealer: null, calc: { area: '1', n: '56', p: '34', k: '19' }, calcOut: null };
const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
const q3 = LM.q3;
const dist = ctx => { const s = ctx.state(); return s.districts[ctx.sel.district] ? ctx.sel.district : 'JAI'; };
const dname = (ctx, id) => P.distName(ctx, id);
const tasksOf = (ctx, type, n) => Object.values(ctx.state().tasks).filter(x => x.status === 'OPEN' && x.type === type && ctx.inScope(x)).slice(0, n || 3);
const distPick = ctx => { const s = ctx.state(); if (ctx.officer && ctx.officer.juris.district) return h('div', { class: 'row' }, U.field(ctx.t('fgw.level.district'), h('span', { class: 'ctx-lock', id: 'ws-district-lock', title: ctx.lang === 'hi' ? 'आपके अधिकार-क्षेत्र द्वारा तय' : 'Fixed by your assigned jurisdiction' }, '🔒 ' + (ctx.lang === 'hi' ? s.districts[ctx.officer.juris.district].hi : s.districts[ctx.officer.juris.district].name)))); return h('div', { class: 'row' }, U.field(ctx.t('fgw.level.district'), U.select('ws-district', Object.values(s.districts).map(x => [x.id, ctx.lang === 'hi' ? x.hi : x.name]), dist(ctx), v => ctx.setFilter('district', v)))); };;
const go = (ctx, r, label, id) => h('button', { class: 'btn sec', id, type: 'button', onclick: () => ctx.nav(r) }, label);
const sec = (ctx, key, en, hi) => ctx.lang === 'hi' ? hi : en;

/* STATE: approvals, protected reserves versus spendable surplus, inter-district plans. */
function state(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), gr = ctx.filters.grade || 'DAP', rows = E.districtRows(s, gr, 1), ap = tasksOf(ctx, 'TRANSFER_APPROVE', 3);
  const res = rows.map(r => { const w = E.whOf(r.districtId), reserveT = Math.round(E.dem(s, r.districtId, gr).mid / 14 * E.CONST.RESERVE_DAYS), spend = Math.max(0, Math.round(E.issuable(s, w, gr) - E.allocPending(s, w, gr) - reserveT)); return { r, reserveT, spend }; }).sort((a, b) => a.r.cover - b.r.cover);
  const plans = Object.values(s.plans).filter(p => !p.seed).slice(-8).reverse();
  return [
    panel(L('Waiting for my approval', 'मेरी स्वीकृति की प्रतीक्षा') + ' (' + ap.length + ')', ap.length ? ap.map(x => P.taskCard(ctx, x)) : h('p', { class: 'empty' }, L('Nothing waits for State approval. Approval needs a district recommendation first.', 'राज्य स्वीकृति के लिए कुछ लंबित नहीं। पहले जिले की अनुशंसा चाहिए।')), { id: 'ws-approve', class: 'wide' }),
    panel(L('Protected reserves and spendable surplus', 'सुरक्षित भंडार और खर्च योग्य अधिशेष'), h('div', {}, h('p', { class: 'hint' }, L('Reserve = ' + E.CONST.RESERVE_DAYS + ' days of forecast demand, computed from the shared forecast. A district can only give away stock above its reserve.', 'भंडार = पूर्वानुमान माँग के ' + E.CONST.RESERVE_DAYS + ' दिन, साझा पूर्वानुमान से गणना। जिला केवल भंडार से ऊपर का स्टॉक दे सकता है।')),
      table([{ label: ctx.t('col.district') }, { label: L('On hand t', 'उपलब्ध टन'), num: true }, { label: L('Reserve t', 'भंडार टन'), num: true }, { label: L('Spendable t', 'खर्च योग्य टन'), num: true }, { label: ctx.t('col.cover'), num: true }, { label: ctx.t('col.risk') }],
        res.slice(0, 12).map(x => h('tr', { 'data-reserve': x.r.districtId }, h('th', { scope: 'row' }, dname(ctx, x.r.districtId)), h('td', { class: 'num' }, nf0(x.r.stock)), h('td', { class: 'num' }, nf0(x.reserveT)), h('td', { class: 'num' }, nf0(x.spend)), h('td', { class: 'num' }, x.r.cover.toFixed(1)), h('td', {}, badge(ctx.t('risk.' + x.r.risk), x.r.risk === 'ok' ? 'ok' : x.r.risk === 'critical' ? 'bad' : 'warn')))))), { id: 'ws-reserve', class: 'wide' }),
    panel(L('Inter-district allocation plans', 'अंतर-जिला आवंटन योजनाएँ'), table([{ label: ctx.t('col.id') }, { label: ctx.t('col.district') }, { label: L('Tonnes', 'टन'), num: true }, { label: L('From', 'कहाँ से') }, { label: ctx.t('col.status') }],
      plans.map(p => h('tr', { 'data-plan': p.id }, h('th', { scope: 'row' }, p.id), h('td', {}, dname(ctx, p.districtId)), h('td', { class: 'num' }, nf0(p.qty)), h('td', {}, p.legs.map(l => P.nodeName(ctx, l.from)).join(', ') || '—'), h('td', {}, badge(ctx.t('plan.status.' + p.status))))), { empty: L('No plans yet. Plans appear when a district falls below target cover.', 'अभी कोई योजना नहीं। जिला लक्ष्य कवर से नीचे जाने पर योजनाएँ बनती हैं।') }),
      { id: 'ws-plans', class: 'wide' }),
    h('div', { class: 'row' }, go(ctx, 'map', L('Open the map', 'मानचित्र खोलें'), 'ws-go-map'), go(ctx, 'twin', L('Open the farm digital twin', 'खेत का डिजिटल ट्विन खोलें'), 'ws-go-twin'), go(ctx, 'live', L('Run the live replay', 'लाइव रीप्ले चलाएँ'), 'ws-go-live')),
  ];
}

/* DISTRICT: block coverage, dealer availability, allocation to dealers, soil exceptions. */
function district(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), d = dist(ctx), blocks = Object.values(s.blocks).filter(b => b.districtId === d);
  const cov = blocks.map(b => { const cs = Object.values(s.cases).filter(c => c.blockId === b.id), fresh = cs.filter(c => E.soilStatus(s, c) === 'FRESH').length; return { b, n: cs.length, fresh }; });
  const dealerIds = new Set(Object.values(s.nodes).filter(n => n.type === 'dealer' && n.districtId === d).map(n => n.id));
  return [distPick(ctx),
    LM.allocForm(ctx, d),
    panel(L('Dealer availability', 'विक्रेता उपलब्धता'), h('div', {}, h('p', { class: 'hint' }, L('Reported by dealer is the dealer’s own figure. Traced shelf is built only from receipts recorded in this system.', 'विक्रेता द्वारा बताया गया आँकड़ा विक्रेता का अपना है। ट्रेस की गई शेल्फ केवल इस प्रणाली में दर्ज प्राप्तियों से बनती है।')), LM.shelfTable(ctx, d)), { id: 'ws-dealers', class: 'wide' }),
    panel(L('Dealer allocations', 'विक्रेता आवंटन'), LM.allocTable(ctx, a => a.districtId === d), { id: 'ws-allocs', class: 'wide' }),
    panel(L('Deliveries to dealers', 'विक्रेताओं को खेप'), LM.deliveryTable(ctx, x => dealerIds.has(x.to)), { id: 'ws-dlv', class: 'wide' }),
    panel(L('Block and village coverage', 'खंड और गाँव कवरेज'), table([{ label: L('Block', 'खंड') }, { label: L('Authorised farm cases', 'अधिकृत खेत प्रकरण'), num: true }, { label: L('Fresh soil evidence', 'ताज़ा मृदा प्रमाण'), num: true }, { label: L('Coverage', 'कवरेज') }],
      cov.map(x => h('tr', { 'data-block': x.b.id }, h('th', { scope: 'row' }, ctx.lang === 'hi' ? x.b.hi : x.b.name), h('td', { class: 'num' }, x.n), h('td', { class: 'num' }, x.fresh), h('td', {}, x.n ? Math.round(100 * x.fresh / x.n) + '%' : '—'))), { empty: '—' }), { id: 'ws-blocks', class: 'wide' }),
    h('div', { class: 'row' }, go(ctx, 'graph', L('Open FarmGraph for this district', 'इस जिले का फार्मग्राफ खोलें'), 'ws-go-graph')),
  ];
}

/* WAREHOUSE: lots, movements both ways, approved dispatches, dealer dispatch queue. */
function warehouse(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), d = dist(ctx), w = E.whOf(d), gr = ctx.filters.grade || 'DAP';
  const lots = E.lotsAt(s, w, gr), inc = s.transit.filter(x => x.to === w && x.state === 'IN_TRANSIT'), out = s.transit.filter(x => x.from === w).slice(-5).reverse();
  return [distPick(ctx),
    h('div', { class: 'tiles' }, tile(L('On hand (' + gr + ')', 'उपलब्ध (' + gr + ')'), q3(E.onHand(s, w, gr)) + ' t'), tile(L('Releasable now', 'अभी देने योग्य'), q3(E.issuable(s, w, gr)) + ' t', L('excludes held lots', 'रोके लॉट छोड़कर')), tile(L('Promised to dealers', 'विक्रेताओं के लिए वचनबद्ध'), q3(E.allocPending(s, w, gr)) + ' t'), tile(L('Inbound', 'आ रहा'), inc.length)),
    panel(L('Dealer dispatch queue', 'विक्रेता प्रेषण कतार'), h('div', {}, h('p', { class: 'hint' }, L('Send all or part of an authorised allocation. If stock is short or a lot is on hold, only what is available leaves, and the rest stays open.', 'स्वीकृत आवंटन का पूरा या कुछ भाग भेजें। स्टॉक कम हो या लॉट रुका हो तो केवल उपलब्ध मात्रा जाती है, शेष खुला रहता है।')),
      LM.allocTable(ctx, a => a.wh === w && (a.status === 'AUTHORISED' || a.status === 'PARTIAL'), { limit: 8 })), { id: 'ws-dq', class: 'wide' }),
    panel(L('Stock by lot', 'लॉट के अनुसार स्टॉक'), table([{ label: ctx.t('col.lot') }, { label: L('Tonnes', 'टन'), num: true }, { label: ctx.t('col.status') }], lots.map(l => { const st = (s.lotStatus[l.id] || {}).status || 'AVAILABLE'; return h('tr', { 'data-wlot': l.id }, h('th', { scope: 'row' }, l.id), h('td', { class: 'num' }, q3(l.qty)), h('td', {}, badge(ctx.t('lot.' + st), st === 'HELD' ? 'bad' : 'ok'))); }), { empty: L('No stock of this grade.', 'इस ग्रेड का स्टॉक नहीं।') }), { id: 'ws-lots', class: 'wide' }),
    panel(L('Movements out to dealers', 'विक्रेताओं को जाने वाली खेप'), LM.deliveryTable(ctx, x => x.from === w, { limit: 6 }), { id: 'ws-out', class: 'wide' }),
    panel(L('Movements between warehouses', 'गोदामों के बीच खेप'), table([{ label: ctx.t('col.id') }, { label: L('From → to', 'कहाँ से → कहाँ') }, { label: L('Tonnes', 'टन'), num: true }, { label: ctx.t('col.status') }], inc.concat(out).map(x => h('tr', {}, h('th', { scope: 'row' }, x.id), h('td', {}, P.nodeName(ctx, x.from) + ' → ' + P.nodeName(ctx, x.to)), h('td', { class: 'num' }, nf0(x.qty)), h('td', {}, badge(x.state)))), { empty: '—' }), { id: 'ws-mv', class: 'wide' }),
  ];
}

/* DEALER: own shelf, incoming authorised deliveries, bookings, count, farmer enquiries. */
function dealer(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), d = dist(ctx), ds = Object.values(s.nodes).filter(n => n.type === 'dealer' && n.districtId === d && (!ctx.officer || !ctx.officer.juris.dealer || n.id === ctx.officer.juris.dealer)), me = ds.find(n => n.id === local.dealer) || ds[0];
  if (!me) return [distPick(ctx)];
  const gr = ctx.filters.grade || 'DAP', free = E.shelfSellable(s, me.id, gr), held = E.shelfHeld(s, me.id, gr), pick = h('div', { class: 'row' }, U.field(ctx.t('fgw.level.district'), U.select('ws-district', Object.values(s.districts).map(x => [x.id, ctx.lang === 'hi' ? x.hi : x.name]), d, v => { local.dealer = null; ctx.setFilter('district', v); })),
    U.field(L('My shop', 'मेरी दुकान'), U.select('ws-dealer', ds.map(n => [n.id, ctx.lang === 'hi' ? n.hi : n.name]), me.id, v => { local.dealer = v; ctx.render(); })));
  const sr = s.serviceRequests[d] || {};
  return [ctx.officer && ctx.officer.juris.dealer ? h('div', { class: 'row' }, distPick(ctx), U.field(L('My shop', 'मेरी दुकान'), h('span', { class: 'ctx-lock', id: 'ws-dealer-lock' }, '🔒 ' + (ctx.lang === 'hi' ? me.hi : me.name)))) : pick,
    h('div', { class: 'tiles' }, tile(L('Traced shelf', 'ट्रेस शेल्फ'), q3(E.shelfOf(s, me.id, gr)) + ' t', gr), tile(L('Booked by farmers', 'किसानों द्वारा बुक'), q3(E.bookedOpen(s, me.id, gr)) + ' t'), tile(L('Free to book', 'बुक योग्य'), q3(free) + ' t', Math.max(0, Math.floor(free / E.BAG_T + 1e-9)) + ' ' + L('bags', 'बोरियाँ')), held > 0 ? tile(L('On quality hold', 'गुणवत्ता रोक पर'), q3(held) + ' t', L('do not sell', 'बिक्री नहीं')) : null, tile(L('Reported (own figure)', 'बताया (अपना आँकड़ा)'), q3((s.dealerStock[me.id] || {})[gr] || 0) + ' t')),
    panel(L('Incoming authorised deliveries', 'आने वाली स्वीकृत खेप'), h('div', {}, h('p', { class: 'hint' }, L('Check the goods, then accept all, part or none. A short or damaged quantity needs a written reason and goes back to the warehouse.', 'माल जाँचें, फिर पूरा, कुछ या कुछ भी स्वीकार न करें। कम या खराब मात्रा का कारण लिखना ज़रूरी है और वह गोदाम को लौटती है।')), LM.deliveryTable(ctx, x => x.to === me.id, { limit: 8 })), { id: 'ws-in', class: 'wide' }),
    panel(L('Shelf count and reconciliation', 'शेल्फ गिनती और मिलान'), h('div', {}, h('p', { class: 'hint' }, L('Enter what you physically counted. The difference is recorded as an adjustment, never hidden. You cannot count below open bookings.', 'जो गिना वह दर्ज करें। अंतर समायोजन के रूप में दर्ज होता है, छिपता नहीं। खुली बुकिंग से कम नहीं गिन सकते।')), LM.shelfTable(ctx, d, { count: true })), { id: 'ws-count', class: 'wide' }),
    panel(L('Farmer bookings', 'किसान बुकिंग'), LM.bookingTable(ctx, b => b.dealerId === me.id), { id: 'ws-book', class: 'wide' }),
    panel(L('Farmer enquiries in this district', 'इस जिले में किसान पूछताछ'), h('p', {}, Object.entries(sr).map(([k, v]) => k + ': ' + v).join(' · ') || L('No enquiries recorded.', 'कोई पूछताछ दर्ज नहीं।')), { id: 'ws-enq' }),
  ];
}

/* QUALITY: inspection queue including lots in transit, evidence-gated decisions, audit history. */
function qc(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state();
  const moving = s.transit.filter(x => x.state === 'IN_TRANSIT').flatMap(x => x.lots.map(l => ({ lot: l.id, qty: l.qty, where: x.id + ' · ' + P.nodeName(ctx, x.from) + ' → ' + P.nodeName(ctx, x.to) })))
    .concat(((s.lm && s.lm.dtransit) || []).filter(x => x.state === 'IN_TRANSIT').flatMap(x => x.lots.map(l => ({ lot: l.id, qty: l.qty, where: x.id + ' · ' + P.nodeName(ctx, x.from) + ' → ' + P.nodeName(ctx, x.to) }))));
  const hist = s.audit.filter(a => ['hold_lot', 'clear_lot', 'hold_route', 'clear_route'].includes(a.action)).slice(-8).reverse();
  const reviews = tasksOf(ctx, 'QC_REVIEW', 4), held = Object.entries(s.lotStatus).filter(([, x]) => x.status === 'HELD');
  return [h('div', { class: 'tiles' }, tile(L('Lots on hold', 'रोके गए लॉट'), held.length), tile(L('Lots in transit', 'रास्ते में लॉट'), moving.length), tile(L('Routes on hold', 'रोके गए मार्ग'), Object.keys(s.routeHolds).length)),
    panel(L('Inspection queue', 'निरीक्षण कतार') + ' (' + reviews.length + ')', reviews.length ? reviews.map(x => P.taskCard(ctx, x)) : h('p', { class: 'empty' }, L('No lab flags are waiting. Flags appear when a sample result is received.', 'कोई प्रयोगशाला चिह्न लंबित नहीं। नमूना परिणाम मिलने पर चिह्न दिखते हैं।')), { id: 'ws-qq', class: 'wide' }),
    panel(L('Lots in transit', 'रास्ते में लॉट'), h('div', {}, h('p', { class: 'hint' }, L('A hold on a lot stops its receipt at the destination. The same hold follows the goods onto a dealer shelf: they stay in the dealer’s count but cannot be booked or collected until QC clears the lot.', 'लॉट पर रोक से गंतव्य पर उसकी प्राप्ति रुकती है। वही रोक माल के साथ विक्रेता की शेल्फ तक जाती है: माल विक्रेता की गिनती में रहता है, पर QC के लॉट साफ़ करने तक बुक या प्राप्त नहीं हो सकता।')),
      h('div', { class: 'row' }, U.field(L('Reason or review note (min 3 characters)', 'कारण या समीक्षा-टिप्पणी (कम से कम 3 अक्षर)'), h('input', { id: 'ws-qreason', type: 'text', maxlength: 200, autocomplete: 'off' })), U.field(L('Sample reference (needed to clear)', 'नमूना संदर्भ (रोक हटाने के लिए ज़रूरी)'), h('input', { id: 'ws-qsample', type: 'text', maxlength: 60, autocomplete: 'off' }))),
      table([{ label: ctx.t('col.lot') }, { label: L('Movement', 'खेप') }, { label: L('Tonnes', 'टन'), num: true }, { label: ctx.t('col.status') }, { label: ctx.t('col.actions') }], moving.map(x => { const st = (s.lotStatus[x.lot] || {}).status || 'AVAILABLE'; return h('tr', { 'data-tlot': x.lot }, h('th', { scope: 'row' }, x.lot), h('td', {}, x.where), h('td', { class: 'num' }, q3(x.qty)), h('td', {}, badge(ctx.t('lot.' + st), st === 'HELD' ? 'bad' : 'ok')), h('td', {}, st === 'HELD' ? h('button', { class: 'btn sec', type: 'button', 'data-do': 'clear_lot', 'data-lot-id': x.lot, onclick: () => ctx.act('clear_lot', { lotId: x.lot, note: val('ws-qreason'), sampleRef: val('ws-qsample') }) }, ctx.t('act.clear_lot')) : h('button', { class: 'btn sec', type: 'button', 'data-do': 'hold_lot', 'data-lot-id': x.lot, onclick: () => ctx.act('hold_lot', { lotId: x.lot, reason: val('ws-qreason') }) }, ctx.t('act.hold_lot')))); }), { empty: L('Nothing is in transit.', 'कुछ भी रास्ते में नहीं।') })), { id: 'ws-tl', class: 'wide' }),
    panel(L('Audit history of quality decisions', 'गुणवत्ता निर्णयों का ऑडिट इतिहास'), table([{ label: '#' }, { label: L('Time', 'समय') }, { label: L('Decision', 'निर्णय') }, { label: L('Outcome', 'परिणाम') }], hist.map(a => h('tr', {}, h('th', { scope: 'row' }, a.n), h('td', {}, fmtM(ctx, a.atMin)), h('td', {}, ctx.t('act.' + a.action)), h('td', {}, a.outcome))), { empty: L('No quality decisions recorded yet.', 'अभी कोई गुणवत्ता निर्णय दर्ज नहीं।') }), { id: 'ws-qh', class: 'wide' })];
}
const fmtM = (ctx, m) => (m == null ? '—' : U.fmtMin(m, ctx.lang));

/* AGRONOMIST / RESEARCH: soil evidence, requirement per case, calculator with validation and uncertainty. All read only. */
function research(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), cases = Object.values(s.cases), c = s.cases[ctx.sel.caseId] || cases[0], nu = E.nutrient(s, c);
  const run = () => { const v = ['area', 'n', 'p', 'k'].map(k => val('ws-c-' + k)); local.calc = { area: v[0], n: v[1], p: v[2], k: v[3] }; local.calcOut = URV.legacy.blend(Number(v[0]), Number(v[1]), Number(v[2]), Number(v[3]), false); local.calcOut.in = local.calc; ctx.render(); };
  const f = (k, label) => U.field(label, h('input', { id: 'ws-c-' + k, type: 'number', step: 'any', inputmode: 'decimal', value: local.calc[k] }));
  const o = local.calcOut;
  const days = c.soil ? Math.round((s.simMin - c.soil.asOfMin) / 1440) : null;
  return [
    panel(L('Soil evidence and requirement for one farm case', 'एक खेत प्रकरण का मृदा प्रमाण और आवश्यकता'), h('div', {}, h('div', { class: 'row' }, U.field(L('Farm case', 'खेत प्रकरण'), U.select('ws-case', cases.map(x => [x.id, x.id + ' · ' + (ctx.lang === 'hi' ? x.cropHi : x.crop)]), c.id, v => ctx.select('caseId', v)))),
      h('p', { class: 'meta', id: 'ws-case-meta' }, (ctx.lang === 'hi' ? c.cropHi : c.crop) + ' · ' + c.areaHa + ' ha · ' + L('soil record ', 'मृदा रिकॉर्ड ') + (c.soil ? c.soil.sampleId + ' · ' + days + ' ' + L('days old', 'दिन पुराना') : L('none', 'नहीं')) + ' · ' + ctx.t('soil.' + nu.status)),
      nu.ok ? table([{ label: L('Nutrient', 'पोषक') }, { label: 'kg/ha', num: true }], [['DAP', nu.dap], ['Urea', nu.urea], ['MOP', nu.mop]].map(x => h('tr', {}, h('th', { scope: 'row' }, x[0]), h('td', { class: 'num' }, String(x[1])))), { caption: 'Fertilizer per hectare' })
        : h('p', { class: 'status warn', role: 'status' }, L('No recommendation: ', 'कोई अनुशंसा नहीं: ') + nu.why),
      h('p', { class: 'hint' }, L('Uncertainty: soil older than 180 days is treated as stale, and a stale or missing record abstains instead of guessing. Targets are synthetic and not approved agronomic rules.', 'अनिश्चितता: 180 दिन से पुरानी मृदा को पुराना माना जाता है और पुराना या अनुपलब्ध रिकॉर्ड अनुमान लगाने के बजाय संयम रखता है। लक्ष्य काल्पनिक हैं, स्वीकृत कृषि नियम नहीं।'))), { id: 'ws-case-p', class: 'wide' }),
    panel(L('Nutrient calculator (synthetic input)', 'पोषक कैलकुलेटर (काल्पनिक इनपुट)'), h('div', {}, h('div', { class: 'row' }, f('area', L('Area (ha, up to 100)', 'क्षेत्रफल (हे., 100 तक)')), f('n', 'N kg/ha'), f('p', 'P₂O₅ kg/ha'), f('k', 'K₂O kg/ha')),
      h('button', { class: 'btn', id: 'ws-calc', type: 'button', onclick: run }, L('Calculate', 'गणना करें')),
      o ? (o.ok ? h('p', { class: 'status ok', id: 'ws-calc-out', role: 'status' }, 'DAP ' + o.dap + ' · Urea ' + o.urea + ' · MOP ' + o.mop + ' kg/ha ' + L('(rule: DAP = P₂O₅ ÷ 0.46, Urea covers the rest of N)', '(नियम: DAP = P₂O₅ ÷ 0.46, शेष N यूरिया से)')) : h('p', { class: 'status warn', id: 'ws-calc-out', role: 'status' }, o.why)) : null,
      h('p', { class: 'hint' }, L('Simple deterministic arithmetic with input validation. It is a reference calculation, not a recommendation to any farmer, and no approved State rule table is connected.', 'सरल नियतात्मक गणित और इनपुट जाँच। यह संदर्भ गणना है, किसी किसान को सलाह नहीं, और कोई स्वीकृत राज्य नियम-तालिका जुड़ी नहीं है।'))), { id: 'ws-calc-p', class: 'wide' }),
    h('div', { class: 'row' }, go(ctx, 'rails', L('Open the eight rails', 'आठ रेल खोलें'), 'ws-go-rails'), go(ctx, 'models', L('Models and governance', 'मॉडल और शासन'), 'ws-go-models')),
  ];
}

/* EVALUATOR: read-only overview and the optional isolated demonstration. */
function all(ctx) {
  const L = (en, hi) => sec(ctx, 0, en, hi), s = ctx.state(), lm = s.lm, gr = ctx.filters.grade || 'DAP', rows = E.districtRows(s, gr, 1), crit = rows.filter(r => r.risk === 'critical').length;
  const open = Object.values(s.tasks).filter(x => x.status === 'OPEN').length, tr = lm.dtransit.filter(x => x.state === 'IN_TRANSIT').length, bk = Object.values(lm.bookings).filter(b => b.status === 'BOOKED').length;
  return [h('div', { class: 'tiles' }, tile(L('Critical districts', 'गंभीर जिले'), crit, gr), tile(L('Open tasks (all roles)', 'खुले कार्य (सभी भूमिकाएँ)'), open), tile(L('Deliveries to dealers on the road', 'रास्ते में विक्रेता खेप'), tr), tile(L('Open farmer bookings', 'खुली किसान बुकिंग'), bk)),
    panel(L('Read-only evaluator view', 'केवल-देखने वाला मूल्यांकन दृश्य'), h('div', {}, h('p', {}, L('You can see every workspace and every record, but this role cannot change any of them. To try the operations yourself, pick a role below, or run the isolated demonstration that leaves the shared scenario untouched.', 'आप हर कार्यक्षेत्र और रिकॉर्ड देख सकते हैं, पर यह भूमिका कुछ बदल नहीं सकती। स्वयं संचालन आज़माने के लिए नीचे कोई भूमिका चुनें, या अलग प्रदर्शन चलाएँ जो साझा परिदृश्य को नहीं छूता।')),
      h('div', { class: 'row' }, go(ctx, 'access', L('Choose a persona', 'पात्र चुनें'), 'ws-go-access'), go(ctx, 'live', L('Open the live replay', 'लाइव रीप्ले खोलें'), 'ws-go-live2'), h('button', { class: 'btn', id: 'ws-day', type: 'button', onclick: () => URV.day && URV.day.start(ctx) }, L('Start the guided working day', 'कार्य-दिवस मार्गदर्शन शुरू करें')))), { id: 'ws-ev', class: 'wide' })];
}

g.URV.workX = { state, district, warehouse, dealer, qc, research, all };
})(typeof globalThis !== 'undefined' ? globalThis : this);
