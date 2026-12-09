/* Live operational replay script: one synthetic working chain, from an incoming sales report to a farmer collecting fertilizer.
 * Pure data and engine calls (no DOM), so it runs identically in Node tests and in the browser.
 * Every step is a REAL engine event. Steps taken on behalf of a person are dispatched with scripted:true, so the audit trail and the
 * witness mark them as simulated decisions. Nothing here is a live feed, a real approval or a real farmer. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const E = nodeReq ? require('./engine.js') : g.URV.engine;
const A = nodeReq ? require('./adapters.js') : g.URV.adapters;
const D = 'SIK', GR = 'DAP', WH = 'WH-SIK', DEALER = 'DL-SIK-1', FARM = 'CASE-SIK-001', ALLOC_T = 20, BAGS = 2;

/** The numbers the replay watches. Recomputed from state before and after every step, never stored. */
function snap(s) {
  const m = E.metrics(s, D, GR, 1), f = E.dem(s, D, GR);
  return { simMin: s.simMin, demandT: Math.round(f.mid), coverDays: Math.round(m.cover * 10) / 10, risk: m.risk, warehouseT: Math.round(E.onHand(s, WH, GR) * 1000) / 1000, inboundT: Math.round(m.inbound * 1000) / 1000,
    shelfT: E.shelfOf(s, DEALER, GR), bookedT: E.bookedOpen(s, DEALER, GR), freeBags: Math.max(0, Math.floor(E.shelfFree(s, DEALER, GR) / E.BAG_T + 1e-9)), collectedT: (s.lm && s.lm.collected[GR]) || 0,
    openTasks: Object.values(s.tasks).filter(t => t.status === 'OPEN').length };
}
const planOf = s => Object.values(s.plans).filter(p => p.districtId === D && p.grade === GR && !p.seed && p.status !== 'SUPERSEDED' && p.status !== 'REJECTED').pop();
const lastAudit = h => h.state().audit[h.state().audit.length - 1];
function act(h, role, action, params) {
  h.dispatch({ type: 'ACTION', role, action, params, scripted: true }); const a = lastAudit(h);
  return { ok: !!a && a.outcome === 'ACCEPTED', note: a ? a.reason : 'NO_AUDIT', result: a && a.result };
}
function clock(h, minutes) { h.dispatch({ type: 'CLOCK', minutes, role: 'all', scenario: { id: 'live', run: 1, step: 0 } }); return { ok: true, note: 'OK' }; }
function envelope(h, n, sourceId, kind, payload, ageMin) {
  const now = h.state().simMin; h.dispatch({ type: 'ENVELOPE', scenario: { id: 'live', run: 1, step: n }, envelope: A.makeEnvelope({ id: 'ENV-LIVE-' + n, sourceId, kind, payload, asOfMin: now - ageMin, replay: 'live' }) });
  const a = lastAudit(h); return { ok: !a || a.outcome !== 'REJECTED', note: a ? a.reason : 'OK' };
}
const need = (s, why) => ({ ok: false, note: why });

/* who: 'system' (a source or the clock), or the role a person would take. Roles act through the engine's own permission table. */
const STEPS = [
  { id: 'clock', who: 'system', phase: 'source', en: 'Time moves on', hi: 'समय आगे बढ़ता है', run: h => clock(h, 30) },
  { id: 'sales', who: 'system', phase: 'source', en: 'A sales report arrives from the sales feed (synthetic)', hi: 'बिक्री फ़ीड से रिपोर्ट आती है (काल्पनिक)', run: h => envelope(h, 1, 'IFMS_DBT', 'SALES_VELOCITY', { districtId: D, grade: GR, changePct: 35, unit: 'pct' }, 90) },
  { id: 'bookings', who: 'system', phase: 'forecast', en: 'Advance bookings raise the forecast and the risk class changes', hi: 'अग्रिम बुकिंग से पूर्वानुमान बढ़ता है और जोखिम श्रेणी बदलती है', run: h => envelope(h, 2, 'FFS', 'BOOKINGS', { districtId: D, grade: GR, qty: 260, unit: 't' }, 50) },
  { id: 'recommend', who: 'district', phase: 'allocation', en: 'District officer recommends the transfer (simulated approval)', hi: 'जिला अधिकारी स्थानांतरण की अनुशंसा करता है (सिमुलेटेड स्वीकृति)', run: h => { const p = planOf(h.state()); return p && p.status === 'PROPOSED' ? act(h, 'district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED REPLAY: simulated local recommendation' }) : need(h.state(), 'NO_PLAN'); } },
  { id: 'approve', who: 'state', phase: 'allocation', en: 'State authorises the transfer (simulated approval)', hi: 'राज्य स्थानांतरण स्वीकृत करता है (सिमुलेटेड स्वीकृति)', run: h => { const p = planOf(h.state()); return p && p.status === 'RECOMMENDED' ? act(h, 'state', 'approve_plan', { planId: p.id }) : need(h.state(), 'NO_RECOMMENDED_PLAN'); } },
  { id: 'dispatch', who: 'warehouse', phase: 'warehouse', en: 'Warehouse dispatches the approved stock', hi: 'गोदाम स्वीकृत स्टॉक भेजता है', run: h => { const p = planOf(h.state()); return p && p.status === 'APPROVED' ? act(h, 'warehouse', 'dispatch', { planId: p.id }) : need(h.state(), 'NO_APPROVED_PLAN'); } },
  { id: 'arrive', who: 'system', phase: 'warehouse', en: 'The trucks reach the district warehouse', hi: 'गाड़ियाँ जिला गोदाम पहुँचती हैं', run: h => clock(h, E.CONST.TRANSIT_MIN + 60) },
  { id: 'receive', who: 'warehouse', phase: 'warehouse', en: 'Warehouse confirms receipt and district stock updates', hi: 'गोदाम प्राप्ति की पुष्टि करता है और जिले का स्टॉक बदलता है', run: h => {
    const p = planOf(h.state()); if (!p) return need(h.state(), 'NO_PLAN'); const ts = h.state().transit.filter(t => t.planId === p.id && t.state === 'IN_TRANSIT'); if (!ts.length) return need(h.state(), 'NOTHING_IN_TRANSIT');
    const r = ts.map(t => act(h, 'warehouse', 'receive', { transitId: t.id })); return r.every(x => x.ok) ? { ok: true, note: 'OK' } : r.find(x => !x.ok); } },
  { id: 'allocate', who: 'district', phase: 'last-mile', en: 'District authorises ' + ALLOC_T + ' t for a local dealer (simulated approval)', hi: 'जिला स्थानीय विक्रेता के लिए ' + ALLOC_T + ' टन स्वीकृत करता है (सिमुलेटेड स्वीकृति)', run: h => act(h, 'district', 'allocate_dealer', { dealerId: DEALER, grade: GR, qty: ALLOC_T, note: 'SCRIPTED REPLAY' }) },
  { id: 'dispatch_dealer', who: 'warehouse', phase: 'last-mile', en: 'Warehouse sends the allocation to the dealer', hi: 'गोदाम आवंटन विक्रेता को भेजता है', run: h => { const a = Object.values(h.state().lm.allocs).filter(x => x.dealerId === DEALER && (x.status === 'AUTHORISED' || x.status === 'PARTIAL')).pop(); return a ? act(h, 'warehouse', 'dispatch_dealer', { allocId: a.id }) : need(h.state(), 'NO_ALLOCATION'); } },
  { id: 'dealer_arrive', who: 'system', phase: 'last-mile', en: 'The delivery reaches the dealer', hi: 'खेप विक्रेता तक पहुँचती है', run: h => clock(h, 6 * 60 + 30) },
  { id: 'receive_dealer', who: 'dealer', phase: 'last-mile', en: 'Dealer checks and receives: the shelf now shows stock', hi: 'विक्रेता जाँचकर प्राप्त करता है: शेल्फ में अब स्टॉक दिखता है', run: h => { const d = h.state().lm.dtransit.filter(x => x.to === DEALER && x.state === 'IN_TRANSIT').pop(); return d ? act(h, 'dealer', 'receive_dealer', { dtId: d.id }) : need(h.state(), 'NO_DELIVERY'); } },
  { id: 'book', who: 'farmer', phase: 'farmer', en: 'A farmer books ' + BAGS + ' bags from that shelf', hi: 'एक किसान उसी शेल्फ से ' + BAGS + ' बोरियाँ बुक करता है', run: h => act(h, 'farmer', 'book', { dealerId: DEALER, grade: GR, farmerRef: FARM, bags: BAGS }) },
  { id: 'collect', who: 'farmer', phase: 'farmer', en: 'The farmer collects the bags and confirms', hi: 'किसान बोरियाँ लेकर पुष्टि करता है', run: h => { const b = Object.values(h.state().lm.bookings).filter(x => x.farmerRef === FARM && x.status === 'BOOKED').pop(); return b ? act(h, 'farmer', 'collect', { bookingId: b.id }) : need(h.state(), 'NO_BOOKING'); } },
];

/** Run step i against h = { state(), dispatch(event) }. Returns what changed, from the engine's own audit rows. */
function runStep(h, i) {
  const step = STEPS[i]; if (!step) return { ok: false, i, note: 'NO_SUCH_STEP' };
  const before = snap(h.state()), n0 = h.state().audit.length, r = step.run(h), after = snap(h.state());
  return { i, id: step.id, who: step.who, ok: r.ok, note: r.note, before, after, audit: h.state().audit.slice(n0).map(a => ({ n: a.n, action: a.action || a.type, role: a.actor && a.actor.role, outcome: a.outcome, reason: a.reason, scripted: !!(a.actor && a.actor.scripted) })) };
}
/** Alert transitions: the steps where the risk class of the watched district changed. */
const transitions = results => results.filter(r => r && r.before.risk !== r.after.risk).map(r => ({ i: r.i, from: r.before.risk, to: r.after.risk }));

const api = { STEPS, DISTRICT: D, GRADE: GR, DEALER, FARM, WAREHOUSE: WH, snap, runStep, transitions };
g.URV = g.URV || {}; g.URV.liveScript = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
