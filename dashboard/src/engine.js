/* RAJ-URVARA SLIC simulation engine: deterministic, event-sourced, SYNTHETIC DATA ONLY.
 * state = reduce(...reduce(seed, e1), e2 ...). Nothing here talks to a government system.
 * Legacy pure functions (blend/forecast rounding) are reused from legacy-core.js unchanged. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const S = nodeReq ? require('./seed.js') : g.URV.seed;
const L = nodeReq ? require('./legacy-core.js') : g.URV.legacy;
const H = nodeReq ? require('./hash.js') : g.URV.hash;
const A = nodeReq ? require('./adapters.js') : g.URV.adapters;
const r = L.r;

const RESERVE_DAYS = 7, TARGET_DAYS = 8, CRIT_DAYS = 5, MAX_LEGS = 3, TTL_MIN = 24 * 60, TRANSIT_MIN = 18 * 60, LATE_GRACE_MIN = 6 * 60, SHC_SLA_MIN = 180 * 24 * 60;
const CONST = { RESERVE_DAYS, TARGET_DAYS, CRIT_DAYS, MAX_LEGS, TTL_MIN, TRANSIT_MIN, LATE_GRACE_MIN, SHC_SLA_MIN };
const clone = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const pad = (n, k = 3) => String(n).padStart(k, '0');
const whOf = d => 'WH-' + d, distOf = w => w.slice(3);
const corridor = (a, b) => a + '>' + b;

/* ---------- stock helpers ---------- */
const lotsAt = (s, w, gr) => (s.stock[w] && s.stock[w][gr]) || [];
const onHand = (s, w, gr) => sum(lotsAt(s, w, gr), l => l.qty);
const lotOk = (s, id) => { const x = s.lotStatus[id]; return !x || x.status === 'CLEARED'; };
const issuable = (s, w, gr) => {
  const t = sum(lotsAt(s, w, gr).filter(l => lotOk(s, l.id)), l => l.qty), p = s.provisional[w] && s.provisional[w][gr];
  return p == null ? t : Math.min(t, p);
};
const plansArr = s => Object.values(s.plans);
const inboundTo = (s, w, gr, ex) => sum(s.transit.filter(t => t.state === 'IN_TRANSIT' && t.to === w && t.grade === gr), t => t.qty)
  + sum(plansArr(s).filter(p => p.status === 'APPROVED' && p.dest === w && p.grade === gr && p.id !== ex), p => p.qty);
const planReserved = (s, w, gr, ex) => sum(plansArr(s).filter(p => p.status === 'APPROVED' && p.grade === gr && p.id !== ex), p => sum(p.legs.filter(l => l.from === w), l => l.q));
/** Stock already authorised to local dealers but not yet dispatched is committed: transfer plans must not spend it. */
const reservedFrom = (s, w, gr, ex) => planReserved(s, w, gr, ex) + allocPending(s, w, gr);
const lotExists = (s, id) => Object.values(s.stock).some(w => Object.values(w).some(ls => ls.some(l => l.id === id))) || s.transit.some(t => t.lots.some(l => l.id === id));
const lotGrade = id => id.split('-')[1];
/* ---------- last mile: shelf, bookings, quantity in the dealer channel ---------- */
const BAG_T = 0.05, MAX_BAGS = 10, DEALER_TRANSIT_MIN = 6 * 60, r3 = x => Math.round(x * 1000) / 1000;
const allocsArr = s => (s.lm ? Object.values(s.lm.allocs) : []);
function allocPending(s, w, gr) { return r3(sum(allocsArr(s).filter(a => a.wh === w && a.grade === gr && (a.status === 'AUTHORISED' || a.status === 'PARTIAL')), a => a.qty - a.dispatched)); }
const shelfOf = (s, n, gr) => (s.lm && s.lm.shelf[n] && s.lm.shelf[n][gr]) || 0;
const bookedOpen = (s, n, gr) => r3(sum(Object.values(s.lm ? s.lm.bookings : {}).filter(b => b.dealerId === n && b.grade === gr && b.status === 'BOOKED'), b => b.qtyT));
const shelfFree = (s, n, gr) => r3(shelfOf(s, n, gr) - bookedOpen(s, n, gr));
/* Rule set stamped on each event the store appends. Events recorded before rules 2 carry no stamp and replay under the earlier rules, so history never changes.
 * Rules 2: stock on a dealer shelf follows the quality status of the lots it came from; goods from a held or flagged lot cannot be booked or collected. */
const RULES = 2;
/** Where the goods on a shelf came from, by lot. The lot ids sum to the shelf quantity; counted surplus with no lot is 'UNTRACED'. */
const shelfLotsOf = (s, n, gr) => (s.lm && s.lm.shelfLots && s.lm.shelfLots[n] && s.lm.shelfLots[n][gr]) || [];
const shelfHeld = (s, n, gr) => r3(sum(shelfLotsOf(s, n, gr).filter(l => !lotOk(s, l.id)), l => l.qty));
/** What a farmer may still book or collect: the traced shelf, less open bookings, less goods on quality hold. */
const shelfSellable = (s, n, gr) => Math.max(0, r3(shelfFree(s, n, gr) - shelfHeld(s, n, gr)));
function putShelfLots(s, n, gr, lots) {
  s.lm.shelfLots = s.lm.shelfLots || {}; const m = (s.lm.shelfLots[n] = s.lm.shelfLots[n] || {}); const arr = (m[gr] = m[gr] || []);
  for (const l of lots) { if (!(l.qty > 1e-9)) continue; const x = arr.find(z => z.id === l.id); if (x) x.qty = r3(x.qty + l.qty); else arr.push({ id: l.id, qty: r3(l.qty) }); }
}
/** Remove goods from a shelf: untraced first, then cleared lots, then held lots (a count shortfall is never blamed on a held lot while another explanation exists). */
function takeShelfLots(s, n, gr, q) {
  const arr = shelfLotsOf(s, n, gr); let left = r3(q); const rank = l => (l.id === 'UNTRACED' ? 0 : lotOk(s, l.id) ? 1 : 2);
  for (const l of arr.slice().sort((a, b) => rank(a) - rank(b))) { if (left <= 0) break; const t = Math.min(left, l.qty); l.qty = r3(l.qty - t); left = r3(left - t); }
  if (s.lm.shelfLots && s.lm.shelfLots[n]) s.lm.shelfLots[n][gr] = arr.filter(l => l.qty > 1e-9);
}
const channelQty = (s, gr) => (s.lm ? r3(sum(s.lm.dtransit.filter(d => d.state === 'IN_TRANSIT' && d.grade === gr), d => d.qty) + sum(Object.values(s.lm.shelf), x => x[gr] || 0) + (s.lm.collected[gr] || 0)) : 0);

/* ---------- demand, nutrient, risk (derived) ---------- */
const sig = (s, d, gr) => (s.signals[d] && s.signals[d][gr]) || { items: [], farmHa: 0 };
const shockOf = (s, d, gr) => Math.max(-50, Math.min(60, sum(sig(s, d, gr).items.filter(i => i.kind !== 'BOOKINGS'), i => i.effect)));
const bookingOf = (s, d, gr) => sum(sig(s, d, gr).items.filter(i => i.kind === 'BOOKINGS'), i => i.effect);
const soilStatus = (s, c) => (!c.soil ? 'NO_DATA' : (s.simMin - c.soil.asOfMin > SHC_SLA_MIN ? 'STALE' : 'FRESH'));
const nutrient = (s, c) => { const st = soilStatus(s, c); return Object.assign({ status: st }, L.blend(c.areaHa, c.targets.n, c.targets.p, c.targets.k, st !== 'FRESH')); };
function farmT(s, d) {
  const x = sig(s, d, 'DAP'); if (!x.farmHa) return 0;
  const per = Object.values(s.cases).filter(c => c.districtId === d).map(c => L.blend(1, c.targets.n, c.targets.p, c.targets.k, soilStatus(s, c) !== 'FRESH')).filter(b => b.ok).map(b => b.dap);
  return per.length ? r(sum(per, v => v) / per.length * x.farmHa / 1000) : 0;
}
/** Same arithmetic as legacy forecast(): mid = base*(1+shock/100)+booking+farmTonnes; lo/hi = .85/1.2. */
function dem(s, d, gr) {
  const shock = shockOf(s, d, gr), booking = bookingOf(s, d, gr), ft = gr === 'DAP' ? farmT(s, d) : 0, mid = s.base14[d][gr] * (1 + shock / 100) + booking + ft;
  return { shock, booking, farmT: ft, lo: r(mid * .85), mid: r(mid), hi: r(mid * 1.2) };
}
const weekQ = (f, w) => { const k = S.WEEK_SEASON[w - 1] / 2; return { lo: f.lo * k, mid: f.mid * k, hi: f.hi * k }; };
const riskOf = c => (c < CRIT_DAYS ? 'critical' : c < TARGET_DAYS ? 'watch' : 'ok');
function metrics(s, d, gr, W = 1) {
  const f = dem(s, d, gr), w = whOf(d), stock = onHand(s, w, gr), inb = sum(s.transit.filter(t => t.state === 'IN_TRANSIT' && t.to === w && t.grade === gr), t => t.qty);
  let start = stock; for (let i = 1; i < W; i++) start += (i === 1 ? inb : 0) - weekQ(f, i).mid;
  const q = weekQ(f, W), cover = Math.max(0, start / (q.hi / 7));
  /* Network view: the same demand against warehouse stock PLUS the goods on this district's dealer shelves (less any on quality hold). Planning and risk keep using warehouse cover. */
  const shelf = r3(sum(Object.keys(s.nodes).filter(id => s.nodes[id].type === 'dealer' && s.nodes[id].districtId === d), id => shelfOf(s, id, gr) - shelfHeld(s, id, gr))), netCover = Math.max(0, (start + shelf) / (q.hi / 7));
  return { f, week: q, stock, issuable: issuable(s, w, gr), inbound: inb, start, cover, risk: riskOf(cover), spread: q.hi - q.lo, shelf, netStock: r3(stock + shelf), netCover };
}
function needFor(s, d, gr, ex) {
  const f = dem(s, d, gr), w = whOf(d), rate = f.hi / 14, inb = inboundTo(s, w, gr, ex);
  const need = Math.max(0, Math.ceil(rate * TARGET_DAYS - issuable(s, w, gr) - inb)), headroom = Math.max(0, s.capacity[w][gr] - onHand(s, w, gr) - inb);
  return { f, rate, need, headroom, target: Math.min(need, headroom) };
}

/* ---------- FlowOpt: reserve-safe transfer plan ---------- */
function allocate(s, w, gr, q, lotClaims) {
  let left = q; const out = [], lc = lotClaims || {};
  for (const l of lotsAt(s, w, gr).filter(l => lotOk(s, l.id)).sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (left <= 0) break; const t = Math.min(left, l.qty - (lc[l.id] || 0)); if (t > 0) { out.push({ lotId: l.id, q: t }); left -= t; }
  }
  return out;
}
/** Stock already promised to OTHER live plans (approved ones, plus plans planned earlier in this priority pass). Keeps shared donors from being double-spent. */
function claimsOf(plans) {
  const donor = {}, lot = {};
  for (const p of plans) for (const l of p.legs) { donor[l.from] = (donor[l.from] || 0) + l.q; for (const a of l.lots) lot[a.lotId] = (lot[a.lotId] || 0) + a.q; }
  return { donor, lot };
}
function buildPlan(s, d, gr, ex, donorIds, claims) {
  const n = needFor(s, d, gr, ex); if (n.need <= 0) return null; const dest = whOf(d), cl = claims || { donor: {}, lot: {} };
  let contested = 0;
  const cands = Object.keys(s.stock).filter(w => w !== dest && (!donorIds || donorIds.includes(w))).map(w => {
    const rate = dem(s, distOf(w), gr).mid / 14, claimed = cl.donor[w] || 0, iss = issuable(s, w, gr) - reservedFrom(s, w, gr, ex) - claimed, free = Math.floor(issuable(s, w, gr) - reservedFrom(s, w, gr, ex) - rate * RESERVE_DAYS);
    return { w, rate, iss, claimed, surplus: Math.floor(iss - rate * RESERVE_DAYS), free };
  }).filter(c => c.surplus > 0 || c.free > 0).sort((a, b) => b.surplus - a.surplus || (a.w < b.w ? -1 : 1));
  let left = n.target; const legs = [];
  for (const c of cands) {
    if (left <= 0 || legs.length >= MAX_LEGS) break; const q = Math.min(left, c.surplus); if (!(q > 0)) continue;
    const lots = allocate(s, c.w, gr, q, cl.lot), got = sum(lots, a => a.q); if (!(got > 0)) continue;
    legs.push({ from: c.w, rate: c.rate, q: got, after: (c.iss - got) / c.rate, lots }); left -= got;
  }
  const qty = n.target - left;
  for (const c of cands) if (c.claimed > 0 && c.free > c.surplus) contested += Math.min(c.free - Math.max(0, c.surplus), n.target);
  const claimedBy = Object.entries(cl.donor).filter(([w, q]) => q > 0 && legs.some(l => l.from === w) || (q > 0 && cands.some(c => c.w === w && c.free > 0))).map(([w, q]) => ({ donor: w, claimedT: q }));
  return { districtId: d, grade: gr, dest, need: n.need, headroom: n.headroom, qty, unserved: n.need - qty, partial: n.need - qty > 0, legs, f: { lo: n.f.lo, mid: n.f.mid, hi: n.f.hi }, rateHi: n.rate, contested: contested > 0, claimedBy };
}
const sigOf = p => H.sha256(H.canonical({ q: p.qty, u: p.unserved, l: p.legs.map(l => [l.from, l.q, l.lots.map(a => [a.lotId, a.q])]) }));
const fingerprint = (s, p) => H.sha256(H.canonical(p.legs.map(l => ({ f: l.from, i: issuable(s, l.from, p.grade), lots: l.lots.map(a => { const x = lotsAt(s, l.from, p.grade).find(z => z.id === a.lotId); return [a.lotId, x ? x.qty : -1, !!s.lotStatus[a.lotId]]; }) }))));

/* ---------- guards (generalised from legacy canDispatch / canReceive) ---------- */
function conservation(s) {
  const out = { ok: true, grades: {} };
  for (const gr of S.GRADES) {
    const on = sum(Object.values(s.stock), w => sum(w[gr] || [], l => l.qty)), tr = sum(s.transit.filter(t => t.state === 'IN_TRANSIT' && t.grade === gr), t => t.qty), ch = channelQty(s, gr), exp = s.ledger[gr].opening + s.ledger[gr].adjustments;
    const ok = Math.abs(on + tr + ch - exp) < 1e-6; out.grades[gr] = { onHand: r(on), inTransit: r(tr), dealerChannel: ch, expected: r(exp), ok }; if (!ok) out.ok = false;
  }
  return out;
}
function canDispatch(s, p) {
  const R = []; if (!p || p.status !== 'APPROVED') return ['NOT_APPROVED'];
  if (s.simMin > p.approval.validUntilMin) R.push('APPROVAL_EXPIRED');
  if (p.approval.fp !== fingerprint(s, p)) R.push('STALE_AUTHORIZATION');
  if (!(p.qty > 0) || !p.legs.length) R.push('EMPTY_PLAN');
  if (new Set(p.legs.map(l => l.from)).size !== p.legs.length) R.push('DUP_DONOR');
  for (const l of p.legs) {
    if (!(l.q > 0) || !Number.isFinite(l.q)) R.push('EMPTY_PLAN');
    if (l.lots.some(a => !lotOk(s, a.lotId))) R.push('LOT_HOLD');
    if (s.routeHolds[corridor(l.from, p.dest)]) R.push('ROUTE_HOLD');
    if (l.lots.some(a => { const x = lotsAt(s, l.from, p.grade).find(z => z.id === a.lotId); return !x || x.qty < a.q; })) R.push('LOT_SHORT');
    if (issuable(s, l.from, p.grade) - l.q < dem(s, distOf(l.from), p.grade).mid / 14 * RESERVE_DAYS - 1e-9) R.push('RESERVE_BREACH');
  }
  if (sum(p.legs, l => l.q) !== p.qty) R.push('QTY_MISMATCH');
  if (!conservation(s).ok) R.push('CONSERVATION');
  return [...new Set(R)];
}
function canReceive(s, t) {
  const R = []; if (!t || t.state !== 'IN_TRANSIT') return ['NOT_IN_TRANSIT'];
  if (s.routeHolds[corridor(t.from, t.to)]) R.push('ROUTE_HOLD');
  if (t.lots.some(l => !lotOk(s, l.id))) R.push('LOT_HOLD');
  if (!(t.qty > 0)) R.push('EMPTY_PLAN');
  if (!conservation(s).ok) R.push('CONSERVATION');
  return R;
}

/* ---------- tasks, anomalies, plans ---------- */
function openTask(s, t) {
  const ex = Object.values(s.tasks).find(x => x.status === 'OPEN' && x.type === t.type && x.refId === t.refId); if (ex) return ex;
  s.taskSeq++; const id = 'TSK-' + pad(s.taskSeq); s.tasks[id] = Object.assign({ id, status: 'OPEN', createdMin: s.simMin }, t); return s.tasks[id];
}
const closeTasks = (s, type, refId, status = 'DONE') => Object.values(s.tasks).filter(x => x.status === 'OPEN' && x.type === type && x.refId === refId).forEach(x => { x.status = status; x.closedMin = s.simMin; });
function addAnomaly(s, a) {
  const ex = s.anomalies.find(x => x.type === a.type && x.ref === a.ref && x.status === 'OPEN'); if (ex) return ex;
  s.anomSeq++; const x = Object.assign({ id: 'ANM-' + pad(s.anomSeq), status: 'OPEN', atMin: s.simMin, reviewOnly: true }, a); s.anomalies.push(x); return x;
}
function setStatus(s, p, status, by, note) { p.status = status; p.history.push({ status, atMin: s.simMin, by, note: note || null }); }
function newPlan(s, p0, supersedes) {
  s.planSeq++; const id = 'PLN-' + pad(s.planSeq);
  const p = Object.assign({ id, version: supersedes ? (s.plans[supersedes].version || 1) + 1 : 1, status: 'PROPOSED', createdMin: s.simMin, supersedes: supersedes || null, history: [{ status: 'PROPOSED', atMin: s.simMin, by: 'FLOWOPT', note: null }], approval: null, recommendation: null }, p0);
  p.sig = sigOf(p0); s.plans[id] = p; return p;
}
/** Re-evaluate every district/grade; create or supersede PROPOSED/RECOMMENDED plans. APPROVED plans are never mutated. */
function autoPlan(s) {
  const out = { created: [], superseded: [] };
  for (const gr of S.GRADES) {
    /* Priority pass: lowest cover first, then largest need, then id (deterministic). Each plan claims donor stock and lots
       so that two districts can never both plan to spend the same surplus. Approved plans already reserve their donors via reservedFrom(). */
    const order = Object.keys(s.districts).map(d => { const w = whOf(d), n = needFor(s, d, gr), m = metrics(s, d, gr, 1); return { d, w, need: n.need, cover: m.cover }; })
      .sort((a, b) => a.cover - b.cover || b.need - a.need || (a.d < b.d ? -1 : 1));
    const approved = plansArr(s).filter(p => p.status === 'APPROVED' && p.grade === gr), claims = { donor: {}, lot: claimsOf(approved).lot };
    const addClaim = p => { const c = claimsOf([p]); for (const [k, v] of Object.entries(c.donor)) claims.donor[k] = (claims.donor[k] || 0) + v; for (const [k, v] of Object.entries(c.lot)) claims.lot[k] = (claims.lot[k] || 0) + v; };
    for (const { d, w: dest } of order) {
      const mine = plansArr(s).filter(p => p.dest === dest && p.grade === gr);
      if (mine.some(p => p.status === 'APPROVED' || p.status === 'IN_TRANSIT')) continue;
      const open = mine.filter(p => p.status === 'PROPOSED' || p.status === 'RECOMMENDED'), cand = buildPlan(s, d, gr, open[0] && open[0].id, null, claims);
      const retire = (p, why) => { setStatus(s, p, 'SUPERSEDED', 'FLOWOPT', why); ['TRANSFER_RECOMMEND', 'TRANSFER_APPROVE', 'PARTIAL_PLAN'].forEach(t => closeTasks(s, t, p.id, 'SUPERSEDED')); out.superseded.push(p.id); };
      if (!cand) { open.forEach(p => retire(p, 'NO_LONGER_NEEDED')); continue; }
      const sg = sigOf(cand); if (open.length && open[0].sig === sg) { open[0].contested = cand.contested; open[0].claimedBy = cand.claimedBy; addClaim(open[0]); continue; }
      const last = mine.filter(p => p.status === 'RETURNED' || p.status === 'REJECTED').pop(); if (!open.length && last && last.sig === sg) continue;
      const prev = open[0] ? open[0].id : null; open.forEach(p => retire(p, 'REPLANNED'));
      const p = newPlan(s, cand, prev); out.created.push(p.id); addClaim(p);
      if (p.qty > 0) openTask(s, { type: 'TRANSFER_RECOMMEND', ownerRole: 'district', refId: p.id, districtId: d, grade: gr });
      if (p.partial) openTask(s, { type: 'PARTIAL_PLAN', ownerRole: 'state', refId: p.id, districtId: d, grade: gr });
    }
  }
  return out;
}
function detectLate(s) {
  for (const t of s.transit) if (t.state === 'IN_TRANSIT' && s.simMin > t.etaMin + LATE_GRACE_MIN) {
    addAnomaly(s, { type: 'LATE_TRUCK', severity: 'review', ref: t.id, districtId: distOf(t.to), params: { transitId: t.id, hoursLate: Math.floor((s.simMin - t.etaMin) / 60) } });
    openTask(s, { type: 'ROUTE_REVIEW', ownerRole: 'qc', refId: t.id, districtId: distOf(t.to), grade: t.grade });
  }
}

/* ---------- ingestion pipeline ---------- */
function ctxOf(s) {
  return { hasDistrict: id => !!s.districts[id], hasNode: id => !!s.nodes[id], hasCase: id => !!s.cases[id], hasLot: id => lotExists(s, id), hasTransit: id => s.transit.some(t => t.id === id) };
}
function affected(s, env) {
  const p = env.payload || {}; let d = p.districtId, grades = p.grade ? [p.grade] : ['DAP'];
  if (p.nodeId && s.nodes[p.nodeId]) d = s.nodes[p.nodeId].districtId;
  if (p.caseId && s.cases[p.caseId]) d = s.cases[p.caseId].districtId;
  if (p.lotId) { grades = [lotGrade(p.lotId)]; const w = Object.keys(s.stock).find(k => Object.values(s.stock[k]).some(ls => ls.some(l => l.id === p.lotId))); if (w) d = distOf(w); }
  if (p.transitId) { const t = s.transit.find(x => x.id === p.transitId); if (t) { d = distOf(t.to); grades = [t.grade]; } }
  return { d, grades };
}
const NODES_BY_KIND = { SALES_VELOCITY: ['demand'], STOCK_COUNT: ['lot'], TRANSIT_STATUS: ['lot', 'receipt'], BOOKINGS: ['demand'], SOIL_RECORD: ['soil', 'rule'], CROP_SOWN_AREA: ['plot', 'demand'], RAINFALL_FORECAST: ['weather', 'demand'], CROP_STATS: ['plot'], LOT_RESULT: ['lot'], SERVICE_REQUEST: [], GEO_REF: [] };

function ingest(s, env) {
  const rec = Object.assign({}, env, { status: 'ACCEPTED', reason: null, ingestedMin: s.simMin, pipeline: [] });
  const done = (status, reason, extra) => { rec.status = status; rec.reason = reason; Object.assign(rec, extra || {}); s.envelopes.push(rec); return rec; };
  const v = A.validate(env.sourceId, env.kind, env.payload, ctxOf(s));
  if (!v.errors.length && env.asOfMin > s.simMin + 5) v.errors.push('FUTURE_DATED');
  if (v.errors.length) { addAnomaly(s, { type: 'INVALID_ENVELOPE', severity: 'review', ref: env.id, params: { sourceId: env.sourceId, kind: env.kind, errors: v.errors } }); rec.pipeline.push({ step: 'VALIDATION', result: 'INVALID', errors: v.errors }); return done('QUARANTINED', 'INVALID', { errors: v.errors }); }
  rec.norm = v.norm; rec.pipeline.push({ step: 'VALIDATION', result: 'VALID', units: env.payload.unit || null });
  const prior = s.applied[env.dedupKey];
  if (prior) {
    if (prior.hash === env.payloadHash) { rec.pipeline.push({ step: 'DEDUPLICATION', result: 'DUPLICATE_OF', of: prior.envId }); return done('DUPLICATE_SUPPRESSED', 'DUPLICATE', { duplicateOf: prior.envId }); }
    addAnomaly(s, { type: 'CONFLICT', severity: 'high', ref: env.id, params: { sourceId: env.sourceId, kind: env.kind, entityId: env.entityId, conflictsWith: prior.envId } });
    rec.pipeline.push({ step: 'DEDUPLICATION', result: 'CONFLICT', with: prior.envId }); return done('QUARANTINED', 'CONFLICT', { conflictsWith: prior.envId });
  }
  s.applied[env.dedupKey] = { hash: env.payloadHash, envId: env.id };
  const slaMin = A.SOURCES[env.sourceId].kinds[env.kind] * 60, age = s.simMin - env.asOfMin;
  if (age > slaMin) {
    addAnomaly(s, { type: 'STALE_SOURCE', severity: 'review', ref: env.id, params: { sourceId: env.sourceId, kind: env.kind, ageH: Math.floor(age / 60), slaH: slaMin / 60 } });
    const a = affected(s, env);
    if (env.kind === 'SOIL_RECORD') openTask(s, { type: 'SOIL_RETEST', ownerRole: 'district', refId: env.payload.caseId, districtId: a.d, grade: 'DAP' });
    rec.pipeline.push({ step: 'FRESHNESS', result: 'STALE', ageH: Math.floor(age / 60), slaH: slaMin / 60 }); return done('QUARANTINED', 'STALE');
  }
  const lk = 'L|' + env.sourceId + '|' + env.kind + '|' + env.entityId;
  if (s.applied[lk] !== undefined && env.asOfMin < s.applied[lk]) { rec.pipeline.push({ step: 'ORDERING', result: 'SUPERSEDED' }); return done('QUARANTINED', 'SUPERSEDED'); }
  s.applied[lk] = env.asOfMin; rec.pipeline.push({ step: 'FRESHNESS', result: 'FRESH', ageH: Math.floor(age / 60), slaH: slaMin / 60 });
  const a = affected(s, env), before = a.grades.map(gr => a.d && s.districts[a.d] ? dem(s, a.d, gr) : null), tasksBefore = new Set(Object.keys(s.tasks));
  applyAccepted(s, env, v.norm);
  s.freshness[env.sourceId] = s.freshness[env.sourceId] || {}; s.freshness[env.sourceId][env.kind] = { asOfMin: env.asOfMin, envId: env.id };
  rec.pipeline.push({ step: 'FARMGRAPH_JOIN', districtId: a.d || null, nodes: NODES_BY_KIND[env.kind] || [] });
  if ((env.kind === 'SOIL_RECORD' || env.kind === 'CROP_SOWN_AREA') && a.d) {
    Object.values(s.cases).filter(c => c.districtId === a.d && (!env.payload.caseId || c.id === env.payload.caseId)).forEach(c => { const n = nutrient(s, c); rec.pipeline.push({ step: 'NUTRIENT_RECOMPUTE', caseId: c.id, status: n.status, ok: !!n.ok, dapKgPerHa: n.ok ? r(n.dap / c.areaHa) : null }); });
  }
  if (a.d && s.districts[a.d]) a.grades.forEach((gr, i) => { const after = dem(s, a.d, gr); rec.pipeline.push({ step: 'DEMAND_RECOMPUTE', districtId: a.d, grade: gr, p50Before: before[i].mid, p50After: after.mid, p90Before: before[i].hi, p90After: after.hi }); });
  const ap = autoPlan(s);
  if (a.d && s.districts[a.d]) a.grades.forEach(gr => { const n = needFor(s, a.d, gr); rec.pipeline.push({ step: 'FLOWOPT_EVALUATED', districtId: a.d, grade: gr, need: n.need, plans: ap.created, superseded: ap.superseded }); });
  const opened = Object.keys(s.tasks).filter(k => !tasksBefore.has(k)); if (opened.length) rec.pipeline.push({ step: 'TASKS_OPENED', tasks: opened });
  return done('ACCEPTED', null);
}
function replaceItem(x, item) { x.items = x.items.filter(i => !(i.kind === item.kind && i.entity === item.entity)); x.items.push(item); }
function applyAccepted(s, env, norm) {
  const p = env.payload, sg = (d, gr) => { s.signals[d] = s.signals[d] || {}; return (s.signals[d][gr] = s.signals[d][gr] || { items: [], farmHa: 0 }); };
  switch (env.kind) {
    case 'SALES_VELOCITY': replaceItem(sg(p.districtId, p.grade), { envId: env.id, kind: env.kind, entity: env.entityId, effect: norm.changePct });
      if (norm.changePct > 30) addAnomaly(s, { type: 'SALES_SPIKE', severity: 'review', ref: env.id, districtId: p.districtId, params: { grade: p.grade, changePct: norm.changePct } }); break;
    case 'BOOKINGS': replaceItem(sg(p.districtId, p.grade), { envId: env.id, kind: env.kind, entity: env.entityId, effect: norm.qtyT }); break;
    case 'RAINFALL_FORECAST': replaceItem(sg(p.districtId, 'DAP'), { envId: env.id, kind: env.kind, entity: env.entityId, effect: r(0.3 * norm.rainfallDevPct) }); break;
    case 'CROP_SOWN_AREA': sg(p.districtId, 'DAP').farmHa = norm.hectares; break;
    case 'SOIL_RECORD': { const c = s.cases[p.caseId]; c.soil = { sampleId: p.sampleId, asOfMin: env.asOfMin, envId: env.id }; if (soilStatus(s, c) === 'FRESH') closeTasks(s, 'SOIL_RETEST', c.id); break; }
    case 'STOCK_COUNT': {
      if (!s.stock[p.nodeId]) { if (s.dealerStock[p.nodeId]) s.dealerStock[p.nodeId][p.grade] = norm.qtyT; break; }
      const book = onHand(s, p.nodeId, p.grade), ref = p.nodeId + ':' + p.grade;
      if (Math.abs(norm.qtyT - book) / Math.max(1, book) > 0.005) {
        s.provisional[p.nodeId] = s.provisional[p.nodeId] || {}; s.provisional[p.nodeId][p.grade] = norm.qtyT;
        addAnomaly(s, { type: 'STOCK_MISMATCH', severity: norm.qtyT < book ? 'high' : 'review', ref, districtId: distOf(p.nodeId), params: { nodeId: p.nodeId, grade: p.grade, reportedT: norm.qtyT, ledgerT: book } });
        openTask(s, { type: 'COUNT_RECONCILE', ownerRole: 'dealer', refId: ref, districtId: distOf(p.nodeId), grade: p.grade });
      } else { if (s.provisional[p.nodeId]) delete s.provisional[p.nodeId][p.grade]; closeTasks(s, 'COUNT_RECONCILE', ref); }
      break; }
    case 'TRANSIT_STATUS': { const t = s.transit.find(x => x.id === p.transitId); t.lastStatus = { status: p.status, hoursLate: p.hoursLate || 0, envId: env.id, atMin: s.simMin };
      if (p.status === 'DELAYED' && t.state === 'IN_TRANSIT') { addAnomaly(s, { type: 'LATE_TRUCK', severity: 'review', ref: t.id, districtId: distOf(t.to), params: { transitId: t.id, hoursLate: p.hoursLate || 0 } }); openTask(s, { type: 'ROUTE_REVIEW', ownerRole: 'qc', refId: t.id, districtId: distOf(t.to), grade: t.grade }); } break; }
    case 'LOT_RESULT':
      if (p.result === 'FAIL') {
        s.lotStatus[p.lotId] = { status: 'FLAGGED', by: 'RAJAGRIQC', envId: env.id, atMin: s.simMin, sampleRef: p.sampleRef };
        addAnomaly(s, { type: 'QC_FAIL', severity: 'high', ref: p.lotId, params: { lotId: p.lotId, sampleRef: p.sampleRef } });
        openTask(s, { type: 'QC_REVIEW', ownerRole: 'qc', refId: p.lotId, districtId: null, grade: lotGrade(p.lotId) });
      } break;
    case 'SERVICE_REQUEST': { s.serviceRequests[p.districtId] = s.serviceRequests[p.districtId] || {}; s.serviceRequests[p.districtId][p.category] = (s.serviceRequests[p.districtId][p.category] || 0) + p.count; break; }
    default: break;
  }
}

/* ---------- role actions ---------- */
const ok = extra => ({ ok: true, extra }), no = (reason, detail) => ({ ok: false, reason, detail });
function postAdjust(s, w, gr, target) {
  const lots = lotsAt(s, w, gr); let diff = target - sum(lots, l => l.qty);
  if (diff > 0) lots[lots.length - 1].qty += diff; else { for (let i = lots.length - 1; i >= 0 && diff < 0; i--) { const t = Math.min(lots[i].qty, -diff); lots[i].qty -= t; diff += t; } s.stock[w][gr] = lots.filter(l => l.qty > 0); }
  return target;
}
function doReceive(s, trId) {
  const t = s.transit.find(x => x.id === trId); if (!t) return no('TRANSIT_UNKNOWN');
  const R = canReceive(s, t); if (R.length) return no(R[0], R);
  const d = distOf(t.to), before = metrics(s, d, t.grade, 1);
  const dest = lotsAt(s, t.to, t.grade); for (const l of t.lots) { const x = dest.find(z => z.id === l.id); if (x) x.qty += l.qty; else dest.push({ id: l.id, qty: l.qty }); }
  t.state = 'RECEIVED'; t.receivedMin = s.simMin; closeTasks(s, 'RECEIPT', t.id);
  const pl = s.plans[t.planId]; if (pl && s.transit.filter(x => x.planId === pl.id).every(x => x.state === 'RECEIVED')) setStatus(s, pl, 'RECEIVED', 'dealer', null);
  const c = conservation(s); autoPlan(s); const after = metrics(s, d, t.grade, 1);
  s.receipts[t.id] = { id: 'RCP-' + t.id.slice(3), transitId: t.id, planId: t.planId, from: t.from, to: t.to, grade: t.grade, qty: t.qty, atMin: s.simMin, lots: t.lots, coverBefore: r(before.cover), coverAfter: r(after.cover), riskBefore: before.risk, riskAfter: after.risk, conservationOk: c.ok, destStockAfter: after.stock };
  return ok({ transitId: t.id, planId: t.planId });
}
function doDispatch(s, planId) {
  const p = s.plans[planId]; if (!p) return no('PLAN_UNKNOWN'); const R = canDispatch(s, p); if (R.length) return no(R[0], R);
  p.legs.forEach((l, i) => {
    const trId = `TR-${p.id}-${i + 1}`, lots = lotsAt(s, l.from, p.grade);
    for (const a of l.lots) { const x = lots.find(z => z.id === a.lotId); x.qty -= a.q; } s.stock[l.from][p.grade] = lots.filter(x => x.qty > 0);
    s.transit.push({ id: trId, planId: p.id, grade: p.grade, from: l.from, to: p.dest, qty: l.q, lots: l.lots.map(a => ({ id: a.lotId, qty: a.q })), dispatchedMin: s.simMin, etaMin: s.simMin + TRANSIT_MIN, route: { status: 'NORMAL' }, state: 'IN_TRANSIT' });
    openTask(s, { type: 'RECEIPT', ownerRole: 'warehouse', refId: trId, districtId: p.districtId, grade: p.grade });
  });
  closeTasks(s, 'DISPATCH', p.id); setStatus(s, p, 'IN_TRANSIT', 'dealer', null); autoPlan(s);
  return ok({ planId: p.id });
}
/* ---------- last mile: warehouse stock -> authorised dealer -> dealer dispatch -> dealer receipt -> shelf -> farmer booking -> collection ----------
 * Every quantity moves through the same ledger as the warehouse transfers, so conservation() covers the whole chain. A warehouse
 * receipt (doReceive) never touches dealer shelves: shelf stock appears only when a dealer receipt is recorded here. */
const nonEmpty = v => v != null && String(v).trim().length >= 3;
function doAllocateDealer(s, p) {
  const dn = s.nodes[p.dealerId]; if (!dn || dn.type !== 'dealer') return no('ENTITY_UNKNOWN'); if (!S.GRADES.includes(p.grade)) return no('ENTITY_UNKNOWN');
  const q = Number(p.qty); if (!(q > 0) || !Number.isFinite(q) || q > 1000) return no('BAD_QTY');
  const w = whOf(dn.districtId), free = r3(issuable(s, w, p.grade) - reservedFrom(s, w, p.grade)); if (q > free + 1e-9) return no('OVER_ALLOCATION', { freeT: Math.max(0, free) });
  s.lm.allocSeq++; const id = 'ALC-' + pad(s.lm.allocSeq);
  s.lm.allocs[id] = { id, dealerId: p.dealerId, districtId: dn.districtId, wh: w, grade: p.grade, qty: r3(q), dispatched: 0, n: 0, status: 'AUTHORISED', createdMin: s.simMin, note: nonEmpty(p.note) ? String(p.note).slice(0, 280) : null };
  openTask(s, { type: 'DEALER_DISPATCH', ownerRole: 'warehouse', refId: id, districtId: dn.districtId, grade: p.grade }); return ok({ allocId: id, dealerId: p.dealerId, qtyT: r3(q) });
}
function doDispatchDealer(s, p) {
  const a = s.lm.allocs[p.allocId]; if (!a) return no('ALLOC_UNKNOWN'); if (a.status !== 'AUTHORISED' && a.status !== 'PARTIAL') return no('BAD_STATE');
  const rem = r3(a.qty - a.dispatched), want = p.qty == null ? rem : Number(p.qty); if (!(want > 0) || !Number.isFinite(want) || want > rem + 1e-9) return no('BAD_QTY');
  const approved = plansArr(s).filter(x => x.status === 'APPROVED' && x.grade === a.grade), held = lotsAt(s, a.wh, a.grade).some(l => !lotOk(s, l.id));
  const avail = Math.max(0, r3(issuable(s, a.wh, a.grade) - planReserved(s, a.wh, a.grade))), q = r3(Math.min(want, avail));
  if (s.routeHolds[corridor(a.wh, a.dealerId)]) return no('ROUTE_HOLD'); if (!(q > 0)) return no(held ? 'LOT_HOLD' : 'NO_STOCK');
  const lots = allocate(s, a.wh, a.grade, q, claimsOf(approved).lot), got = r3(sum(lots, x => x.q)); if (!(got > 0)) return no(held ? 'LOT_HOLD' : 'NO_STOCK');
  const wl = lotsAt(s, a.wh, a.grade); for (const x of lots) { const l = wl.find(z => z.id === x.lotId); l.qty = r3(l.qty - x.q); } s.stock[a.wh][a.grade] = wl.filter(l => l.qty > 1e-9);
  a.n++; a.dispatched = r3(a.dispatched + got); a.status = a.dispatched >= a.qty - 1e-9 ? 'DISPATCHED' : 'PARTIAL'; if (a.status === 'DISPATCHED') closeTasks(s, 'DEALER_DISPATCH', a.id);
  const id = 'DLV-' + a.id + '-' + a.n; s.lm.dtransit.push({ id, allocId: a.id, grade: a.grade, from: a.wh, to: a.dealerId, qty: got, lots: lots.map(x => ({ id: x.lotId, qty: x.q })), dispatchedMin: s.simMin, etaMin: s.simMin + DEALER_TRANSIT_MIN, state: 'IN_TRANSIT', acceptedQty: 0, rejectedQty: 0 });
  openTask(s, { type: 'DEALER_RECEIPT', ownerRole: 'dealer', refId: id, districtId: a.districtId, grade: a.grade }); autoPlan(s);
  return ok({ allocId: a.id, dtId: id, qtyT: got, shortT: r3(want - got) });
}
function doReceiveDealer(s, p) {
  const d = s.lm.dtransit.find(x => x.id === p.dtId); if (!d) return no('DTRANSIT_UNKNOWN'); if (d.state !== 'IN_TRANSIT') return no('NOT_IN_TRANSIT');
  const acc = p.acceptQty == null ? d.qty : Number(p.acceptQty); if (!Number.isFinite(acc) || acc < 0 || acc > d.qty + 1e-9) return no('BAD_QTY');
  const rej = r3(d.qty - acc); if (rej > 0 && !nonEmpty(p.note)) return no('NOTE_REQUIRED');
  if (acc > 0 && d.lots.some(l => !lotOk(s, l.id))) return no('LOT_HOLD'); if (acc > 0 && s.routeHolds[corridor(d.from, d.to)]) return no('ROUTE_HOLD');
  let left = r3(acc); const back = d.lots.map(l => { const t = Math.min(left, l.qty); left = r3(left - t); return { id: l.id, qty: r3(l.qty - t) }; }).filter(l => l.qty > 1e-9);
  const wl = lotsAt(s, d.from, d.grade); for (const l of back) { const x = wl.find(z => z.id === l.id); if (x) x.qty = r3(x.qty + l.qty); else wl.push({ id: l.id, qty: l.qty }); }
  d.state = rej === 0 ? 'RECEIVED' : acc === 0 ? 'REJECTED' : 'PARTIAL_RECEIVED'; d.acceptedQty = r3(acc); d.rejectedQty = rej; d.receivedMin = s.simMin; d.rejectNote = rej > 0 ? String(p.note).slice(0, 280) : null;
  if (acc > 0) { s.lm.shelf[d.to] = s.lm.shelf[d.to] || {}; s.lm.shelf[d.to][d.grade] = r3(shelfOf(s, d.to, d.grade) + acc); putShelfLots(s, d.to, d.grade, d.lots.map(l => ({ id: l.id, qty: r3(l.qty - ((back.find(b => b.id === l.id) || {}).qty || 0)) }))); }
  closeTasks(s, 'DEALER_RECEIPT', d.id); autoPlan(s); return ok({ dtId: d.id, acceptedT: d.acceptedQty, rejectedT: rej });
}
function doBook(s, p, ev) {
  const dn = s.nodes[p.dealerId], c = s.cases[p.farmerRef]; if (!dn || dn.type !== 'dealer' || !c || !S.GRADES.includes(p.grade)) return no('ENTITY_UNKNOWN');
  if (c.districtId !== dn.districtId) return no('OUT_OF_DISTRICT'); const bags = Number(p.bags); if (!Number.isInteger(bags) || bags < 1 || bags > MAX_BAGS) return no('BAD_QTY');
  if (Object.values(s.lm.bookings).some(b => b.farmerRef === p.farmerRef && b.grade === p.grade && b.status === 'BOOKED')) return no('DUPLICATE_BOOKING');
  const q = r3(bags * BAG_T), free = shelfFree(s, p.dealerId, p.grade); if (q > free + 1e-9) return no('INSUFFICIENT_SHELF', { availableT: Math.max(0, free), availableBags: Math.max(0, Math.floor(free / BAG_T + 1e-9)) });
  if (ev && ev.rules >= 2 && q > shelfSellable(s, p.dealerId, p.grade) + 1e-9) return no('LOT_HOLD', { heldT: shelfHeld(s, p.dealerId, p.grade), availableT: shelfSellable(s, p.dealerId, p.grade), availableBags: Math.max(0, Math.floor(shelfSellable(s, p.dealerId, p.grade) / BAG_T + 1e-9)) });
  s.lm.bookSeq++; const id = 'BKG-' + pad(s.lm.bookSeq); s.lm.bookings[id] = { id, farmerRef: p.farmerRef, dealerId: p.dealerId, districtId: dn.districtId, grade: p.grade, bags, qtyT: q, status: 'BOOKED', atMin: s.simMin };
  return ok({ bookingId: id, qtyT: q });
}
function doCollect(s, p, ev) {
  const b = s.lm.bookings[p.bookingId]; if (!b) return no('BOOKING_UNKNOWN'); if (b.status !== 'BOOKED') return no('BAD_STATE');
  if (shelfOf(s, b.dealerId, b.grade) + 1e-9 < b.qtyT) return no('INSUFFICIENT_SHELF');
  if (ev && ev.rules >= 2 && shelfOf(s, b.dealerId, b.grade) - shelfHeld(s, b.dealerId, b.grade) + 1e-9 < b.qtyT) return no('LOT_HOLD', { heldT: shelfHeld(s, b.dealerId, b.grade) });
  takeShelfLots(s, b.dealerId, b.grade, b.qtyT); s.lm.shelf[b.dealerId][b.grade] = r3(shelfOf(s, b.dealerId, b.grade) - b.qtyT); s.lm.collected[b.grade] = r3((s.lm.collected[b.grade] || 0) + b.qtyT); b.status = 'COLLECTED'; b.collectedMin = s.simMin; return ok({ bookingId: b.id, qtyT: b.qtyT });
}
const planDo = (fn) => (s, p, role) => { const pl = s.plans[p.planId]; return pl ? fn(s, pl, p, role) : no('PLAN_UNKNOWN'); };
const ACTIONS = {
  recommend_plan: { roles: ['district'], key: p => 'recommend:' + p.planId, run: planDo((s, pl, p) => {
    if (pl.status !== 'PROPOSED') return no('BAD_STATE'); if (!p.note || String(p.note).trim().length < 3) return no('NOTE_REQUIRED');
    pl.recommendation = { note: String(p.note).slice(0, 280), atMin: s.simMin }; setStatus(s, pl, 'RECOMMENDED', 'district', pl.recommendation.note); closeTasks(s, 'TRANSFER_RECOMMEND', pl.id);
    openTask(s, { type: 'TRANSFER_APPROVE', ownerRole: 'state', refId: pl.id, districtId: pl.districtId, grade: pl.grade }); return ok({ planId: pl.id }); }) },
  return_plan: { roles: ['district'], key: p => 'return:' + p.planId, run: planDo((s, pl, p) => {
    if (pl.status !== 'PROPOSED' && pl.status !== 'RECOMMENDED') return no('BAD_STATE'); if (!p.note || String(p.note).trim().length < 3) return no('NOTE_REQUIRED');
    setStatus(s, pl, 'RETURNED', 'district', String(p.note).slice(0, 280)); ['TRANSFER_RECOMMEND', 'TRANSFER_APPROVE', 'PARTIAL_PLAN'].forEach(t => closeTasks(s, t, pl.id)); return ok({ planId: pl.id }); }) },
  approve_plan: { roles: ['state'], key: p => 'approve:' + p.planId, run: planDo((s, pl) => {
    if (pl.status !== 'RECOMMENDED') return no('BAD_STATE'); if (!(pl.qty > 0)) return no('EMPTY_PLAN');
    const probe = Object.assign({}, pl, { status: 'APPROVED', approval: { validUntilMin: s.simMin + TTL_MIN, fp: null } }); probe.approval.fp = fingerprint(s, probe);
    const R = canDispatch(s, probe); if (R.length) return no(R[0], R);
    pl.approval = { by: 'state', atMin: s.simMin, validUntilMin: s.simMin + TTL_MIN, fp: probe.approval.fp }; setStatus(s, pl, 'APPROVED', 'state', null);
    closeTasks(s, 'TRANSFER_APPROVE', pl.id); openTask(s, { type: 'DISPATCH', ownerRole: 'warehouse', refId: pl.id, districtId: pl.districtId, grade: pl.grade }); return ok({ planId: pl.id }); }) },
  reject_plan: { roles: ['state'], key: p => 'reject:' + p.planId, run: planDo((s, pl, p) => {
    if (!['PROPOSED', 'RECOMMENDED', 'APPROVED'].includes(pl.status)) return no('BAD_STATE'); if (!p.note || String(p.note).trim().length < 3) return no('NOTE_REQUIRED');
    setStatus(s, pl, 'REJECTED', 'state', String(p.note).slice(0, 280)); ['TRANSFER_RECOMMEND', 'TRANSFER_APPROVE', 'DISPATCH', 'PARTIAL_PLAN'].forEach(t => closeTasks(s, t, pl.id)); return ok({ planId: pl.id }); }) },
  revalidate_plan: { roles: ['state'], key: null, run: planDo((s, pl) => {
    if (pl.status !== 'APPROVED') return no('BAD_STATE'); const cand = buildPlan(s, pl.districtId, pl.grade, pl.id);
    setStatus(s, pl, 'SUPERSEDED', 'state', 'REVALIDATE'); closeTasks(s, 'DISPATCH', pl.id, 'SUPERSEDED');
    if (cand) { const np = newPlan(s, cand, pl.id); openTask(s, { type: 'TRANSFER_RECOMMEND', ownerRole: 'district', refId: np.id, districtId: pl.districtId, grade: pl.grade }); if (np.partial) openTask(s, { type: 'PARTIAL_PLAN', ownerRole: 'state', refId: np.id, districtId: pl.districtId, grade: pl.grade }); return ok({ planId: np.id }); }
    return ok({ planId: null }); }) },
  dispatch: { roles: ['dealer', 'warehouse'], queueable: true, key: p => 'dispatch:' + p.planId, run: (s, p) => doDispatch(s, p.planId) },
  receive: { roles: ['dealer', 'warehouse'], queueable: true, key: p => 'receive:' + p.transitId, run: (s, p) => doReceive(s, p.transitId) },
  reconcile_count: { roles: ['dealer', 'warehouse'], queueable: true, key: null, run: (s, p) => {
    const q = s.provisional[p.nodeId] && s.provisional[p.nodeId][p.grade]; if (q == null) return no('NOTHING_TO_RECONCILE');
    const book = onHand(s, p.nodeId, p.grade); postAdjust(s, p.nodeId, p.grade, q); s.ledger[p.grade].adjustments = r(s.ledger[p.grade].adjustments + (q - book));
    delete s.provisional[p.nodeId][p.grade]; closeTasks(s, 'COUNT_RECONCILE', p.nodeId + ':' + p.grade); autoPlan(s); return ok({ nodeId: p.nodeId, deltaT: r(q - book) }); } },
  set_offline: { roles: ['dealer'], key: null, run: (s, p) => { s.offline.dealer = !!p.offline; return ok({ offline: !!p.offline }); } },
  sync_queue: { roles: ['dealer'], key: null, run: (s, p, role, ev) => {
    if (s.offline.dealer) return no('DEVICE_OFFLINE'); const q = (s.offlineQueue.dealer || []).slice(); s.offlineQueue.dealer = [];
    q.forEach(e => handleAction(s, { seq: ev.seq, role: 'dealer', action: e.action, params: e.params, fromQueue: true, via: e.origin || 'DEVICE_QUEUE' })); return ok({ processed: q.length }); } },
  hold_lot: { roles: ['qc'], key: null, run: (s, p) => {
    if (!lotExists(s, p.lotId)) return no('ENTITY_UNKNOWN'); if (!p.reason || String(p.reason).trim().length < 3) return no('NOTE_REQUIRED');
    s.lotStatus[p.lotId] = { status: 'HELD', by: 'qc', reason: String(p.reason).slice(0, 280), atMin: s.simMin }; closeTasks(s, 'QC_REVIEW', p.lotId); autoPlan(s); return ok({ lotId: p.lotId }); } },
  clear_lot: { roles: ['qc'], key: null, run: (s, p) => {
    const x = s.lotStatus[p.lotId]; if (!x || x.status === 'CLEARED') return no('NOTHING_TO_CLEAR');
    if (!p.note || String(p.note).trim().length < 3 || !p.sampleRef || String(p.sampleRef).trim().length < 3) return no('REVIEW_EVIDENCE_REQUIRED');
    s.lotStatus[p.lotId] = { status: 'CLEARED', by: 'qc', note: String(p.note).slice(0, 280), sampleRef: String(p.sampleRef).slice(0, 60), atMin: s.simMin }; closeTasks(s, 'QC_REVIEW', p.lotId); autoPlan(s); return ok({ lotId: p.lotId }); } },
  hold_route: { roles: ['qc'], key: null, run: (s, p) => {
    if (!s.nodes[p.from] || !s.nodes[p.to]) return no('ENTITY_UNKNOWN'); if (!p.reason || String(p.reason).trim().length < 3) return no('NOTE_REQUIRED');
    s.routeHolds[corridor(p.from, p.to)] = { by: 'qc', reason: String(p.reason).slice(0, 280), atMin: s.simMin };
    s.transit.filter(t => t.from === p.from && t.to === p.to && t.state === 'IN_TRANSIT').forEach(t => { t.route.status = 'HELD'; closeTasks(s, 'ROUTE_REVIEW', t.id); }); return ok({ corridor: corridor(p.from, p.to) }); } },
  clear_route: { roles: ['qc'], key: null, run: (s, p) => {
    const k = corridor(p.from, p.to); if (!s.routeHolds[k]) return no('NOTHING_TO_CLEAR'); if (!p.note || String(p.note).trim().length < 3) return no('REVIEW_EVIDENCE_REQUIRED');
    delete s.routeHolds[k]; s.transit.filter(t => t.from === p.from && t.to === p.to).forEach(t => { if (t.route.status === 'HELD') t.route.status = 'NORMAL'; closeTasks(s, 'ROUTE_REVIEW', t.id); }); return ok({ corridor: k }); } },
  ack_anomaly: { roles: ['district', 'state', 'qc', 'dealer', 'warehouse'], key: null, run: (s, p) => { const a = s.anomalies.find(x => x.id === p.anomId); if (!a || a.status !== 'OPEN') return no('NOTHING_TO_ACK'); a.status = 'ACK'; a.ackMin = s.simMin; return ok({ anomId: a.id }); } },
  request_refresh: { roles: ['district'], key: null, run: (s, p) => {
    const c = s.cases[p.caseId]; if (!c) return no('ENTITY_UNKNOWN'); if (soilStatus(s, c) === 'FRESH') return no('ALREADY_FRESH');
    s.refreshSeq = (s.refreshSeq || 0) + 1;
    const env = A.makeEnvelope({ id: 'ENV-REFRESH-' + pad(s.refreshSeq), sourceId: 'SHC_STCR', kind: 'SOIL_RECORD', payload: { caseId: c.id, sampleId: 'SHC-SYN-' + c.districtId + '-R' + s.refreshSeq }, asOfMin: s.simMin - 12 * 1440, replay: 'simulated-refresh' });
    const rec = ingest(s, env); return rec.status === 'ACCEPTED' ? ok({ caseId: c.id, envId: env.id }) : no('REFRESH_' + rec.status); } },
  allocate_dealer: { roles: ['district'], key: null, run: (s, p) => doAllocateDealer(s, p) },
  dispatch_dealer: { roles: ['warehouse'], key: null, run: (s, p) => doDispatchDealer(s, p) },
  close_allocation: { roles: ['district', 'warehouse'], key: p => 'closealloc:' + p.allocId, run: (s, p) => {
    const a = s.lm.allocs[p.allocId]; if (!a) return no('ALLOC_UNKNOWN'); if (a.status !== 'AUTHORISED' && a.status !== 'PARTIAL') return no('BAD_STATE');
    a.status = a.dispatched > 0 ? 'CLOSED_SHORT' : 'CANCELLED'; a.releasedT = r3(a.qty - a.dispatched); closeTasks(s, 'DEALER_DISPATCH', a.id); autoPlan(s); return ok({ allocId: a.id, releasedT: a.releasedT }); } },
  receive_dealer: { roles: ['dealer'], key: p => 'dreceive:' + p.dtId, run: (s, p) => doReceiveDealer(s, p) },
  reconcile_shelf: { roles: ['dealer'], key: null, run: (s, p) => {
    const dn = s.nodes[p.dealerId]; if (!dn || dn.type !== 'dealer' || !S.GRADES.includes(p.grade)) return no('ENTITY_UNKNOWN'); const q = Number(p.countedT);
    if (!Number.isFinite(q) || q < 0) return no('BAD_QTY'); if (q + 1e-9 < bookedOpen(s, p.dealerId, p.grade)) return no('BELOW_BOOKINGS');
    const book = shelfOf(s, p.dealerId, p.grade), diff = r3(q - book); s.lm.shelf[p.dealerId] = s.lm.shelf[p.dealerId] || {}; s.lm.shelf[p.dealerId][p.grade] = r3(q);
    if (diff < 0) takeShelfLots(s, p.dealerId, p.grade, -diff); else if (diff > 0) putShelfLots(s, p.dealerId, p.grade, [{ id: 'UNTRACED', qty: diff }]);
    s.ledger[p.grade].adjustments = r3(s.ledger[p.grade].adjustments + diff); return ok({ dealerId: p.dealerId, deltaT: diff }); } },
  book: { roles: ['farmer'], key: null, run: (s, p, role, ev) => doBook(s, p, ev) },
  collect: { roles: ['farmer'], key: p => 'collect:' + p.bookingId, run: (s, p, role, ev) => doCollect(s, p, ev) },
  cancel_booking: { roles: ['farmer'], key: p => 'cancelbk:' + p.bookingId, run: (s, p) => { const b = s.lm.bookings[p.bookingId]; if (!b) return no('BOOKING_UNKNOWN'); if (b.status !== 'BOOKED') return no('BAD_STATE'); b.status = 'CANCELLED'; b.cancelledMin = s.simMin; return ok({ bookingId: b.id }); } },
  farmer_ack: { roles: ['farmer'], key: p => 'farmer_ack:' + (p.transitId || p.planId), run: (s, p) => ok({ ref: p.transitId || p.planId }) },
};
const ROLES = ['all', 'state', 'district', 'warehouse', 'dealer', 'qc', 'farmer'];

function pushAudit(s, row) { row.n = s.audit.length + 1; row.atMin = s.simMin; s.audit.push(row); return row; }
function handleAction(s, ev) {
  const def = ACTIONS[ev.action], actor = { role: ev.role, preview: true, scripted: !!ev.scripted };
  const refs = Object.assign({}, ev.params || {}); const mk = (outcome, reason, extra) => pushAudit(s, Object.assign({ seq: ev.seq, type: 'ACTION', actor, action: ev.action, outcome, reason, refs, via: ev.via || null }, extra || {}));
  if (!def) return mk('REJECTED', 'UNKNOWN_ACTION');
  if (!def.roles.includes(ev.role)) return mk('REJECTED', 'ROLE_NOT_PERMITTED');
  const key = def.key && def.key(ev.params || {});
  if (def.queueable && s.offline.dealer && !ev.fromQueue) {
    s.offlineQueue.dealer = s.offlineQueue.dealer || [];
    if (s.offlineQueue.dealer.some(q => q.key === key)) return mk('SUPPRESSED', 'DUPLICATE_QUEUED');
    s.offlineQueue.dealer.push({ key, action: ev.action, params: ev.params, queuedMin: s.simMin, origin: 'DEALER_DEVICE' }); return mk('QUEUED', 'OFFLINE_QUEUE');
  }
  if (key && s.idem[key]) return mk('SUPPRESSED', 'DUPLICATE_IDEMPOTENT');
  const res = def.run(s, ev.params || {}, ev.role, ev);
  if (!res.ok) return mk('REJECTED', res.reason, { detail: res.detail || null });
  if (key) s.idem[key] = ev.seq; return mk('ACCEPTED', 'OK', { result: res.extra || null });
}

/* ---------- reducer ---------- */
function createState() {
  const s = S.buildSeedState(); s.offline = { dealer: false }; s.offlineQueue = { dealer: [] };
  s.lm = { allocSeq: 0, allocs: {}, dtransit: [], shelf: {}, shelfLots: {}, bookSeq: 0, bookings: {}, collected: Object.fromEntries(S.GRADES.map(g => [g, 0])) };
  s.plans['PLN-SEED-1'] = { id: 'PLN-SEED-1', version: 1, seed: true, districtId: 'AJM', grade: 'DAP', dest: 'WH-AJM', status: 'IN_TRANSIT', need: 60, qty: 60, unserved: 0, partial: false, legs: [{ from: 'WH-KOT', q: 60, rate: 0, after: 0, lots: [{ lotId: 'LOT-DAP-KOT-T1', q: 60 }] }], f: null, rateHi: 0, createdMin: -720, history: [{ status: 'IN_TRANSIT', atMin: -360, by: 'SEED_FIXTURE', note: 'synthetic historical approval' }], approval: { by: 'seed fixture', atMin: -400, validUntilMin: -300, fp: null }, recommendation: null, sig: 'seed' };
  openTask(s, { type: 'RECEIPT', ownerRole: 'warehouse', refId: 'TR-SEED-1', districtId: 'AJM', grade: 'DAP' });
  return s;
}
function reduce(prev, ev) {
  const s = clone(prev);
  if (ev.type === 'CLOCK') {
    const m = Number(ev.minutes); if (!(m >= 1 && m <= 30 * 1440)) { pushAudit(s, { seq: ev.seq, type: 'CLOCK', actor: { role: ev.role || 'all', preview: true }, outcome: 'REJECTED', reason: 'BAD_RANGE' }); return s; }
    s.simMin += m; detectLate(s); autoPlan(s); pushAudit(s, { seq: ev.seq, type: 'CLOCK', actor: { role: ev.role || 'all', preview: true }, outcome: 'ACCEPTED', reason: 'OK', refs: { minutes: m } });
  } else if (ev.type === 'ENVELOPE') {
    if (ev.scenario) s.scenarioRuns[ev.scenario.id] = Math.max(s.scenarioRuns[ev.scenario.id] || 0, ev.scenario.run);
    const rec = ingest(s, ev.envelope); detectLate(s);
    pushAudit(s, { seq: ev.seq, type: 'ENVELOPE', actor: { role: 'SIM', preview: true, scripted: !!ev.scenario }, action: ev.envelope.kind, outcome: rec.status, reason: rec.reason || 'OK', refs: { envId: rec.id, sourceId: rec.sourceId, scenario: ev.scenario ? ev.scenario.id : null } });
  } else if (ev.type === 'SIM') {
    if (ev.scenario) s.scenarioRuns[ev.scenario.id] = Math.max(s.scenarioRuns[ev.scenario.id] || 0, ev.scenario.run);
    if (ev.action === 'queue_duplicate_receipt' && s.transit.some(t => t.id === ev.params.transitId && t.state === 'IN_TRANSIT')) {
      s.offline.dealer = true; s.offlineQueue.dealer = s.offlineQueue.dealer || [];
      for (let i = 0; i < 2; i++) s.offlineQueue.dealer.push({ key: 'receive:' + ev.params.transitId, action: 'receive', params: { transitId: ev.params.transitId }, queuedMin: s.simMin, origin: 'SIM_DEVICE' });
      pushAudit(s, { seq: ev.seq, type: 'SIM', actor: { role: 'SIM', preview: true }, action: ev.action, outcome: 'ACCEPTED', reason: 'OK', refs: ev.params });
    } else pushAudit(s, { seq: ev.seq, type: 'SIM', actor: { role: 'SIM', preview: true }, action: ev.action, outcome: 'REJECTED', reason: 'BAD_SIM_EVENT' });
  } else if (ev.type === 'ACTION') handleAction(s, ev);
  else pushAudit(s, { seq: ev.seq, type: ev.type, outcome: 'REJECTED', reason: 'UNKNOWN_EVENT' });
  return s;
}
function replay(events) { let s = createState(); for (const e of events) s = reduce(s, e); return s; }
const can = (role, action) => !!(ACTIONS[action] && ACTIONS[action].roles.includes(role));

/* ---------- derived views ---------- */
function freshnessTable(s) {
  const rows = [];
  for (const src of Object.values(A.SOURCES)) for (const [kind, slaH] of Object.entries(src.kinds)) {
    const f = s.freshness[src.id] && s.freshness[src.id][kind], ageH = f ? Math.floor((s.simMin - f.asOfMin) / 60) : null;
    rows.push({ sourceId: src.id, kind, slaH, asOfMin: f ? f.asOfMin : null, ageH, envId: f ? f.envId : null, status: !f ? 'NO_DATA' : ageH > slaH ? 'STALE' : 'FRESH' });
  }
  return rows;
}
function districtRows(s, gr, W) {
  return Object.keys(s.districts).map(d => {
    const m = metrics(s, d, gr, W), fr = freshnessTable(s);
    return Object.assign({ districtId: d, openTasks: Object.values(s.tasks).filter(t => t.status === 'OPEN' && t.districtId === d).length, anomalies: s.anomalies.filter(a => a.status === 'OPEN' && a.districtId === d).length, staleSources: fr.filter(x => x.status === 'STALE').length }, m);
  });
}
function farmGraph(s, caseId) {
  const c = s.cases[caseId]; if (!c) return null; const d = c.districtId, ss = soilStatus(s, c), nut = nutrient(s, c), m = metrics(s, d, 'DAP', 1);
  const wx = s.envelopes.filter(e => e.kind === 'RAINFALL_FORECAST' && e.payload.districtId === d && e.status === 'ACCEPTED').pop();
  const plan = plansArr(s).filter(p => p.districtId === d && p.grade === 'DAP' && !p.seed && !['SUPERSEDED'].includes(p.status)).pop();
  const trs = plan ? s.transit.filter(t => t.planId === plan.id) : [], rcp = trs.map(t => s.receipts[t.id]).filter(Boolean);
  const lotIds = plan ? plan.legs.flatMap(l => l.lots.map(a => a.lotId)) : [];
  const lotBlocked = lotIds.some(id => !lotOk(s, id)) || trs.some(t => t.lots.some(l => !lotOk(s, l.id)));
  const N = (key, o) => Object.assign({ key }, o);
  const nodes = [
    N('plot', { state: 'ok', origin: 'AGRISTACK_DCS', access: 'SYNTHETIC_FIXTURE', asOfMin: 0, data: { caseId: c.id, crop: c.crop, areaHa: c.areaHa, plotRef: c.plotRef, stage: c.stage } }),
    N('soil', { state: ss === 'FRESH' ? 'ok' : ss === 'STALE' ? 'stale' : 'missing', origin: 'SHC_STCR', access: c.soil ? 'SYNTHETIC_FIXTURE' : 'NO_RECORD', asOfMin: c.soil ? c.soil.asOfMin : null, data: { sampleId: c.soil ? c.soil.sampleId : null, status: ss } }),
    N('weather', { state: wx ? 'ok' : 'missing', origin: 'IMD_DES', access: 'SYNTHETIC_FIXTURE', asOfMin: wx ? wx.asOfMin : null, data: { rainfallDevPct: wx ? wx.payload.rainfallDevPct : null } }),
    N('rule', { state: 'placeholder', origin: 'UrvaraRX', access: 'NOT_AVAILABLE', asOfMin: null, data: { ruleId: 'STATE-RULE-PLACEHOLDER', approved: false, note: 'no approved State rule bundled; illustrative targets only' } }),
    N('demand', { state: m.risk === 'ok' ? 'ok' : 'alert', origin: 'DemandCast (derived)', access: 'DERIVED', asOfMin: s.simMin, data: { p50: m.f.mid, p90: m.f.hi, coverDays: r(m.cover), shockPct: m.f.shock, nutrientStatus: nut.status, dapKgPerHa: nut.ok ? r(nut.dap / c.areaHa) : null } }),
    N('plan', { state: !plan ? 'pending' : plan.status === 'REJECTED' || plan.status === 'RETURNED' ? 'blocked' : 'ok', origin: 'FlowOpt (derived)', access: 'DERIVED', asOfMin: plan ? plan.createdMin : null, data: { planId: plan ? plan.id : null, status: plan ? plan.status : null, qty: plan ? plan.qty : null } }),
    N('lot', { state: !lotIds.length ? 'pending' : lotBlocked ? 'blocked' : 'ok', origin: 'RAJAGRIQC', access: 'SYNTHETIC_FIXTURE', asOfMin: null, data: { lots: lotIds, held: lotIds.filter(id => !lotOk(s, id)) } }),
    N('receipt', { state: rcp.length ? 'ok' : 'pending', origin: 'dealer role action', access: 'ROLE_ACTION', asOfMin: rcp.length ? rcp[0].atMin : null, data: { receipts: rcp.map(x => x.id) } }),
  ];
  const edges = [['plot', 'soil'], ['plot', 'weather'], ['plot', 'rule'], ['soil', 'rule'], ['rule', 'demand'], ['weather', 'demand'], ['demand', 'plan'], ['plan', 'lot'], ['lot', 'receipt']];
  return { caseId, districtId: d, nodes, edges };
}

/* ---------- case witness ---------- */
const WITNESS_DISCLAIMERS = ['SYNTHETIC SIMULATION — no real farm, stock, dealer, approval or government record.', 'SHA-256 values are a LOCAL INTEGRITY SNAPSHOT, not a digital signature and not a trusted timestamp.', 'Role actions are evaluator-preview actions; no authentication was performed.'];
function buildWitness(state, events, planId, build) {
  const plan = state.plans[planId]; if (!plan) throw new Error('unknown plan ' + planId);
  const chain = H.buildChain(events), trs = state.transit.filter(t => t.planId === planId);
  const body = {
    kind: 'RAJ-URVARA-CASE-WITNESS', schema: 1, synthetic: true, disclaimers: WITNESS_DISCLAIMERS, build: build || { commit: 'unstamped' }, seedId: state.seedId, planId, plan, transits: trs,
    receipts: trs.map(t => state.receipts[t.id]).filter(Boolean), audit: state.audit.filter(a => a.refs && (a.refs.planId === planId || trs.some(t => a.refs.transitId === t.id))),
    envelopesAccepted: state.envelopes.filter(e => e.status === 'ACCEPTED').map(e => ({ id: e.id, sourceId: e.sourceId, kind: e.kind, asOfMin: e.asOfMin })),
    conservation: conservation(state), eventCount: events.length, headHash: chain.length ? chain[chain.length - 1].digest : H.GENESIS, chain, events,
  };
  return { body, sha256: H.sha256(H.canonical(body)) };
}
function verifyWitness(w) {
  const out = { shaOk: false, chainOk: false, replayOk: false, errors: [] };
  try {
    out.shaOk = H.sha256(H.canonical(w.body)) === w.sha256; if (!out.shaOk) out.errors.push('SHA_MISMATCH');
    out.chainOk = H.verifyChain(w.body.events, w.body.chain); if (!out.chainOk) out.errors.push('CHAIN_BROKEN');
    if (out.chainOk && w.body.kind === 'RAJ-URVARA-AUDIT-EXPORT') { const s = replay(w.body.events), ch = w.body.chain; out.replayOk = conservation(s).ok && w.body.eventCount === w.body.events.length && w.body.headHash === (ch.length ? ch[ch.length - 1].digest : H.GENESIS); if (!out.replayOk) out.errors.push('REPLAY_MISMATCH'); }
    else if (out.chainOk) { const s = replay(w.body.events), p = s.plans[w.body.planId]; out.replayOk = !!p && H.canonical(p) === H.canonical(w.body.plan) && conservation(s).ok; if (!out.replayOk) out.errors.push('REPLAY_MISMATCH'); }
  } catch (e) { out.errors.push('MALFORMED:' + e.message); }
  out.ok = out.shaOk && out.chainOk && out.replayOk; return out;
}

const api = {
  CONST, ROLES, ACTIONS, createState, reduce, replay, can, clone, conservation, canDispatch, canReceive, buildPlan, needFor, dem, metrics, weekQ, riskOf, soilStatus, nutrient, farmT, issuable, onHand, lotOk, lotsAt,
  inboundTo, whOf, distOf, shelfOf, shelfFree, shelfHeld, shelfSellable, shelfLotsOf, RULES, bookedOpen, allocPending, channelQty, BAG_T, MAX_BAGS, corridor, freshnessTable, districtRows, farmGraph, buildWitness, verifyWitness, autoPlan, fingerprint, sigOf, lotExists,
};
g.URV = g.URV || {}; g.URV.engine = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
