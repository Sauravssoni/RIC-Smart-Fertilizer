/* Application-shell data layer: preferences, notifications, operational search, task inbox, freshness summary.
 * Pure functions over the engine state (no DOM) so they are testable in Node and the shell stays a thin view.
 * Notifications are DERIVED from the audit log, open anomalies, district risk and source freshness: nothing is invented. */
(function (g) {
'use strict';
const nodeReq = typeof module !== 'undefined' && module.exports && typeof require !== 'undefined';
const E = nodeReq ? require('./engine.js') : g.URV.engine;
const S = nodeReq ? require('./seed.js') : g.URV.seed;

/* ---------- persistent preferences ---------- */
const PREF_KEY = 'urvara.prefs.v1', SEASONS = ['RABI-2026-27'];
const DEFAULTS = { v: 1, lang: null, grade: 'DAP', district: 'ALL', crop: 'ALL', season: SEASONS[0], week: 1, textSize: 'normal', density: 'comfortable', seenAudit: 0, remember: true };
const CROP_IDS = S.CROPS.map(c => c[0]);
/** Whatever is stored, only valid values come out: an old or hand-edited record can never break the application. */
function sanitise(p) {
  const o = Object.assign({}, DEFAULTS, p && typeof p === 'object' ? p : {});
  if (!S.GRADES.includes(o.grade)) o.grade = DEFAULTS.grade;
  if (o.district !== 'ALL' && !S.DISTRICT_ROWS.some(d => d[0] === o.district)) o.district = 'ALL';
  if (o.crop !== 'ALL' && !CROP_IDS.includes(o.crop)) o.crop = 'ALL';
  if (!SEASONS.includes(o.season)) o.season = SEASONS[0];
  if (![1, 2, 3, 4].includes(+o.week)) o.week = 1; o.week = +o.week;
  if (!['normal', 'large'].includes(o.textSize)) o.textSize = 'normal';
  if (!['comfortable', 'compact'].includes(o.density)) o.density = 'comfortable';
  if (o.lang !== 'hi' && o.lang !== 'en') o.lang = null;
  o.seenAudit = Number.isInteger(o.seenAudit) && o.seenAudit >= 0 ? o.seenAudit : 0; o.remember = o.remember !== false;
  return o;
}
function loadPrefs(storage) {
  try { const o = storage && JSON.parse(storage.getItem(PREF_KEY) || 'null'); return sanitise(o && o.v === 1 ? o : null); } catch (e) { return sanitise(null); }
}
function savePrefs(storage, p) { try { if (!storage) return false; storage.setItem(PREF_KEY, JSON.stringify(sanitise(p))); return true; } catch (e) { return false; } }

/* ---------- notifications (derived) ---------- */
const SEV = { critical: 0, warn: 1, info: 2 };
function notifications(state, opts) {
  const o = Object.assign({ events: 25 }, opts || {}), alerts = [], events = [];
  const aok = o.anomalyOk || (() => true), dok = o.districtOk || (() => true);
  state.anomalies.filter(a => a.status === 'OPEN' && aok(a)).forEach(a => alerts.push({ id: 'anm:' + a.id, kind: 'anomaly', severity: a.severity === 'high' ? 'critical' : 'warn', atMin: a.atMin, anomaly: a, districtId: a.districtId || null, route: a.type === 'QC_FAIL' ? 'stock' : 'activity' }));
  E.districtRows(state, 'DAP', 1).filter(r => r.risk !== 'ok' && dok(r.districtId)).forEach(r => alerts.push({ id: 'risk:' + r.districtId, kind: 'risk', severity: r.risk === 'critical' ? 'critical' : 'warn', atMin: state.simMin, districtId: r.districtId, cover: r.cover, risk: r.risk, route: 'command' }));
  E.freshnessTable(state).filter(x => x.status === 'STALE').forEach(x => alerts.push({ id: 'stale:' + x.sourceId + ':' + x.kind, kind: 'stale', severity: 'warn', atMin: x.asOfMin, row: x, route: 'sources' }));
  state.audit.slice(-o.events).filter(a => a.type !== 'CLOCK').forEach(a => events.push({ id: 'aud:' + a.n, n: a.n, kind: 'event', severity: a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED' ? 'info' : 'warn', atMin: a.atMin, audit: a, route: 'activity' }));
  alerts.sort((a, b) => SEV[a.severity] - SEV[b.severity] || b.atMin - a.atMin);
  return { alerts, events: events.reverse() };
}
/** Unread = recorded events after the point the user last looked. A reset (shorter log) restarts the count. */
function unreadCount(state, seen) {
  const last = state.audit.length ? state.audit[state.audit.length - 1].n : 0, from = seen > last ? 0 : seen;
  return state.audit.filter(a => a.n > from && a.type !== 'CLOCK').length;
}
const latestAuditN = state => (state.audit.length ? state.audit[state.audit.length - 1].n : 0);

/* ---------- freshness ---------- */
function freshnessSummary(state) {
  const rows = E.freshnessTable(state), c = k => rows.filter(x => x.status === k).length, stale = c('STALE'), none = c('NO_DATA'), fresh = c('FRESH');
  return { total: rows.length, fresh, stale, noData: none, worst: stale ? 'STALE' : none ? 'PARTIAL' : 'FRESH', oldestAgeH: rows.reduce((m, x) => (x.ageH != null && x.ageH > m ? x.ageH : m), 0) };
}

/* ---------- task inbox ---------- */
const TASK_ORDER = ['COUNT_RECONCILE', 'QC_REVIEW', 'ROUTE_REVIEW', 'TRANSFER_APPROVE', 'DISPATCH', 'DEALER_DISPATCH', 'RECEIPT', 'DEALER_RECEIPT', 'TRANSFER_RECOMMEND', 'PARTIAL_PLAN', 'SOIL_RETEST'];
const TASK_ROUTE = { TRANSFER_RECOMMEND: 'work', TRANSFER_APPROVE: 'work', DISPATCH: 'work', RECEIPT: 'work', DEALER_DISPATCH: 'work', DEALER_RECEIPT: 'work', QC_REVIEW: 'work', ROUTE_REVIEW: 'work', COUNT_RECONCILE: 'work', SOIL_RETEST: 'work', PARTIAL_PLAN: 'inbox' };
function taskInbox(state, role) {
  const owns = nodeReq ? require('./officers.js').ownsTask : g.URV.officers.ownsTask;
  const mine = x => x.status === 'OPEN' && (role === 'all' || owns(role, state, x));
  return Object.values(state.tasks).filter(mine).sort((a, b) => (TASK_ORDER.indexOf(a.type) < 0 ? 99 : TASK_ORDER.indexOf(a.type)) - (TASK_ORDER.indexOf(b.type) < 0 ? 99 : TASK_ORDER.indexOf(b.type)) || (a.id < b.id ? -1 : 1))
    .map(x => Object.assign({}, x, { route: role === 'all' ? 'inbox' : (TASK_ROUTE[x.type] || 'inbox') }));
}

/* ---------- operational search ---------- */
const nz = v => String(v == null ? '' : v).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
function searchIndex(state) {
  const rows = [], add = (type, id, label, hi, sub, route, sel, extra) => rows.push({ type, id, label, hi, sub, route, sel: sel || {}, hay: nz([id, label, hi, sub, extra].join(' ')) });
  for (const d of Object.values(state.districts)) add('district', d.id, d.name, d.hi, d.id, 'twin', { district: d.id, block: null, caseId: null, node: null });
  for (const n of Object.values(state.nodes)) add(n.type, n.id, n.name, n.hi, n.districtId, n.type === 'warehouse' ? 'stock' : 'work', { district: n.districtId, node: n.id });
  for (const c of Object.values(state.cases)) add('farm', c.id, c.village, c.villageHi, c.districtId + ' · ' + c.crop, 'twin', { district: c.districtId, caseId: c.id, block: c.blockId }, c.cropHi + ' ' + c.plotRef);
  for (const [w, gs] of Object.entries(state.stock)) for (const ls of Object.values(gs)) for (const l of ls) add('lot', l.id, l.id, l.id, w, 'stock', { district: E.distOf(w), node: w });
  for (const p of Object.values(state.plans)) if (!p.seed) add('plan', p.id, p.id, p.id, p.districtId + ' · ' + p.grade + ' · ' + p.status, 'inbox', { plan: p.id, district: p.districtId });
  for (const a of Object.values(state.lm ? state.lm.allocs : {})) add('allocation', a.id, a.id, a.id, a.dealerId + ' · ' + a.grade + ' · ' + a.status, 'work', { district: a.districtId });
  for (const b of Object.values(state.lm ? state.lm.bookings : {})) add('booking', b.id, b.id, b.id, b.dealerId + ' · ' + b.status, 'farmer', { district: b.districtId, caseId: b.farmerRef });
  for (const t of Object.values(state.tasks)) if (t.status === 'OPEN') add('task', t.id, t.id, t.id, t.type + ' · ' + (t.districtId || ''), 'inbox', { district: t.districtId });
  return rows;
}
/** Ranked substring search across districts, facilities, farms, lots, plans, allocations, bookings and open tasks. Empty or one-character queries return nothing. */
function search(state, q, limit) {
  const needle = nz(q); if (needle.length < 2) return [];
  const rank = r => (nz(r.id) === needle ? 0 : nz(r.label) === needle || nz(r.hi) === needle ? 1 : nz(r.id).startsWith(needle) || nz(r.label).startsWith(needle) || nz(r.hi).startsWith(needle) ? 2 : 3);
  const TYPE_ORDER = ['district', 'farm', 'warehouse', 'dealer', 'plan', 'allocation', 'booking', 'lot', 'task'];
  return searchIndex(state).filter(r => r.hay.includes(needle)).sort((a, b) => rank(a) - rank(b) || TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || (a.id < b.id ? -1 : 1)).slice(0, limit || 12).map(({ hay, ...rest }) => rest);
}

const api = { PREF_KEY, DEFAULTS, SEASONS, CROP_IDS, sanitise, loadPrefs, savePrefs, notifications, unreadCount, latestAuditN, freshnessSummary, taskInbox, TASK_ORDER, search, searchIndex };
g.URV = g.URV || {}; g.URV.shellData = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
