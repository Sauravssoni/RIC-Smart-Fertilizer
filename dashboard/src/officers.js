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
    level: ['Facility', 'सुविधा'], juris: { label: ['Sikar depot (WH-SIK)', 'सीकर डिपो (WH-SIK)'], district: D, warehouse: WH, dealer: null, farm: null },
    app: ['Warehouse Console', 'गोदाम कंसोल'], entry: ['Opens at approved dispatches, allocations waiting to go to dealers and stock by lot.', 'स्वीकृत प्रेषण, विक्रेताओं को जाने वाले आवंटन और लॉट-वार स्टॉक से खुलता है।'],
    nav: ['work', 'inbox', 'stock', 'activity'],
    cannot: [['Authorise allocations or approve transfers', 'आवंटन या स्थानांतरण स्वीकृत करना'], ['Act on any depot other than Sikar', 'सीकर के अलावा किसी डिपो पर कार्रवाई']] },
  dealer: { ref: 'SYN-SEAT-04', name: ['Harish Jangid', 'हरीश जांगिड़'], desig: ['Proprietor, Synthetic dealer SIK-1', 'संचालक, काल्पनिक विक्रेता SIK-1'], unit: ['Synthetic dealer SIK-1 (fictional shop)', 'काल्पनिक विक्रेता SIK-1 (काल्पनिक दुकान)'],
    level: ['Shop', 'दुकान'], juris: { label: ['Own shop only (DL-SIK-1)', 'केवल अपनी दुकान (DL-SIK-1)'], district: D, dealer: DEALER, farm: null },
    app: ['Dealer Counter', 'विक्रेता काउंटर'], entry: ['Opens at deliveries on the way to your shop, your traced shelf and farmer bookings.', 'आपकी दुकान को आ रही खेप, आपकी ट्रेस की गई शेल्फ और किसान बुकिंग से खुलता है।'],
    nav: ['work', 'inbox', 'stock'], hideCan: ['dispatch', 'receive', 'reconcile_count', 'set_offline', 'sync_queue'],
    cannot: [['See or act on another dealer’s shop', 'किसी अन्य विक्रेता की दुकान देखना या उस पर कार्रवाई'], ['Dispatch, receive or count warehouse stock: that is the warehouse seat’s work', 'गोदाम स्थानांतरण भेजना, प्राप्त करना या स्टॉक गिनना: यह गोदाम सीट का काम है'], ['Authorise allocations', 'आवंटन स्वीकृत करना'], ['Use the evaluator’s offline-device queue demonstration', 'मूल्यांकनकर्ता का ऑफ़लाइन-डिवाइस कतार प्रदर्शन']] },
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
const isDealerNode = (s, id) => !!(s.nodes && s.nodes[id] && s.nodes[id].type === 'dealer');
/** Every action the engine knows, with the parameter that names what it touches. The audit in tests/officers.test.cjs fails if a new action is added without a row here.
 *  rule = how a warehouse seat must relate to the depots it touches: party (origin or destination), dest, origin, node (the counted depot), or none. */
const ACTION_TARGETS = {
  recommend_plan: { key: 'planId' }, return_plan: { key: 'planId' }, approve_plan: { key: 'planId' }, reject_plan: { key: 'planId' }, revalidate_plan: { key: 'planId' },
  dispatch: { key: 'planId', rule: 'party' }, receive: { key: 'transitId', rule: 'dest' }, reconcile_count: { key: 'nodeId', rule: 'node' },
  set_offline: { key: null }, sync_queue: { key: null },
  hold_lot: { key: 'lotId' }, clear_lot: { key: 'lotId' }, hold_route: { key: 'from,to' }, clear_route: { key: 'from,to' },
  ack_anomaly: { key: 'anomId' }, request_refresh: { key: 'caseId' },
  allocate_dealer: { key: 'dealerId' }, dispatch_dealer: { key: 'allocId', rule: 'origin' }, close_allocation: { key: 'allocId', rule: 'origin' },
  receive_dealer: { key: 'dtId' }, reconcile_shelf: { key: 'dealerId' },
  book: { key: 'dealerId,farmerRef' }, collect: { key: 'bookingId' }, cancel_booking: { key: 'bookingId' }, farmer_ack: { key: 'transitId|planId' },
};
/** Which district, shop, holding and depots does an action touch? Looked up from the shared state, never trusted from the caller.
 *  origins/dests are the depots a transfer leaves and enters; node is a counted depot; unscoped is true when the record names no district. */
function targetOf(state, action, p) {
  p = p || {}; const s = state, t = { district: null, dealer: null, farm: null, origins: [], dests: [], node: null, unscoped: false };
  const lm = s.lm || { allocs: {}, dtransit: [], bookings: {} };
  if (p.districtId) t.district = p.districtId;
  if (p.planId && s.plans[p.planId]) { const pl = s.plans[p.planId]; t.district = pl.districtId; if (pl.dest) t.dests.push(pl.dest); (pl.legs || []).forEach(l => t.origins.push(l.from)); }
  if (p.transitId) { const x = s.transit.find(y => y.id === p.transitId); if (x) { t.district = (s.plans[x.planId] || {}).districtId || nodeDist(s, x.to); t.origins.push(x.from); t.dests.push(x.to); } }
  if (p.allocId && lm.allocs[p.allocId]) { const a = lm.allocs[p.allocId]; t.district = a.districtId; t.dealer = a.dealerId; if (a.wh) t.origins.push(a.wh); }
  if (p.dtId) { const x = lm.dtransit.find(y => y.id === p.dtId); if (x) { t.dealer = x.to; t.district = nodeDist(s, x.to); t.origins.push(x.from); } }
  if (p.dealerId) { t.dealer = p.dealerId; t.district = nodeDist(s, p.dealerId) || t.district; }
  if (p.nodeId && s.nodes[p.nodeId]) { t.district = nodeDist(s, p.nodeId); if (isDealerNode(s, p.nodeId)) t.dealer = p.nodeId; else t.node = p.nodeId; }
  if (p.bookingId && lm.bookings[p.bookingId]) { const b = lm.bookings[p.bookingId]; t.dealer = b.dealerId; t.farm = b.farmerRef; t.district = nodeDist(s, t.dealer) || t.district; }
  if (p.farmerRef) t.farm = p.farmerRef;
  if (p.caseId && s.cases[p.caseId]) t.district = s.cases[p.caseId].districtId;
  if (p.anomId) { const a = (s.anomalies || []).find(y => y.id === p.anomId); if (a) { t.district = a.districtId || nodeDist(s, a.params && a.params.nodeId) || null; t.unscoped = !t.district; } }
  if (p.from && p.to && (action === 'hold_route' || action === 'clear_route')) { t.origins.push(p.from); t.dests.push(p.to); }
  return t;
}
/** Actions this seat may take: the engine's table for the role, minus the legacy permissions the seat deliberately does not expose. */
function permitted(role) {
  const o = OFFICERS[role]; return Object.keys(E.ACTIONS).filter(a => E.ACTIONS[a].roles.includes(role) && !(o && (o.hideCan || []).includes(a)));
}
/** May the seat of `role` act here? { ok, why, target } with why one of NOT_FOR_SEAT, OUT_OF_DISTRICT, OUT_OF_DEPOT, OUT_OF_SHOP, OUT_OF_HOLDING. Role permission is the engine's job, not this one's. */
function scopeCheck(role, state, action, params) {
  const o = OFFICERS[role]; if (!o || role === 'all') return { ok: true, why: null };
  if ((o.hideCan || []).includes(action)) return { ok: false, why: 'NOT_FOR_SEAT', target: null };
  const j = o.juris, t = targetOf(state, action, params), no = (why, target) => ({ ok: false, why, target });
  /* A depot seat acts on transfers by the depots they touch (it may send stock to another district, and may not touch a transfer between other depots), so that rule replaces the district rule. */
  const rule = j.warehouse ? (ACTION_TARGETS[action] || {}).rule : null, touched = t.origins.length || t.dests.length || t.node || (rule === 'node' && t.dealer);
  if (rule && touched) {
    const W = j.warehouse, inO = t.origins.includes(W), inD = t.dests.includes(W), good = rule === 'party' ? inO || inD : rule === 'dest' ? inD : rule === 'origin' ? inO : t.node === W;
    return good ? { ok: true, why: null } : no('OUT_OF_DEPOT', rule === 'node' ? (t.node || t.dealer) : (rule === 'dest' ? t.dests[0] : t.origins[0] || t.dests[0]));
  }
  if (j.district && ((t.district && t.district !== j.district) || t.unscoped)) return no('OUT_OF_DISTRICT', t.district);
  if (j.dealer && ((t.dealer && t.dealer !== j.dealer) || t.node)) return no('OUT_OF_SHOP', t.dealer || t.node);
  if (j.farm && t.farm && t.farm !== j.farm) return no('OUT_OF_HOLDING', t.farm);
  return { ok: true, why: null };
}
/** The action a task's primary control performs, so the task list and the action guard can never disagree. */
const TASK_ACTION = { TRANSFER_RECOMMEND: ['recommend_plan', 'planId'], TRANSFER_APPROVE: ['approve_plan', 'planId'], DISPATCH: ['dispatch', 'planId'], RECEIPT: ['receive', 'transitId'],
  DEALER_DISPATCH: ['dispatch_dealer', 'allocId'], DEALER_RECEIPT: ['receive_dealer', 'dtId'], COUNT_RECONCILE: ['reconcile_count', 'nodeId'], SOIL_RETEST: ['request_refresh', 'caseId'] };
const bound_ = o => !!(o.juris.district || o.juris.warehouse || o.juris.dealer || o.juris.farm);
/** Tasks a seat should see: its own open tasks, limited to what it could actually act on. */
function taskInScope(role, state, task) {
  const o = OFFICERS[role]; if (!o || role === 'all' || !bound_(o)) return true;
  const m = TASK_ACTION[task.type], dep = o.juris.warehouse && m && (ACTION_TARGETS[m[0]] || {}).rule;
  if (!dep && task.districtId && o.juris.district && task.districtId !== o.juris.district) return false;
  if (!m) return true;
  const ref = m[1] === 'nodeId' ? String(task.refId).split(':')[0] : task.refId;
  return scopeCheck(role, state, m[0], { [m[1]]: ref }).ok;
}
/** Whose task is it? The owner role, plus: a depot stock-count reconciliation belongs to the warehouse seat (the engine kept it on the dealer role from an earlier build). */
function ownsTask(role, state, task) {
  if (task.ownerRole === role) return true;
  return role === 'warehouse' && task.type === 'COUNT_RECONCILE' && !isDealerNode(state, String(task.refId).split(':')[0]);
}
/** Open alerts a bound seat may see or acknowledge: those in its own district. */
function anomalyInScope(role, state, a) {
  const o = OFFICERS[role]; if (!o || role === 'all' || !o.juris.district) return true;
  const d = a.districtId || nodeDist(state, a.params && a.params.nodeId); return !!d && d === o.juris.district;
}

const fix1 = v => (Math.round(v * 10) / 10).toString(), t3 = v => (Math.round(v * 1000) / 1000).toString();
/** A few plain figures a seat reads first thing: recomputed from the shared state every time, never stored. */
function briefing(state, role, grade) {
  const s = state, gr = grade || 'DAP', lm = s.lm || { allocs: {}, dtransit: [], bookings: {} };
  const open = Object.values(s.tasks).filter(x => x.status === 'OPEN' && x.ownerRole === role && taskInScope(role, s, x));
  const n = (en, hi, v, sub) => ({ en, hi, v: String(v), sub: sub || null });
  const byType = ty => open.filter(x => x.type === ty).length;
  if (role === 'state') { const rows = E.districtRows(s, gr, 1); return [n('Critical districts', 'गंभीर जिले', rows.filter(r => r.risk === 'critical').length, gr), n('Awaiting your approval', 'आपकी स्वीकृति लंबित', byType('TRANSFER_APPROVE')), n('Lowest cover (days)', 'सबसे कम कवर (दिन)', fix1(Math.min(...rows.map(r => r.cover))), gr), n('Open tasks', 'खुले कार्य', open.length)]; }
  if (role === 'district') { const m = E.metrics(s, D, gr, 1); return [n('Sikar warehouse cover (days)', 'सीकर गोदाम कवर (दिन)', fix1(m.cover), m.risk), n('Sikar network cover (days)', 'सीकर नेटवर्क कवर (दिन)', fix1(m.netCover), 'warehouse + dealer shelves'), n('To recommend', 'अनुशंसा के लिए', byType('TRANSFER_RECOMMEND')), n('Allocations not yet sent', 'अभी न भेजे आवंटन', Object.values(lm.allocs).filter(a => a.districtId === D && (a.status === 'AUTHORISED' || a.status === 'PARTIAL')).length), n('Open tasks', 'खुले कार्य', open.length)]; }
  if (role === 'warehouse') { const m = E.metrics(s, D, gr, 1); return [n('On hand at WH-SIK (t)', 'WH-SIK में उपलब्ध (टन)', t3(E.onHand(s, WH, gr)), gr), n('Dispatches waiting', 'प्रेषण लंबित', byType('DISPATCH') + byType('DEALER_DISPATCH')), n('Receipts waiting', 'प्राप्ति लंबित', byType('RECEIPT')), n('Inbound (t)', 'आ रहा (टन)', t3(m.inbound))]; }
  if (role === 'dealer') return [n('Traced shelf (t)', 'ट्रेस की गई शेल्फ (टन)', t3(E.shelfOf(s, DEALER, gr)), gr), ...(E.shelfHeld(s, DEALER, gr) > 0 ? [n('On quality hold (t)', 'गुणवत्ता रोक पर (टन)', t3(E.shelfHeld(s, DEALER, gr)), gr)] : []), n('Deliveries to receive', 'प्राप्त करने योग्य खेप', lm.dtransit.filter(x => x.to === DEALER && x.state === 'IN_TRANSIT').length), n('Open bookings (t)', 'खुली बुकिंग (टन)', t3(E.bookedOpen(s, DEALER, gr))), n('Open tasks', 'खुले कार्य', open.length)];
  if (role === 'qc') return [n('Lots on hold', 'रोके गए लॉट', Object.values(s.lotStatus).filter(x => x.status === 'HELD').length), n('Flagged for review', 'समीक्षा के लिए चिह्नित', Object.values(s.lotStatus).filter(x => x.status === 'FLAGGED').length), n('Deliveries in transit', 'रास्ते में खेप', lm.dtransit.filter(x => x.state === 'IN_TRANSIT').length + s.transit.filter(x => x.state === 'IN_TRANSIT').length), n('Open tasks', 'खुले कार्य', open.length)];
  if (role === 'research') { const cs = Object.values(s.cases); return [n('Synthetic farms', 'काल्पनिक खेत', cs.length), n('Needing a soil retest', 'मृदा पुनः जाँच चाहिए', cs.filter(c => E.soilStatus(s, c) !== 'FRESH').length)]; }
  if (role === 'farmer') { const bs = Object.values(lm.bookings).filter(b => b.farmerRef === FARM); return [n('My open bookings', 'मेरी खुली बुकिंग', bs.filter(b => b.status === 'BOOKED').length), n('Collected', 'प्राप्त किए', bs.filter(b => b.status === 'COLLECTED').length)]; }
  return [];
}

const api = { OFFICERS, officerOf, isWorkSeat, ACTION_TARGETS, TASK_ACTION, permitted, targetOf, scopeCheck, taskInScope, ownsTask, anomalyInScope, briefing, DISTRICT: D, WAREHOUSE: WH, DEALER, FARM };
g.URV = g.URV || {}; g.URV.officers = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
