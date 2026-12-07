/* FarmGraph model: a pure function of shared state + selection. No wall-clock time, no randomness.
 * Spine: Rajasthan > district > block > village > synthetic farm > crop cycle > soil evidence > nutrient requirement >
 *   demand > warehouse > allocation > lot > delivery > receipt > farmer service.
 * Each node carries source, as-of time, access status, values, dependencies and downstream effect so the UI shows
 * only what the state holds. Insights are deterministic rules (no language model) and never approve or dose. */
(function (g) {
'use strict';
g.URV = g.URV || {};
const E = g.URV.engine || (typeof require !== 'undefined' ? require('./engine.js') : null);
const S = g.URV.seed || (typeof require !== 'undefined' ? require('./seed.js') : null);
const r1 = v => Math.round(v * 10) / 10;

/** Resolve a consistent selection (district, block, farm) from whatever the user clicked. Always returns a farm. */
function resolve(s, sel = {}) {
  const farm0 = sel.caseId && s.cases[sel.caseId] ? s.cases[sel.caseId] : null;
  const blk0 = sel.block && s.blocks[sel.block] ? s.blocks[sel.block] : farm0 ? s.blocks[farm0.blockId] : null;
  const dId = sel.district && s.districts[sel.district] ? sel.district : farm0 ? farm0.districtId : blk0 ? blk0.districtId : 'JAI';
  const all = Object.values(s.cases).filter(c => c.districtId === dId);
  let farm = farm0 && farm0.districtId === dId ? farm0 : null;
  const blk = blk0 && blk0.districtId === dId ? blk0 : null;
  if (!farm) farm = (blk && all.find(c => c.blockId === blk.id)) || all[0];
  return { district: s.districts[dId], block: s.blocks[farm.blockId], farm };
}

function build(s, sel, grade) {
  const gr = grade || 'DAP', R = resolve(s, sel), d = R.district, farm = R.farm, blk = R.block;
  const w = E.whOf(d.id), m = E.metrics(s, d.id, gr, 1), ss = E.soilStatus(s, farm), nut = E.nutrient(s, farm);
  const plans = Object.values(s.plans).filter(p => !p.seed && p.districtId === d.id && p.grade === gr && p.status !== 'SUPERSEDED'), plan = plans[plans.length - 1] || null;
  const trs = plan ? s.transit.filter(t => t.planId === plan.id) : [], tr = trs[trs.length - 1] || null, rcp = trs.map(t => s.receipts[t.id]).filter(Boolean);
  const lotIds = plan ? plan.legs.flatMap(l => l.lots.map(a => a.lotId)) : [], heldLots = lotIds.filter(id => !E.lotOk(s, id));
  const routeHeld = plan ? plan.legs.some(l => s.routeHolds[E.corridor(l.from, plan.dest)]) : false;
  const acc = (kind, f) => s.envelopes.filter(e => e.kind === kind && e.payload.districtId === d.id && e.status === 'ACCEPTED' && (!f || f(e))).pop();
  const wx = acc('RAINFALL_FORECAST'), survey = acc('CROP_SOWN_AREA');
  const dealers = Object.values(s.nodes).filter(n => n.type === 'dealer' && n.districtId === d.id), dealerT = dealers.reduce((a, n) => a + (s.dealerStock[n.id][gr] || 0), 0);
  const inBlock = Object.values(s.cases).filter(c => c.blockId === blk.id), freshInBlock = inBlock.filter(c => E.soilStatus(s, c) === 'FRESH').length;
  const rows = E.districtRows(s, gr, 1), crit = rows.filter(x => x.risk === 'critical').length, watch = rows.filter(x => x.risk === 'watch').length;
  const svc = s.serviceRequests[d.id] || {}, svcN = Object.values(svc).reduce((a, v) => a + (typeof v === 'number' ? v : 0), 0);
  const ageD = farm.soil ? Math.round((s.simMin - farm.soil.asOfMin) / 1440) : null, late = !!tr && tr.state === 'IN_TRANSIT' && s.simMin > tr.etaMin + E.CONST.LATE_GRACE_MIN;
  const sownHa = survey ? survey.payload.newHectares : null, N = (key, layer, o) => Object.assign({ key, layer }, o);
  const nodes = [
    N('state', 0, { state: crit ? 'alert' : watch ? 'pending' : 'ok', origin: 'URVARA (derived)', access: 'DERIVED', asOfMin: s.simMin, data: { districts: rows.length, critical: crit, watch, grade: gr } }),
    N('district', 0, { state: m.risk === 'ok' ? 'ok' : m.risk === 'watch' ? 'pending' : 'alert', origin: 'RajDharaa / LGD (reference)', access: 'REFERENCE', asOfMin: null, data: { id: d.id, name: d.name, stockT: r1(m.stock), coverDays: r1(m.cover), risk: m.risk, placement: d.geoNote } }),
    N('block', 0, { state: freshInBlock === inBlock.length ? 'ok' : 'stale', origin: 'Synthetic block anchor', access: 'SYNTHETIC_FIXTURE', asOfMin: 0, data: { id: blk.id, name: blk.name, farms: inBlock.length, freshSoil: freshInBlock, pilotCluster: blk.pilotCluster || null, placement: blk.geoNote } }),
    N('village', 0, { state: 'ok', origin: 'Synthetic village label', access: 'SYNTHETIC_FIXTURE', asOfMin: 0, data: { village: farm.village, note: 'synthetic name; no real village is represented' } }),
    N('plot', 1, { state: 'ok', origin: 'AGRISTACK_DCS', access: 'SYNTHETIC_FIXTURE', asOfMin: 0, data: { caseId: farm.id, plotRef: farm.plotRef, areaHa: farm.areaHa, lat: farm.lat, lon: farm.lon, geometry: farm.geomNote } }),
    N('crop', 1, { state: 'ok', origin: 'AGRISTACK_DCS', access: 'SYNTHETIC_FIXTURE', asOfMin: 0, data: { crop: farm.crop, season: farm.season, stage: farm.stage } }),
    N('soil', 2, { state: ss === 'FRESH' ? 'ok' : ss === 'STALE' ? 'stale' : 'missing', origin: 'SHC_STCR', access: farm.soil ? 'SYNTHETIC_FIXTURE' : 'NO_RECORD', asOfMin: farm.soil ? farm.soil.asOfMin : null, data: { sampleId: farm.soil ? farm.soil.sampleId : null, status: ss, ageDays: ageD, slaDays: Math.round(E.CONST.SHC_SLA_MIN / 1440) } }),
    N('survey', 2, { state: survey ? 'ok' : 'missing', origin: 'AGRISTACK_DCS', access: 'SYNTHETIC_FIXTURE', asOfMin: survey ? survey.asOfMin : null, data: { newSownHa: sownHa, envelope: survey ? survey.id : null } }),
    N('weather', 2, { state: wx ? 'ok' : 'missing', origin: 'IMD_DES', access: 'SYNTHETIC_FIXTURE', asOfMin: wx ? wx.asOfMin : null, data: { rainfallDevPct: wx ? wx.payload.rainfallDevPct : null, envelope: wx ? wx.id : null } }),
    N('rule', 2, { state: 'placeholder', origin: 'UrvaraRX', access: 'NOT_AVAILABLE', asOfMin: null, data: { ruleId: 'STATE-RULE-PLACEHOLDER', approved: false, note: 'no approved State rule is bundled; illustrative targets only' } }),
    N('nutrient', 3, { state: nut.ok ? 'ok' : ss === 'FRESH' ? 'alert' : 'stale', origin: 'UrvaraRX (derived)', access: 'DERIVED', asOfMin: s.simMin, data: { status: nut.status, targetsKgHa: farm.targets, dapKgHa: nut.ok ? r1(nut.dap / farm.areaHa) : null, ureaKgHa: nut.ok ? r1(nut.urea / farm.areaHa) : null, mopKgHa: nut.ok ? r1(nut.mop / farm.areaHa) : null, abstains: !nut.ok } }),
    N('demand', 3, { state: m.risk === 'ok' ? 'ok' : 'alert', origin: 'DemandCast (derived)', access: 'DERIVED', asOfMin: s.simMin, data: { p10: m.f.lo, p50: m.f.mid, p90: m.f.hi, shockPct: m.f.shock, bookingsT: m.f.booking, farmAddOnT: m.f.farmT, coverDays: r1(m.cover) } }),
    N('dealer', 4, { state: dealerT > 0 ? 'ok' : 'alert', origin: 'iFMS / DBT (synthetic)', access: 'SYNTHETIC_FIXTURE', asOfMin: s.simMin, data: { dealers: dealers.map(n => n.id), shelfStockT: r1(dealerT) } }),
    N('warehouse', 4, { state: m.risk === 'ok' ? 'ok' : 'alert', origin: 'iFMS / DBT (synthetic)', access: 'SYNTHETIC_FIXTURE', asOfMin: s.simMin, data: { id: w, onHandT: r1(m.stock), issuableT: r1(m.issuable), inboundT: r1(m.inbound), capacityT: s.capacity[w][gr] } }),
    N('plan', 4, { state: !plan ? 'pending' : ['REJECTED', 'RETURNED'].includes(plan.status) ? 'blocked' : plan.partial ? 'alert' : 'ok', origin: 'FlowOpt (derived)', access: 'DERIVED', asOfMin: plan ? plan.createdMin : null, data: { planId: plan ? plan.id : null, status: plan ? plan.status : null, qtyT: plan ? plan.qty : null, needT: plan ? plan.need : null, unservedT: plan ? plan.unserved : null, contested: plan ? !!plan.contested : false, donors: plan ? plan.legs.map(l => l.from + ':' + l.q) : [] } }),
    N('lot', 4, { state: !lotIds.length ? 'pending' : heldLots.length || routeHeld ? 'blocked' : 'ok', origin: 'RAJAGRIQC', access: 'SYNTHETIC_FIXTURE', asOfMin: null, data: { lots: lotIds, held: heldLots, routeHold: routeHeld } }),
    N('transit', 5, { state: !tr ? 'pending' : tr.state === 'RECEIVED' ? 'ok' : late ? 'alert' : 'pending', origin: 'iFMS / DBT (synthetic)', access: 'SYNTHETIC_FIXTURE', asOfMin: tr ? tr.dispatchedMin : null, data: tr ? { id: tr.id, state: tr.state, qtyT: tr.qty, etaMin: tr.etaMin, late } : { id: null } }),
    N('receipt', 5, { state: rcp.length ? 'ok' : 'pending', origin: 'dealer role action', access: 'ROLE_ACTION', asOfMin: rcp.length ? rcp[0].atMin : null, data: { receipts: rcp.map(x => x.id) } }),
    N('service', 5, { state: 'ok', origin: 'Sewa Dwaar / SSO (synthetic)', access: 'SYNTHETIC_FIXTURE', asOfMin: null, data: { requests: svc, total: svcN } }),
  ];
  nodes.forEach(n => { n.p = { ...n.data }; });
  const edges = [['state', 'district'], ['district', 'block'], ['block', 'village'], ['village', 'plot'], ['plot', 'crop'], ['plot', 'soil'], ['plot', 'survey'], ['district', 'weather'],
    ['crop', 'nutrient'], ['soil', 'nutrient'], ['rule', 'nutrient'], ['survey', 'demand'], ['weather', 'demand'], ['nutrient', 'demand'], ['demand', 'plan'], ['warehouse', 'plan'], ['plan', 'lot'],
    ['lot', 'transit'], ['transit', 'receipt'], ['receipt', 'dealer'], ['dealer', 'service'], ['nutrient', 'service']].map(([a, b]) => ({ a, b }));
  const inc = {}, out = {}; for (const e of edges) { (out[e.a] = out[e.a] || []).push(e.b); (inc[e.b] = inc[e.b] || []).push(e.a); }
  nodes.forEach(n => { n.deps = inc[n.key] || []; n.down = out[n.key] || []; });
  return { district: d.id, block: blk.id, caseId: farm.id, grade: gr, nodes, edges, insights: insights(s, { d, farm, gr, m, ss, plan, tr, late, heldLots, routeHeld, wx, nut }),
    breadcrumb: [{ k: 'state', id: 'RJ' }, { k: 'district', id: d.id }, { k: 'block', id: blk.id }, { k: 'farm', id: farm.id }] };
}

/** Deterministic rule-based insights with evidence references and the human role who must act. Never a dose, never an approval. */
function insights(s, x) {
  const out = [], { d, farm, gr, m, ss, plan, tr, late, heldLots, routeHeld, wx, nut } = x;
  const add = (id, sev, key, p, refs, act) => out.push({ id, sev, key, p, refs, act });
  if (ss !== 'FRESH') add('soil', 'high', 'ins.soil.' + ss, { farm: farm.id, age: farm.soil ? Math.round((s.simMin - farm.soil.asOfMin) / 1440) : 0 }, ['soil', 'nutrient'], { role: 'district', route: 'inbox' });
  if (!nut.ok && ss === 'FRESH') add('nutrient', 'high', 'ins.nutrient.abstain', { farm: farm.id }, ['nutrient'], { role: 'district', route: 'models' });
  if (m.risk !== 'ok') add('cover', m.risk === 'critical' ? 'high' : 'review', 'ins.cover.' + m.risk, { d: d.name, hi: d.hi, cover: r1(m.cover), target: E.CONST.TARGET_DAYS, gr }, ['demand', 'warehouse'], { role: 'state', route: 'command' });
  if (m.f.shock >= 10) add('surge', 'review', 'ins.surge', { d: d.name, hi: d.hi, shock: Math.round(m.f.shock), booking: Math.round(m.f.booking) }, ['demand', 'survey', 'weather'], null);
  if (wx && Math.abs(wx.payload.rainfallDevPct) >= 10) add('weather', 'info', 'ins.weather', { dev: wx.payload.rainfallDevPct }, ['weather', 'demand'], null);
  if (plan) {
    const k = { PROPOSED: ['ins.plan.proposed', 'district'], RECOMMENDED: ['ins.plan.recommended', 'state'], APPROVED: ['ins.plan.approved', 'dealer'], IN_TRANSIT: ['ins.plan.transit', 'dealer'], RECEIVED: ['ins.plan.received', null], REJECTED: ['ins.plan.closed', null], RETURNED: ['ins.plan.closed', null] }[plan.status];
    if (k) add('plan', 'review', k[0], { id: plan.id, q: Math.round(plan.qty), need: Math.round(plan.need) }, ['plan'], k[1] ? { role: k[1], route: 'inbox' } : null);
    if (plan.partial) add('partial', 'high', 'ins.partial', { id: plan.id, u: Math.round(plan.unserved), q: Math.round(plan.qty) }, ['plan', 'warehouse'], { role: 'state', route: 'inbox' });
    if (plan.contested) add('contested', 'review', 'ins.contested', { id: plan.id }, ['plan', 'warehouse'], { role: 'state', route: 'inbox' });
  }
  if (heldLots.length) add('lot', 'high', 'ins.lot.held', { lots: heldLots.join(', ') }, ['lot', 'plan'], { role: 'qc', route: 'stock' });
  if (routeHeld) add('route', 'high', 'ins.route.held', {}, ['lot', 'transit'], { role: 'qc', route: 'stock' });
  if (late) add('late', 'high', 'ins.late', { id: tr.id, h: Math.floor((s.simMin - tr.etaMin) / 60) }, ['transit'], { role: 'qc', route: 'inbox' });
  if (!out.length) add('ok', 'info', 'ins.ok', { d: d.name, hi: d.hi, cover: r1(m.cover) }, ['demand'], null);
  const rank = { high: 0, review: 1, info: 2 };
  return out.sort((a, b) => rank[a.sev] - rank[b.sev] || (a.id < b.id ? -1 : 1));
}

/** Search districts, blocks, farms/villages, warehouses/dealers, plans and lots. Returns typed selections. */
function search(s, q, lang) {
  const t = String(q || '').trim().toLowerCase(); if (t.length < 2) return [];
  const out = [], hit = (...xs) => xs.some(x => x && String(x).toLowerCase().includes(t)), hi = lang === 'hi';
  for (const d of Object.values(s.districts)) if (hit(d.name, d.hi, d.id)) out.push({ type: 'district', id: d.id, label: hi ? d.hi : d.name, sel: { district: d.id } });
  for (const b of Object.values(s.blocks)) if (hit(b.name, b.hi, b.id, b.pilotCluster)) out.push({ type: 'block', id: b.id, label: (hi ? b.hi : b.name) + ' · ' + (hi ? s.districts[b.districtId].hi : s.districts[b.districtId].name), sel: { district: b.districtId, block: b.id } });
  for (const c of Object.values(s.cases)) if (hit(c.id, c.village, c.villageHi, c.crop, c.cropHi, c.plotRef)) out.push({ type: 'farm', id: c.id, label: c.id + ' · ' + (hi ? c.cropHi : c.crop), sel: { district: c.districtId, block: c.blockId, caseId: c.id } });
  for (const n of Object.values(s.nodes)) if (hit(n.name, n.hi, n.id)) out.push({ type: n.type, id: n.id, label: hi ? n.hi : n.name, sel: { district: n.districtId, node: n.id } });
  for (const p of Object.values(s.plans)) if (!p.seed && hit(p.id)) out.push({ type: 'plan', id: p.id, label: p.id + ' · ' + s.districts[p.districtId].name, sel: { district: p.districtId } });
  for (const d of Object.values(s.districts)) for (const gr of S.GRADES) for (const l of E.lotsAt(s, E.whOf(d.id), gr)) if (hit(l.id)) out.push({ type: 'lot', id: l.id, label: l.id + ' · ' + gr, sel: { district: d.id } });
  return out.slice(0, 14);
}

const api = { build, resolve, search, insights };
g.URV.farmgraph = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
