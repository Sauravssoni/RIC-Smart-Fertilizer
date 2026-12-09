/* Fictional officer identities, assigned jurisdictions and the rules that follow from them, for the RajSSO Integration Sandbox.
 * Everything here is SYNTHETIC: the names, units and reference numbers belong to no real person or office. A jurisdiction is applied
 * in the interface layer (what a seat may see and act on); the engine's own permission table still decides what a ROLE may do.
 * Pure data and pure functions, no DOM, so Node tests and the browser share one implementation. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const E = nodeReq ? require('./engine.js') : g.URV.engine;
const D = 'SIK', WH = 'WH-SIK', DEALER = 'DL-SIK-1', FARM = 'CASE-SIK-001';

/* One officer per persona role. Pairs are [English, Hindi]. juris.* are the identifiers the seat is bound to (null = not bound). */
const OFFICERS = {
  state: { ref: 'SYN-SEAT-01', name: ['Kavita Mehra', 'कविता मेहरा'], desig: ['Additional Director, Fertilizer Monitoring Cell', 'अतिरिक्त निदेशक, उर्वरक निगरानी प्रकोष्ठ'], unit: ['State Fertilizer Monitoring Cell (fictional unit)', 'राज्य उर्वरक निगरानी प्रकोष्ठ (काल्पनिक इकाई)'],
    level: ['State', 'राज्य'], juris: { label: ['Rajasthan, all twelve synthetic districts', 'राजस्थान, सभी बारह काल्पनिक जिले'], district: null, dealer: null, farm: null },
    app: ['State Operations Desk', 'राज्य संचालन डेस्क'], entry: ['Opens at your approvals and the districts with the least stock cover.', 'आपकी स्वीकृतियों और सबसे कम स्टॉक कवर वाले जिलों से खुलता है।'],
    nav: ['work', 'command', 'map', 'twin', 'graph', 'stock', 'inbox', 'activity', 'sources'],
    cannot: [['Dispatch, receive or count stock', 'स्टॉक भेजना, प्राप्त करना या गिनना'], ['Place quality holds', 'गुणवत्ता रोक लगाना']] },
  district: { ref: 'SYN-SEAT-02', name: ['Rajendra Saini', 'राजेन्द्र सैनी'], desig: ['Deputy Director, Agriculture, Sikar', 'उप निदेशक, कृषि, सीकर'], unit: ['Sikar district office (fictional unit)', 'सीकर जिला कार्यालय (काल्पनिक इकाई)'],
    level: ['District', 'जिला'], juris: { label: ['Sikar district only', 'केवल सीकर जिला'], district: D, dealer: null, farm: null },
    app: ['District Operations Desk', 'जिला संचालन डेस्क'], entry: ['Opens at Sikar’s stock cover, your recommendations and dealer allocations.', 'सीकर के स्टॉक कवर, आपकी अनुशंसाओं और विक्रेता आवंटन से खुलता है।'],
    nav: ['work', 'inbox', 'stock', 'map', 'twin', 'activity'],
    cannot: [['Approve transfers (State only)', 'स्थानांतरण स्वीकृत करना (केवल राज्य)'], ['Act on any district other than Sikar', 'सीकर के अलावा किसी जिले पर कार्रवाई']] },
  warehouse: { ref: 'SYN-SEAT-03', name: ['Sunita Yadav', 'सुनीता यादव'], desig: ['Warehouse Manager, Sikar district depot', 'गोदाम प्रबंधक, सीकर जिला डिपो'], unit: ['Synthetic warehouse SIK-1', 'काल्पनिक गोदाम SIK-1'],
    level: ['Facility', 'सुविधा'], juris: { label: ['Sikar depot (WH-SIK)', 'सीकर डिपो (WH-SIK)'], district: D, dealer: null, farm: null },
    app: ['Warehouse Console', 'गोदाम कंसोल'], entry: ['Opens at approved dispatches, allocations waiting to go to dealers and stock by lot.', 'स्वीकृत प्रेषण, विक्रेताओं को जाने वाले आवंटन और लॉट-वार स्टॉक से खुलता है।'],
    nav: ['work', 'inbox', 'stock', 'activity'],
    cannot: [['Authorise allocations or approve transfers', 'आवंटन या स्थानांतरण स्वीकृत करना'], ['Act on any depot other than Sikar', 'सीकर के अलावा किसी डिपो पर कार्रवाई']] },
  dealer: { ref: 'SYN-SEAT-04', name: ['Harish Jangid', 'हरीश जांगिड़'], desig: ['Proprietor, Synthetic dealer SIK-1', 'संचालक, काल्पनिक विक्रेता SIK-1'], unit: ['Synthetic dealer SIK-1 (fictional shop)', 'काल्पनिक विक्रेता SIK-1 (काल्पनिक दुकान)'],
    level: ['Shop', 'दुकान'], juris: { label: ['Own shop only (DL-SIK-1)', 'केवल अपनी दुकान (DL-SIK-1)'], district: D, dealer: DEALER, farm: null },
    app: ['Dealer Counter', 'विक्रेता काउंटर'], entry: ['Opens at deliveries on the way to your shop, your traced shelf and farmer bookings.', 'आपकी दुकान को आ रही खेप, आपकी ट्रेस की गई शेल्फ और किसान बुकिंग से खुलता है।'],
    nav: ['work', 'inbox', 'stock'], hideCan: ['dispatch', 'receive'],
    cannot: [['See or act on another dealer’s shop', 'किसी अन्य विक्रेता की दुकान देखना या उस पर कार्रवाई'], ['Dispatch or receive warehouse transfers: that is the warehouse seat’s work', 'गोदाम स्थानांतरण भेजना या प्राप्त करना: यह गोदाम सीट का काम है'], ['Authorise allocations', 'आवंटन स्वीकृत करना']] },
  qc: { ref: 'SYN-SEAT-05', name: ['Neha Bhatt', 'नेहा भट्ट'], desig: ['Quality Control Officer, State fertilizer laboratory', 'गुणवत्ता नियंत्रण अधिकारी, राज्य उर्वरक प्रयोगशाला'], unit: ['State fertilizer laboratory (fictional unit)', 'राज्य उर्वरक प्रयोगशाला (काल्पनिक इकाई)'],
    level: ['State', 'राज्य'], juris: { label: ['Rajasthan, every lot and corridor', 'राजस्थान, हर लॉट और मार्ग'], district: null, dealer: null, farm: null },
    app: ['Quality Control Desk', 'गुणवत्ता नियंत्रण डेस्क'], entry: ['Opens at flagged lots, lots in transit and your audit history.', 'चिह्नित लॉट, रास्ते के लॉट और आपके ऑडिट इतिहास से खुलता है।'],
    nav: ['work', 'inbox', 'stock', 'activity'],
    cannot: [['Move, dispatch or approve stock', 'स्टॉक हटाना, भेजना या स्वीकृत करना'], ['Clear a hold without a review note and sample reference', 'समीक्षा-टिप्पणी और नमूना संदर्भ के बिना रोक हटाना']] },
  research: { ref: 'SYN-SEAT-06', name: ['Anil Verma', 'अनिल वर्मा'], desig: ['Senior Agronomist, soil and nutrient research', 'वरिष्ठ कृषि वैज्ञानिक, मृदा एवं पोषक अनुसंधान'], unit: ['Soil and nutrient research cell (fictional unit)', 'मृदा एवं पोषक अनुसंधान प्रकोष्ठ (काल्पनिक इकाई)'],
    level: ['State', 'राज्य'], juris: { label: ['Rajasthan, read only', 'राजस्थान, केवल देखना'], district: null, dealer: null, farm: null },
    app: ['Agronomy Workbench', 'कृषि विज्ञान कार्यपटल'], entry: ['Opens at soil evidence and the nutrient requirement calculator.', 'मृदा साक्ष्य और पोषक आवश्यकता कैलकुलेटर से खुलता है।'],
    nav: ['work', 'twin', 'graph', 'models'],
    cannot: [['Any operational action: this seat is read only', 'कोई भी संचालन कार्रवाई: यह सीट केवल देखने की है']] },
  farmer: { ref: 'SYN-SEAT-07', name: ['Ramkishan Gurjar', 'रामकिशन गुर्जर'], desig: ['Farmer, synthetic holding CASE-SIK-001', 'किसान, काल्पनिक जोत CASE-SIK-001'], unit: ['Synthetic village SIK-1 (fictional place)', 'काल्पनिक गाँव SIK-1 (काल्पनिक स्थान)'],
    level: ['Holding', 'जोत'], juris: { label: ['Own holding only (CASE-SIK-001)', 'केवल अपनी जोत (CASE-SIK-001)'], district: D, dealer: null, farm: FARM },
    app: ['Kisan Seva', 'किसान सेवा'], entry: ['Opens in Hindi at what your dealers really have on the shelf and your bookings.', 'हिंदी में खुलता है: आपके विक्रेताओं की शेल्फ पर वास्तव में क्या है और आपकी बुकिंग।'],
    nav: ['farmer'],
    cannot: [['Book for another farmer', 'किसी अन्य किसान के लिए बुकिंग'], ['See any operational workspace', 'कोई संचालन कार्यक्षेत्र देखना']] },
  all: { ref: 'SYN-SEAT-08', name: ['Evaluator seat 01', 'मूल्यांकनकर्ता सीट 01'], desig: ['Independent Evaluator, read only', 'स्वतंत्र मूल्यांकनकर्ता, केवल देखना'], unit: ['Evaluation panel (no real person implied)', 'मूल्यांकन पैनल (किसी वास्तविक व्यक्ति का संकेत नहीं)'],
    level: ['Everything', 'सब कुछ'], juris: { label: ['Every workspace, read only', 'हर कार्यक्षेत्र, केवल देखना'], district: null, dealer: null, farm: null },
    app: ['Evaluator overview', 'मूल्यांकनकर्ता अवलोकन'], entry: ['Opens at the command centre. The optional operational demonstration is isolated from the shared scenario.', 'कमान केंद्र से खुलता है। वैकल्पिक संचालन प्रदर्शन साझा परिदृश्य से अलग रहता है।'],
    nav: null,
    cannot: [['Change anything: every control is read only', 'कुछ भी बदलना: हर नियंत्रण केवल देखने का है']] },
};
const officerOf = role => OFFICERS[role] || null;
/** Seats that work in a bound, day-to-day workspace (everything except the read-only evaluator). */
const isWorkSeat = role => !!OFFICERS[role] && role !== 'all';

const nodeDist = (s, id) => (s.nodes && s.nodes[id] ? s.nodes[id].districtId : null);
/** Which district, shop or holding does an action touch? Looked up from the shared state, never trusted from the caller. */
function targetOf(state, action, p) {
  p = p || {}; const t = { district: null, dealer: null, farm: null }, s = state;
  if (p.districtId) t.district = p.districtId;
  if (p.planId && s.plans[p.planId]) t.district = s.plans[p.planId].districtId;
  if (p.transitId) { const x = s.transit.find(y => y.id === p.transitId); if (x) t.district = (s.plans[x.planId] || {}).districtId || nodeDist(s, x.to); }
  const lm = s.lm || { allocs: {}, dtransit: [], bookings: {} };
  if (p.allocId && lm.allocs[p.allocId]) { t.district = lm.allocs[p.allocId].districtId; t.dealer = lm.allocs[p.allocId].dealerId; }
  if (p.dtId) { const x = lm.dtransit.find(y => y.id === p.dtId); if (x) { t.dealer = x.to; t.district = nodeDist(s, x.to); } }
  if (p.dealerId) { t.dealer = p.dealerId; t.district = nodeDist(s, p.dealerId) || t.district; }
  if (p.bookingId && lm.bookings[p.bookingId]) { t.dealer = lm.bookings[p.bookingId].dealerId; t.farm = lm.bookings[p.bookingId].farmerRef; t.district = nodeDist(s, t.dealer) || t.district; }
  if (p.farmerRef) t.farm = p.farmerRef;
  if (p.caseId && s.cases[p.caseId]) t.district = s.cases[p.caseId].districtId;
  return t;
}
/** May the seat of `role` act here? { ok, why } with why one of OUT_OF_DISTRICT, OUT_OF_SHOP, OUT_OF_HOLDING. Role permission is the engine's job, not this one's. */
function scopeCheck(role, state, action, params) {
  const o = OFFICERS[role]; if (!o || role === 'all') return { ok: true, why: null };
  const j = o.juris, t = targetOf(state, action, params);
  if (j.district && t.district && t.district !== j.district) return { ok: false, why: 'OUT_OF_DISTRICT', target: t.district };
  if (j.dealer && t.dealer && t.dealer !== j.dealer) return { ok: false, why: 'OUT_OF_SHOP', target: t.dealer };
  if (j.farm && t.farm && t.farm !== j.farm) return { ok: false, why: 'OUT_OF_HOLDING', target: t.farm };
  return { ok: true, why: null };
}
/** Tasks a seat should see: its own open tasks, limited to the district, shop or holding it is bound to. */
function taskInScope(role, state, task) {
  const o = OFFICERS[role]; if (!o || role === 'all' || !o.juris.district) return true;
  const lm = state.lm || { allocs: {}, dtransit: [] }; let d = task.districtId;
  if (!d && task.type === 'DEALER_RECEIPT') { const x = lm.dtransit.find(y => y.id === task.refId); d = x ? nodeDist(state, x.to) : null; }
  if (!d && task.type === 'DEALER_DISPATCH') { const a = lm.allocs[task.refId]; d = a ? a.districtId : null; }
  if (d && d !== o.juris.district) return false;
  if (o.juris.dealer && task.type === 'DEALER_RECEIPT') { const x = lm.dtransit.find(y => y.id === task.refId); if (x && x.to !== o.juris.dealer) return false; }
  return true;
}

const fix1 = v => (Math.round(v * 10) / 10).toString(), t3 = v => (Math.round(v * 1000) / 1000).toString();
/** A few plain figures a seat reads first thing: recomputed from the shared state every time, never stored. */
function briefing(state, role, grade) {
  const s = state, gr = grade || 'DAP', lm = s.lm || { allocs: {}, dtransit: [], bookings: {} };
  const open = Object.values(s.tasks).filter(x => x.status === 'OPEN' && x.ownerRole === role && taskInScope(role, s, x));
  const n = (en, hi, v, sub) => ({ en, hi, v: String(v), sub: sub || null });
  const byType = ty => open.filter(x => x.type === ty).length;
  if (role === 'state') { const rows = E.districtRows(s, gr, 1); return [n('Critical districts', 'गंभीर जिले', rows.filter(r => r.risk === 'critical').length, gr), n('Awaiting your approval', 'आपकी स्वीकृति लंबित', byType('TRANSFER_APPROVE')), n('Lowest cover (days)', 'सबसे कम कवर (दिन)', fix1(Math.min(...rows.map(r => r.cover))), gr), n('Open tasks', 'खुले कार्य', open.length)]; }
  if (role === 'district') { const m = E.metrics(s, D, gr, 1); return [n('Sikar cover (days)', 'सीकर कवर (दिन)', fix1(m.cover), m.risk), n('To recommend', 'अनुशंसा के लिए', byType('TRANSFER_RECOMMEND')), n('Allocations not yet sent', 'अभी न भेजे आवंटन', Object.values(lm.allocs).filter(a => a.districtId === D && (a.status === 'AUTHORISED' || a.status === 'PARTIAL')).length), n('Open tasks', 'खुले कार्य', open.length)]; }
  if (role === 'warehouse') { const m = E.metrics(s, D, gr, 1); return [n('On hand at WH-SIK (t)', 'WH-SIK में उपलब्ध (टन)', t3(E.onHand(s, WH, gr)), gr), n('Dispatches waiting', 'प्रेषण लंबित', byType('DISPATCH') + byType('DEALER_DISPATCH')), n('Receipts waiting', 'प्राप्ति लंबित', byType('RECEIPT')), n('Inbound (t)', 'आ रहा (टन)', t3(m.inbound))]; }
  if (role === 'dealer') return [n('Traced shelf (t)', 'ट्रेस की गई शेल्फ (टन)', t3(E.shelfOf(s, DEALER, gr)), gr), n('Deliveries to receive', 'प्राप्त करने योग्य खेप', lm.dtransit.filter(x => x.to === DEALER && x.state === 'IN_TRANSIT').length), n('Open bookings (t)', 'खुली बुकिंग (टन)', t3(E.bookedOpen(s, DEALER, gr))), n('Open tasks', 'खुले कार्य', open.length)];
  if (role === 'qc') return [n('Lots on hold', 'रोके गए लॉट', Object.values(s.lotStatus).filter(x => x.status === 'HELD').length), n('Flagged for review', 'समीक्षा के लिए चिह्नित', Object.values(s.lotStatus).filter(x => x.status === 'FLAGGED').length), n('Deliveries in transit', 'रास्ते में खेप', lm.dtransit.filter(x => x.state === 'IN_TRANSIT').length + s.transit.filter(x => x.state === 'IN_TRANSIT').length), n('Open tasks', 'खुले कार्य', open.length)];
  if (role === 'research') { const cs = Object.values(s.cases); return [n('Synthetic farms', 'काल्पनिक खेत', cs.length), n('Needing a soil retest', 'मृदा पुनः जाँच चाहिए', cs.filter(c => E.soilStatus(s, c) !== 'FRESH').length)]; }
  if (role === 'farmer') { const bs = Object.values(lm.bookings).filter(b => b.farmerRef === FARM); return [n('My open bookings', 'मेरी खुली बुकिंग', bs.filter(b => b.status === 'BOOKED').length), n('Collected', 'प्राप्त किए', bs.filter(b => b.status === 'COLLECTED').length)]; }
  return [];
}

const api = { OFFICERS, officerOf, isWorkSeat, targetOf, scopeCheck, taskInScope, briefing, DISTRICT: D, WAREHOUSE: WH, DEALER, FARM };
g.URV = g.URV || {}; g.URV.officers = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
