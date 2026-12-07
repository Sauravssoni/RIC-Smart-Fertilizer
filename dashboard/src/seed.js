/* Deterministic SYNTHETIC seed for the RAJ-URVARA SLIC simulation.
 * Everything here is fictional except: (a) district names and approximate HQ-town coordinates
 * (public geography, used only as map anchors — NOT official boundaries) and (b) the dated public
 * aggregate in PUBLIC_AGGREGATE, which is kept separate and used only for grade-scale ratios.
 * Warehouse/dealer positions are seeded offsets from the district HQ point: no real facility,
 * no real farm, no private parcel location. */
(function (g) {
'use strict';
const SEED_ID = 'SLIC-2026-12-07-S1';
const BASE_ISO = '2026-12-07T08:00:00+05:30';           // simulated clock zero (Monday, week 1)
const BASE_MS = Date.parse(BASE_ISO);
const GRADES = ['DAP', 'UREA', 'NPKS', 'MOP'];
const WEEK_SEASON = [1, 1.08, 1.15, 1.1];                // synthetic seasonal weights for W1..W4
const WEEKS = 4;

/* Dated public aggregate (PIB / Department of Fertilizers PRID 2294272, 2026-04-01..2026-07-29, LMT).
 * Embedded as published; NOT used as district data. Only ratios scale synthetic grade volumes. */
const PUBLIC_AGGREGATE = {
  id: 'PIB-DoF-PRID-2294272', label: 'LIVE_PUBLIC', period: '2026-04-01/2026-07-29', unit: 'LMT',
  url: 'https://pib.gov.in/', note: 'State aggregates are not evidence of leakage or a statewide shortage.',
  grades: {
    UREA: { requirement: 6.71, availability: 11.31, dbt_sales: 8.05, closing_stock: 3.27 },
    DAP: { requirement: 3.21, availability: 2.73, dbt_sales: 2.08, closing_stock: 0.65 },
    MOP: { requirement: 0.05, availability: 0.15, dbt_sales: 0.05, closing_stock: 0.10 },
    NPKS: { requirement: 0.77, availability: 1.40, dbt_sales: 0.68, closing_stock: 0.72 },
  },
};
const GRADE_SCALE = Object.fromEntries(GRADES.map(k => [k, PUBLIC_AGGREGATE.grades[k].requirement / PUBLIC_AGGREGATE.grades.DAP.requirement]));

function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const seedOf = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/* [id, English, Hindi, lat, lon, DAP base 14-day P50 demand (t)] — HQ-town reference points, approximate. */
const DISTRICT_ROWS = [
  ['JAI', 'Jaipur', 'जयपुर', 26.9124, 75.7873, 1610], ['SIK', 'Sikar', 'सीकर', 27.6094, 75.1399, 1120],
  ['BIK', 'Bikaner', 'बीकानेर', 28.0229, 73.3119, 1330], ['ALW', 'Alwar', 'अलवर', 27.5530, 76.6346, 980],
  ['BHP', 'Bharatpur', 'भरतपुर', 27.2152, 77.5030, 760], ['AJM', 'Ajmer', 'अजमेर', 26.4499, 74.6399, 890],
  ['KOT', 'Kota', 'कोटा', 25.2138, 75.8648, 1150], ['JOD', 'Jodhpur', 'जोधपुर', 26.2389, 73.0243, 1020],
  ['UDA', 'Udaipur', 'उदयपुर', 24.5854, 73.7125, 640], ['SGN', 'Sri Ganganagar', 'श्रीगंगानगर', 29.9038, 73.8772, 1500],
  ['BHL', 'Bhilwara', 'भीलवाड़ा', 25.3463, 74.6364, 700], ['NAG', 'Nagaur', 'नागौर', 27.2020, 73.7339, 960],
];
const CROPS = [['Mustard', 'सरसों'], ['Wheat', 'गेहूँ'], ['Gram', 'चना'], ['Barley', 'जौ']];

function buildGeo() {
  const districts = {}, nodes = {};
  for (const [id, name, hi, lat, lon, dap14] of DISTRICT_ROWS) {
    const rnd = mulberry32(seedOf('geo' + id));
    districts[id] = { id, name, hi, lat, lon, dap14, pilot: id === 'JAI', synthetic: false, geoNote: 'approx. HQ-town reference point; not an official boundary' };
    const wh = { id: 'WH-' + id, type: 'warehouse', districtId: id, name: 'Synthetic warehouse ' + id + '-1', hi: 'काल्पनिक गोदाम ' + id + '-1', lat: +(lat + (rnd() - 0.5) * 0.16).toFixed(4), lon: +(lon + (rnd() - 0.5) * 0.16).toFixed(4), synthetic: true };
    nodes[wh.id] = wh;
    for (let n = 1; n <= 2; n++) {
      const d = { id: `DL-${id}-${n}`, type: 'dealer', districtId: id, name: `Synthetic dealer ${id}-${n}`, hi: `काल्पनिक विक्रेता ${id}-${n}`, lat: +(lat + (rnd() - 0.5) * 0.3).toFixed(4), lon: +(lon + (rnd() - 0.5) * 0.3).toFixed(4), synthetic: true };
      nodes[d.id] = d;
    }
  }
  return { districts, nodes };
}

/** Seeded P50 14-day demand baseline per district and grade (tonnes). DAP uses the exact row value. */
function buildBase14() {
  const out = {};
  for (const [id, , , , , dap14] of DISTRICT_ROWS) {
    const rnd = mulberry32(seedOf('dem' + id)); out[id] = {};
    for (const gr of GRADES) out[id][gr] = gr === 'DAP' ? dap14 : Math.round(dap14 * GRADE_SCALE[gr] * (0.9 + rnd() * 0.2) * 10) / 10;
  }
  return out;
}

/** Opening stock per warehouse/grade as lots. Cover vs P90 daily demand seeded in [8.6, 12.6] days. */
function buildStock(base14) {
  const stock = {};
  for (const [id] of DISTRICT_ROWS) {
    const rnd = mulberry32(seedOf('stk' + id)); stock['WH-' + id] = {};
    for (const gr of GRADES) {
      const hiDaily = base14[id][gr] * 1.2 / 14;
      let total = Math.round(hiDaily * (8.6 + rnd() * 4));
      if (gr === 'DAP' && id === 'JAI') total = 1200;           // legacy scenario values retained
      if (gr === 'DAP' && id === 'BIK') total = 950;
      if (gr === 'DAP' && id === 'SIK') total = 912;            // calm baseline (legacy 420 is reproduced by tests)
      const a = Math.round(total * 0.5), b = Math.round(total * 0.3), c = total - a - b;
      stock['WH-' + id][gr] = [['A', a], ['B', b], ['C', c]].map(([s, q]) => ({ id: `LOT-${gr}-${id}-${s}`, qty: q }));
    }
  }
  return stock;
}

/** Three SYNTHETIC blocks per district. Positions are seeded offsets from the HQ-town point, NOT administrative boundaries.
 *  Exception: Jaipur's three blocks carry the names of the proposed pilot clusters; their placement is approximate and to be fixed with the district administration. */
const JAI_PILOT = [['Bassi', 'बस्सी', 26.83, 75.95, 'Bagrana / Bassi'], ['Chomu', 'चौमूं', 27.17, 75.72, 'Tankarda / Chomu'], ['Jalsu', 'जालसू', 27.03, 75.62, 'Rojda / Jalsu']];
function buildBlocks() {
  const blocks = {};
  for (const [id, , , lat, lon] of DISTRICT_ROWS) {
    for (let k = 0; k < 3; k++) {
      const bid = `${id}-B${k + 1}`, ang = (k * 120 + 40 + (seedOf('blk' + id) % 50)) * Math.PI / 180, r = 0.14 + (seedOf(bid) % 7) / 100;
      const j = id === 'JAI' ? JAI_PILOT[k] : null;
      blocks[bid] = { id: bid, districtId: id, name: j ? j[0] : 'Synthetic block ' + (k + 1), hi: j ? j[1] : 'काल्पनिक खंड ' + (k + 1), lat: j ? j[2] : +(lat + Math.sin(ang) * r).toFixed(4), lon: j ? j[3] : +(lon + Math.cos(ang) * r).toFixed(4),
        pilotCluster: j ? j[4] : null, synthetic: true, geoNote: j ? 'approximate placement of a proposed pilot cluster; not an official boundary' : 'synthetic block anchor; not an official boundary' };
    }
  }
  return blocks;
}
function hexagon(lat, lon, areaHa) {
  const rM = Math.sqrt(areaHa * 10000 / 2.598), dLat = rM / 111320, dLon = rM / (111320 * Math.cos(lat * Math.PI / 180));
  return [0, 1, 2, 3, 4, 5].map(i => [+(lat + dLat * Math.sin(i * Math.PI / 3)).toFixed(6), +(lon + dLon * Math.cos(i * Math.PI / 3)).toFixed(6)]);
}
function buildCases(blocks) {
  const cases = {};
  for (const [id, , , , ] of DISTRICT_ROWS) {
    const rnd = mulberry32(seedOf('case' + id));
    for (let n = 1; n <= 6; n++) {
      const cid = `CASE-${id}-00${n}`, crop = CROPS[(n + id.charCodeAt(0)) % 4], blk = blocks[`${id}-B${(n - 1) % 3 + 1}`];
      const noSoil = id === 'SIK' && n === 4;                       // registered, soil record not yet joined
      const areaHa = +(0.6 + rnd() * 2.6).toFixed(1), lat = +(blk.lat + (rnd() - 0.5) * 0.05).toFixed(5), lon = +(blk.lon + (rnd() - 0.5) * 0.05).toFixed(5);
      cases[cid] = {
        id: cid, districtId: id, blockId: blk.id, village: `Synthetic village ${id}-${n}`, villageHi: `काल्पनिक गाँव ${id}-${n}`, crop: crop[0], cropHi: crop[1], season: 'Rabi 2026-27', seasonHi: 'रबी 2026-27', stage: n % 2 ? 'vegetative' : 'sowing',
        areaHa, plotRef: `SYN-PLOT-${id}-${n}`, lat, lon, geom: hexagon(lat, lon, areaHa), geomNote: 'synthetic geometry, not a parcel',
        targets: { n: 50 + Math.round(rnd() * 20), p: 30 + Math.round(rnd() * 20), k: 10 + Math.round(rnd() * 15) },
        soil: noSoil ? null : { sampleId: `SHC-SYN-${id}-${n}`, asOfMin: -Math.round((40 + rnd() * 110) * 1440), envId: null },
        anonymized: true,
      };
    }
  }
  return cases;
}

function buildSeedState() {
  const { districts, nodes } = buildGeo(), base14 = buildBase14(), stock = buildStock(base14), blocks = buildBlocks(), cases = buildCases(blocks);
  const transit = [{ id: 'TR-SEED-1', planId: 'PLN-SEED-1', grade: 'DAP', from: 'WH-KOT', to: 'WH-AJM', qty: 60, lots: [{ id: 'LOT-DAP-KOT-T1', qty: 60 }], dispatchedMin: -360, etaMin: 720, route: { status: 'NORMAL' }, state: 'IN_TRANSIT' }];
  const ledger = {};
  for (const gr of GRADES) {
    const onHand = Object.values(stock).reduce((a, w) => a + w[gr].reduce((x, l) => x + l.qty, 0), 0);
    const inTransit = transit.filter(t => t.grade === gr).reduce((a, t) => a + t.qty, 0);
    ledger[gr] = { opening: onHand + inTransit, adjustments: 0 };
  }
  const dealerStock = {};
  for (const n of Object.values(nodes)) if (n.type === 'dealer') {
    const rnd = mulberry32(seedOf('dl' + n.id)); dealerStock[n.id] = {};
    for (const gr of GRADES) dealerStock[n.id][gr] = Math.round(base14[n.districtId][gr] * (0.05 + rnd() * 0.06) * 10) / 10;
  }
  const capacity = {};
  for (const id of Object.keys(stock)) { capacity[id] = {}; for (const gr of GRADES) capacity[id][gr] = Math.round(stock[id][gr].reduce((a, l) => a + l.qty, 0) * 2.4 + base14[id.slice(3)][gr]); }
  return {
    v: 1, seedId: SEED_ID, simMin: 0, districts, nodes, base14, stock, dealerStock, capacity, transit, ledger, cases, blocks,
    signals: {}, provisional: {}, freshness: {}, applied: {}, lotStatus: {}, routeHolds: {}, envelopes: [], plans: {}, planSeq: 0, tasks: {}, taskSeq: 0,
    anomalies: [], anomSeq: 0, receipts: {}, offline: {}, offlineQueue: {}, idem: {}, audit: [], scenarioRuns: {}, serviceRequests: {},
  };
}

const api = { SEED_ID, BASE_ISO, BASE_MS, GRADES, WEEKS, WEEK_SEASON, GRADE_SCALE, PUBLIC_AGGREGATE, DISTRICT_ROWS, CROPS, JAI_PILOT, mulberry32, seedOf, buildSeedState };
g.URV = g.URV || {}; g.URV.seed = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
