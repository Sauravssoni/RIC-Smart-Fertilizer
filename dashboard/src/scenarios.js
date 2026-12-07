/* Deterministic replay scenarios. A scenario only injects SIMULATED SOURCE ENVELOPES / clock / device
 * events. It never approves, holds, dispatches or receives: those stay explicit role actions.
 * playScripted() is the one exception and every event it emits is flagged scripted:true
 * ("simulated approvals") so the audit trail and witness cannot be mistaken for human decisions. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const A = nodeReq ? require('./adapters.js') : g.URV.adapters;
const E = nodeReq ? require('./engine.js') : g.URV.engine;

const env = (sourceId, kind, payload, ageMin) => ({ t: 'envelope', sourceId, kind, payload, ageMin });
const SCENARIOS = {
  normal: { id: 'normal', steps: () => [
    { t: 'advance', minutes: 60 },
    env('IFMS_DBT', 'SALES_VELOCITY', { districtId: 'JAI', grade: 'DAP', changePct: 3, unit: 'pct' }, 30),
    env('FFS', 'BOOKINGS', { districtId: 'JAI', grade: 'DAP', qty: 12, unit: 't' }, 45),
    env('IMD_DES', 'RAINFALL_FORECAST', { districtId: 'SIK', rainfallDevPct: 4, unit: 'pct' }, 120),
    env('RAJDHARAA_LGD', 'GEO_REF', { districtId: 'SIK', name: 'Sikar' }, 600),
    env('SEWA_SSO', 'SERVICE_REQUEST', { districtId: 'SIK', category: 'AVAILABILITY', count: 3 }, 15),
  ] },
  demand_surge: { id: 'demand_surge', steps: () => [
    { t: 'advance', minutes: 30 },
    env('IMD_DES', 'RAINFALL_FORECAST', { districtId: 'SIK', rainfallDevPct: 22, unit: 'pct' }, 60),
    env('IFMS_DBT', 'SALES_VELOCITY', { districtId: 'SIK', grade: 'DAP', changePct: 35, unit: 'pct' }, 90),
    env('FFS', 'BOOKINGS', { districtId: 'SIK', grade: 'DAP', qty: 260, unit: 't' }, 50),
    env('AGRISTACK_DCS', 'CROP_SOWN_AREA', { districtId: 'SIK', crop: 'Mustard', newHectares: 400, unit: 'ha' }, 300),
    env('SEWA_SSO', 'SERVICE_REQUEST', { districtId: 'SIK', category: 'AVAILABILITY', count: 41 }, 20),
  ] },
  late_truck: { id: 'late_truck', steps: () => [
    { t: 'advance', minutes: 30 * 60 },
    env('IFMS_DBT', 'TRANSIT_STATUS', { transitId: 'TR-SEED-1', status: 'DELAYED', hoursLate: 18 }, 20),
  ] },
  stale_soil: { id: 'stale_soil', steps: () => [
    env('SHC_STCR', 'SOIL_RECORD', { caseId: 'CASE-SIK-004', sampleId: 'SHC-SYN-SIK-4-OLD' }, 400 * 1440),
    env('SEWA_SSO', 'SERVICE_REQUEST', { districtId: 'SIK', category: 'SOIL_REPORT', count: 5 }, 25),
  ] },
  bad_lot: { id: 'bad_lot', steps: () => [
    env('RAJAGRIQC', 'LOT_RESULT', { lotId: 'LOT-DAP-JAI-A', result: 'FAIL', sampleRef: 'SYN-SAMPLE-0042' }, 120),
  ] },
  low_reserve: { id: 'low_reserve', steps: () => [
    env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-JAI', grade: 'DAP', qty: 700, unit: 't' }, 45),
    env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-BIK', grade: 'DAP', qty: 800, unit: 't' }, 50),
  ] },
  duplicate_receipt: { id: 'duplicate_receipt', steps: () => [
    { t: 'sim', action: 'queue_duplicate_receipt', params: { transitId: 'TR-SEED-1' } },
    env('IFMS_DBT', 'TRANSIT_STATUS', { transitId: 'TR-SEED-1', status: 'ARRIVED_AT_DEST' }, 10),
  ] },
  weather_event: { id: 'weather_event', steps: () => [
    { t: 'advance', minutes: 20 },
    env('IMD_DES', 'RAINFALL_FORECAST', { districtId: 'KOT', rainfallDevPct: -38, unit: 'pct' }, 40),
    env('IMD_DES', 'RAINFALL_FORECAST', { districtId: 'BHL', rainfallDevPct: -31, unit: 'pct' }, 40),
    env('IMD_DES', 'RAINFALL_FORECAST', { districtId: 'JAI', rainfallDevPct: 26, unit: 'pct' }, 40),
  ] },
  new_survey: { id: 'new_survey', steps: () => [
    { t: 'advance', minutes: 15 },
    env('AGRISTACK_DCS', 'CROP_SOWN_AREA', { districtId: 'JAI', crop: 'Mustard', newHectares: 9000, unit: 'ha' }, 200),
    env('AGRISTACK_DCS', 'CROP_SOWN_AREA', { districtId: 'AJM', crop: 'Wheat', newHectares: 6000, unit: 'ha' }, 220),
    env('SEWA_SSO', 'SERVICE_REQUEST', { districtId: 'JAI', category: 'AVAILABILITY', count: 14 }, 20),
  ] },
  competing_shortages: { id: 'competing_shortages', steps: () => [
    { t: 'advance', minutes: 30 },
    ...['SIK', 'JOD', 'ALW', 'BHP'].map((d, i) => env('FFS', 'BOOKINGS', { districtId: d, grade: 'DAP', qty: 2500, unit: 't' }, 30 + i)),
  ] },
  duplicate_records: { id: 'duplicate_records', steps: () => [
    env('IFMS_DBT', 'SALES_VELOCITY', { districtId: 'JAI', grade: 'DAP', changePct: 12, unit: 'pct' }, 100),
    env('IFMS_DBT', 'SALES_VELOCITY', { districtId: 'JAI', grade: 'DAP', changePct: 12, unit: 'pct' }, 100),
    env('IFMS_DBT', 'SALES_VELOCITY', { districtId: 'JAI', grade: 'DAP', changePct: 55, unit: 'pct' }, 99),
    env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-KOT', grade: 'DAP', qty: 90, unit: 'bags-of-unknown-size' }, 30),
    env('IFMS_DBT', 'STOCK_COUNT', { nodeId: 'WH-NOPE', grade: 'DAP', qty: 90, unit: 't' }, 30),
  ] },
};
const LIST = Object.keys(SCENARIOS);

/** Play one scenario. store = { getState(), dispatch(event) }. Returns the list of dispatched events. */
function play(store, id, onStep) {
  const sc = SCENARIOS[id]; if (!sc) throw new Error('unknown scenario ' + id);
  const run = ((store.getState().scenarioRuns || {})[id] || 0) + 1, out = [];
  sc.steps().forEach((st, i) => {
    const now = store.getState().simMin, scenario = { id, run, step: i + 1 };
    let ev;
    if (st.t === 'advance') ev = { type: 'CLOCK', minutes: st.minutes, role: 'all', scenario };
    else if (st.t === 'sim') ev = { type: 'SIM', action: st.action, params: st.params, scenario };
    else ev = { type: 'ENVELOPE', scenario, envelope: A.makeEnvelope({ id: `ENV-${id}-${run}-${i + 1}`, sourceId: st.sourceId, kind: st.kind, payload: st.payload, asOfMin: now - st.ageMin, replay: id }) };
    out.push(store.dispatch(ev)); if (onStep) onStep(i + 1, ev);
  });
  return out;
}

/** Optional scripted end-to-end walkthrough. Every action is flagged scripted (simulated approvals). */
function playScripted(store) {
  const log = [], act = (role, action, params) => { store.dispatch({ type: 'ACTION', role, action, params, scripted: true }); const a = store.getState().audit.slice(-1)[0]; log.push({ role, action, outcome: a.outcome, reason: a.reason }); return a; };
  play(store, 'demand_surge');
  const st = () => store.getState(), plan = () => Object.values(st().plans).filter(p => p.districtId === 'SIK' && p.grade === 'DAP' && !p.seed && p.status !== 'SUPERSEDED').pop();
  let p = plan(); if (!p) return { ok: false, log, reason: 'NO_PLAN' };
  if (p.status === 'PROPOSED') act('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED REPLAY: simulated local recommendation' });
  p = plan(); if (p.status === 'RECOMMENDED') act('state', 'approve_plan', { planId: p.id });
  p = plan(); if (p.status === 'APPROVED') act('dealer', 'dispatch', { planId: p.id });
  p = plan(); if (p.status === 'IN_TRANSIT') st().transit.filter(t => t.planId === p.id).forEach(t => act('dealer', 'receive', { transitId: t.id }));
  p = plan(); return { ok: !!p && p.status === 'RECEIVED', planId: p && p.id, log };
}

const api = { SCENARIOS, LIST, play, playScripted };
g.URV = g.URV || {}; g.URV.scenarios = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
