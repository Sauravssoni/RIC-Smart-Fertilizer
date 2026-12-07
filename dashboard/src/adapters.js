/* Simulated source adapters. NO restricted government endpoint is connected: every adapter below
 * validates and normalises SYNTHETIC fixtures that follow the *shape* we expect a future approved
 * integration to need. Schemas are our own assumptions, not published Government contracts. */
(function (g) {
'use strict';
const H = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./hash.js') : g.URV.hash;

const UNIT_T = { t: 1, kg: 0.001, q: 0.1, bag50: 0.05 };       // -> tonnes
const UNIT_HA = { ha: 1, ac: 0.404686 };                         // -> hectares
const GRADE_SET = ['DAP', 'UREA', 'NPKS', 'MOP'];

/* Source registry. sla = freshness SLA in hours per kind. access describes what a real connection needs. */
const SOURCES = {
  IFMS_DBT: { id: 'IFMS_DBT', name: 'iFMS / DBT', hi: 'आईएफएमएस / डीबीटी', domain: 'stock · sales · movement', access: 'RESTRICTED', kinds: { SALES_VELOCITY: 24, STOCK_COUNT: 24, TRANSIT_STATUS: 24 } },
  FFS: { id: 'FFS', name: 'FFS', hi: 'एफएफएस', domain: 'bookings · fulfilment', access: 'RESTRICTED', kinds: { BOOKINGS: 24 } },
  SHC_STCR: { id: 'SHC_STCR', name: 'SHC / STCR', hi: 'एसएचसी / एसटीसीआर', domain: 'soil records · approved rules', access: 'RESTRICTED', kinds: { SOIL_RECORD: 180 * 24 } },
  AGRISTACK_DCS: { id: 'AGRISTACK_DCS', name: 'AgriStack / DCS', hi: 'एग्रीस्टैक / डीसीएस', domain: 'crop sown references', access: 'RESTRICTED', kinds: { CROP_SOWN_AREA: 7 * 24 } },
  RAJDHARAA_LGD: { id: 'RAJDHARAA_LGD', name: 'RajDharaa / LGD', hi: 'राजधारा / एलजीडी', domain: 'geography · admin codes', access: 'RESTRICTED', kinds: { GEO_REF: 365 * 24 } },
  IMD_DES: { id: 'IMD_DES', name: 'IMD / DES', hi: 'आईएमडी / डीईएस', domain: 'weather · crop statistics', access: 'PUBLIC_OR_RESTRICTED', kinds: { RAINFALL_FORECAST: 24, CROP_STATS: 30 * 24 } },
  RAJAGRIQC: { id: 'RAJAGRIQC', name: 'RajAgriQC', hi: 'राजएग्रीक्यूसी', domain: 'lot quality results', access: 'RESTRICTED', kinds: { LOT_RESULT: 72 } },
  SEWA_SSO: { id: 'SEWA_SSO', name: 'Sewa Dwaar / SSO', hi: 'सेवा द्वार / एसएसओ', domain: 'service requests · identity (not connected)', access: 'RESTRICTED', kinds: { SERVICE_REQUEST: 24 } },
};
const CONNECTION = { status: 'NOT_CONNECTED', mode: 'SIMULATED_ADAPTER' };

const entityOf = (kind, p) => ({
  SALES_VELOCITY: `${p.districtId}:${p.grade}`, STOCK_COUNT: `${p.nodeId}:${p.grade}`, TRANSIT_STATUS: `${p.transitId}`, BOOKINGS: `${p.districtId}:${p.grade}`,
  SOIL_RECORD: `${p.caseId}`, CROP_SOWN_AREA: `${p.districtId}`, GEO_REF: `${p.districtId}`, RAINFALL_FORECAST: `${p.districtId}`,
  CROP_STATS: `${p.districtId}:${p.crop}`, LOT_RESULT: `${p.lotId}`, SERVICE_REQUEST: `${p.districtId}:${p.category}`,
}[kind]);

const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
function qtyT(p, key, errs, max = 100000) {
  const unit = p.unit, f = UNIT_T[unit];
  if (f === undefined) { errs.push('UNIT_UNKNOWN:' + unit); return NaN; }
  if (!isNum(p[key], 0, max / f)) { errs.push('RANGE:' + key); return NaN; }
  return Math.round(p[key] * f * 1000) / 1000;
}

/** Validate payload structure and normalise units. ctx supplies registry lookups. Returns {errors, norm}. */
function validate(sourceId, kind, p, ctx) {
  const errors = [], norm = {}; const src = SOURCES[sourceId];
  if (!src || !(kind in src.kinds)) return { errors: ['SCHEMA:kind_not_supported'], norm };
  if (!p || typeof p !== 'object') return { errors: ['SCHEMA:payload'], norm };
  const need = (k, test) => { if (p[k] === undefined || p[k] === null) { errors.push('MISSING_FIELD:' + k); return false; } if (test && !test(p[k])) { errors.push('TYPE:' + k); return false; } return true; };
  const district = () => need('districtId') && (ctx.hasDistrict(p.districtId) || (errors.push('ENTITY_UNKNOWN:' + p.districtId), false));
  const grade = () => need('grade') && (GRADE_SET.includes(p.grade) || (errors.push('ENTITY_UNKNOWN:grade'), false));
  switch (kind) {
    case 'SALES_VELOCITY': district(); grade(); if (need('changePct')) { if (p.unit !== 'pct') errors.push('UNIT_UNKNOWN:' + p.unit); else if (!isNum(p.changePct, -90, 300)) errors.push('RANGE:changePct'); else norm.changePct = p.changePct; } break;
    case 'STOCK_COUNT': need('nodeId'); if (p.nodeId && !ctx.hasNode(p.nodeId)) errors.push('ENTITY_UNKNOWN:' + p.nodeId); grade(); if (need('qty')) norm.qtyT = qtyT(p, 'qty', errors); break;
    case 'TRANSIT_STATUS': need('transitId'); if (p.transitId && !ctx.hasTransit(p.transitId)) errors.push('ENTITY_UNKNOWN:' + p.transitId); if (need('status') && !['ON_TIME', 'DELAYED', 'ARRIVED_AT_DEST'].includes(p.status)) errors.push('TYPE:status'); if (p.hoursLate !== undefined && !isNum(p.hoursLate, 0, 720)) errors.push('RANGE:hoursLate'); break;
    case 'BOOKINGS': district(); grade(); if (need('qty')) norm.qtyT = qtyT(p, 'qty', errors); break;
    case 'SOIL_RECORD': need('caseId'); if (p.caseId && !ctx.hasCase(p.caseId)) errors.push('ENTITY_UNKNOWN:' + p.caseId); need('sampleId', v => typeof v === 'string' && v.length > 3); break;
    case 'CROP_SOWN_AREA': district(); need('crop', v => typeof v === 'string'); if (need('newHectares')) { const f = UNIT_HA[p.unit]; if (f === undefined) errors.push('UNIT_UNKNOWN:' + p.unit); else if (!isNum(p.newHectares, 0, 1e6)) errors.push('RANGE:newHectares'); else norm.hectares = Math.round(p.newHectares * f * 100) / 100; } break;
    case 'GEO_REF': district(); need('name', v => typeof v === 'string'); break;
    case 'RAINFALL_FORECAST': district(); if (need('rainfallDevPct')) { if (p.unit !== 'pct') errors.push('UNIT_UNKNOWN:' + p.unit); else if (!isNum(p.rainfallDevPct, -100, 400)) errors.push('RANGE:rainfallDevPct'); else norm.rainfallDevPct = p.rainfallDevPct; } break;
    case 'CROP_STATS': district(); need('crop', v => typeof v === 'string'); if (need('areaHa') && !isNum(p.areaHa, 0, 1e7)) errors.push('RANGE:areaHa'); break;
    case 'LOT_RESULT': need('lotId'); if (p.lotId && !ctx.hasLot(p.lotId)) errors.push('ENTITY_UNKNOWN:' + p.lotId); if (need('result') && !['PASS', 'FAIL'].includes(p.result)) errors.push('TYPE:result'); need('sampleRef', v => typeof v === 'string'); break;
    case 'SERVICE_REQUEST': district(); if (need('category') && !['AVAILABILITY', 'SOIL_REPORT', 'RECEIPT'].includes(p.category)) errors.push('TYPE:category'); if (need('count') && !isNum(p.count, 0, 1e6)) errors.push('RANGE:count'); break;
    default: errors.push('SCHEMA:kind');
  }
  return { errors, norm };
}

/** Build an envelope. id and asOfMin must be supplied by the caller so that replay stays deterministic. */
function makeEnvelope({ id, sourceId, kind, payload, asOfMin, replay }) {
  const entityId = entityOf(kind, payload || {});
  return {
    id, sourceId, kind, entityId, asOfMin, schema: 1, synthetic: true, replay: replay || 'manual', connection: CONNECTION.status,
    payload, dedupKey: `${sourceId}|${kind}|${entityId}|${asOfMin}`, payloadHash: H.sha256(H.canonical(payload || {})),
  };
}

const api = { SOURCES, CONNECTION, UNIT_T, UNIT_HA, GRADE_SET, validate, makeEnvelope, entityOf };
g.URV = g.URV || {}; g.URV.adapters = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
