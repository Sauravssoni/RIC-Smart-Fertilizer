/* Leaflet map singleton (Leaflet 1.9.4 is vendored locally, BSD-2-Clause).
 * Basemap = OpenStreetMap raster tiles (© OpenStreetMap contributors, ODbL) fetched by the browser.
 * No administrative boundaries are drawn: district points are approximate HQ-town anchors and every
 * warehouse/dealer is a SYNTHETIC offset. If tiles cannot load the map says so and shows a plain
 * lat/lon graticule instead — it never pretends the basemap is available. */
(function (g) {
'use strict';
const { h } = g.URV.ui, E = g.URV.engine, S = g.URV.seed;
const LAYERS = ['districts', 'availability', 'warehouses', 'dealers', 'farms', 'soil', 'crop', 'links', 'routes', 'lots', 'quality', 'pilot'];
/* What each layer means (EN, HI) and how its geography should be read: approximate public coordinates, fictional locations,
 * values derived from the simulation, or a schematic line. No layer carries an official boundary, parcel or ownership. */
const LC = { approx: ['Approximate public coordinates', 'अनुमानित सार्वजनिक निर्देशांक'], fict: ['Fictional location', 'काल्पनिक स्थान'], derived: ['Derived from the simulation', 'सिमुलेशन से निकाला गया'], sched: ['Schematic, not a road or GPS', 'योजनात्मक, सड़क या जीपीएस नहीं'], road: ['Road route from public routing, on request', 'सार्वजनिक रूटिंग से सड़क मार्ग, अनुरोध पर'] };
const LX = {
  districts: ['Colour shows days of stock cover against forecast demand, per district.', 'रंग पूर्वानुमानित माँग के सामने जिले में स्टॉक कवर के दिन दिखाता है।', 'approx'],
  availability: ['Fertilizer availability: warehouse and dealer cover in days, from the simulated ledger.', 'भंडार उपलब्धता: सिमुलेटेड बही से गोदाम और विक्रेता का कवर, दिनों में।', 'derived'],
  warehouses: ['Synthetic warehouses and the lots on hand.', 'काल्पनिक गोदाम और उनमें उपलब्ध लॉट।', 'fict'],
  dealers: ['Synthetic dealer shelves; the optimiser does not move them.', 'काल्पनिक विक्रेता स्टॉक; ऑप्टिमाइज़र इन्हें नहीं हिलाता।', 'fict'],
  farms: ['Fictional farm clusters. Never a parcel, an owner or a cadastral boundary.', 'काल्पनिक खेत समूह। कभी भी भूखंड, स्वामी या भू-अभिलेख सीमा नहीं।', 'fict'],
  soil: ['Soil health: whether each farm\'s soil evidence is fresh, stale or missing.', 'मृदा स्वास्थ्य: हर खेत का मृदा साक्ष्य ताज़ा, पुराना या अनुपलब्ध है।', 'derived'],
  crop: ['Crop condition: the crop and growing-season context of each farm.', 'फसल स्थिति: हर खेत का फसल और बुवाई-मौसम संदर्भ।', 'derived'],
  links: ['Allocation links between donor and receiving stores.', 'दाता और प्राप्तकर्ता भंडारों के बीच आवंटन संबंध।', 'sched'],
  routes: ['Distribution routes, drawn along roads when you ask for them.', 'वितरण मार्ग, आपके माँगने पर सड़कों के अनुसार खींचे जाते हैं।', 'road'],
  lots: ['Shipments in transit, shown at a schematic midpoint.', 'मार्ग में खेप, योजनात्मक मध्य बिंदु पर दिखाई गई।', 'sched'],
  quality: ['Quality review: lots that are held or flagged.', 'गुणवत्ता समीक्षा: रोके गए या चिह्नित लॉट।', 'derived'],
  pilot: ['Proposed Jaipur pilot clusters. Planned, not deployed.', 'प्रस्तावित जयपुर पायलट क्लस्टर। योजनाबद्ध, लागू नहीं।', 'fict'],
};
const RAJ_BOUNDS = [[23.1, 69.5], [30.2, 78.3]], SOILC = { FRESH: '#1b7a43', STALE: '#b26a00', NO_DATA: '#b3261e' }, CROPC = { Wheat: '#8a6d1d', Mustard: '#c9a100', Barley: '#5f7a3a', Gram: '#7a4f2a', Cotton: '#6b6f99', Bajra: '#a0522d', Maize: '#d08a00' };
let inst = null;
const SLOW_TILES_MS = 12000;

function get(ctx) {
  if (inst) return inst;
  const L = g.L, el = h('div', { class: 'mapbox', role: 'application', 'aria-label': ctx.t('map.aria') });
  const host = h('div', { class: 'maphost' }, el), status = h('span', { class: 'map-status', role: 'status', 'data-status': 'loading' }, ctx.t('map.status.loading'));
  const coord = h('span', { class: 'map-coord', id: 'mapCoord' }, ctx.t('map.coord.none'));
  const layersUI = h('fieldset', { class: 'layers' }, h('legend', {}, ctx.t('map.layers')));
  const legend = h('div', { class: 'maplegend' });
  host.append(h('div', { class: 'maptools' }, status, coord), layersUI, legend);
  const map = L.map(el, { zoomControl: true, minZoom: 5, maxZoom: 16, keyboard: true }).setView([26.9, 74.9], 6);
  const stats = { loaded: 0, error: 0, startedAt: Date.now() }, grat = L.layerGroup();
  /* Third-party tiles never delay the page: the layer is attached only after the window load event, and updates wait until panning stops. */
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 16, updateWhenIdle: true, keepBuffer: 1, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' });
  const attachTiles = () => { if (!map.hasLayer(tiles)) tiles.addTo(map); };
  if (typeof document === 'undefined' || document.readyState === 'complete') setTimeout(attachTiles, 0); else g.addEventListener('load', () => setTimeout(attachTiles, 0), { once: true });
  const groups = Object.fromEntries(LAYERS.map(k => [k, L.layerGroup()])); const on = { districts: true, availability: true, warehouses: true, dealers: false, farms: true, soil: true, crop: false, links: true, routes: true, lots: true, quality: true, pilot: true };
  let picked = null;
  function setStatus() {
    const unavailable = stats.loaded === 0 && (stats.error >= 2 || Date.now() - stats.startedAt > SLOW_TILES_MS || (typeof navigator !== 'undefined' && navigator.onLine === false));
    const s = stats.loaded > 0 ? 'loaded' : unavailable ? 'unavailable' : 'loading';
    status.dataset.status = s; status.textContent = ctx.t('map.status.' + s, { n: stats.loaded });
    if (s === 'unavailable') { if (!map.hasLayer(grat)) { for (let la = 22; la <= 31; la++) grat.addLayer(L.polyline([[la, 68], [la, 79]], { color: '#8aa0b4', weight: 1, interactive: false })); for (let lo = 68; lo <= 79; lo++) grat.addLayer(L.polyline([[22, lo], [31, lo]], { color: '#8aa0b4', weight: 1, interactive: false })); grat.addTo(map); } }
    else if (map.hasLayer(grat)) map.removeLayer(grat);
  }
  tiles.on('tileload', () => { stats.loaded++; setStatus(); }); tiles.on('tileerror', () => { stats.error++; setStatus(); });
  setTimeout(setStatus, 4000); setTimeout(setStatus, SLOW_TILES_MS + 500);   /* tiles that never answer must not leave the map saying "loading" for ever */
  if (typeof window !== 'undefined') { window.addEventListener('offline', setStatus); window.addEventListener('online', () => { map.invalidateSize(); tiles.redraw(); }); }
  map.on('click', e => {
    if (picked) map.removeLayer(picked); picked = L.circleMarker(e.latlng, { radius: 5, color: '#6b2d8a', weight: 2, fillOpacity: .3 }).addTo(map);
    coord.textContent = ctx.t('map.coord.sel', { lat: e.latlng.lat.toFixed(4), lon: e.latlng.lng.toFixed(4) }); inst.picked = { lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) };
  });
  LAYERS.forEach(k => { groups[k].addTo(map); });
  map.on('zoomend', () => { if (inst && inst.ctx) refresh(inst.ctx); });
  inst = { ctx, el: host, map, groups, on, stats, status, coord, layersUI, legend, L, picked: null, rendered: '' };
  return inst;
}
const RC = { critical: '#b3261e', watch: '#b26a00', ok: '#1b7a43' };

function refresh(ctx) {
  const m = get(ctx), L = m.L, st = ctx.state(), gr = ctx.filters.grade, W = +ctx.filters.week, t = ctx.t, lang = ctx.lang;
  Object.values(m.groups).forEach(x => x.clearLayers());
  const rows = Object.fromEntries(E.districtRows(st, gr, W).map(r => [r.districtId, r])), selD = ctx.sel.district;
  for (const d of Object.values(st.districts)) {
    const r = rows[d.id], rad = 7 + Math.min(11, Math.sqrt(r.stock) / 3.2);
    const mk = L.circleMarker([d.lat, d.lon], { radius: rad, color: d.id === selD ? '#0b2a4a' : '#fff', weight: d.id === selD ? 3 : 1.5, fillColor: RC[r.risk], fillOpacity: .85, keyboard: true });
    mk.bindTooltip(`${lang === 'hi' ? d.hi : d.name} · ${gr} · ${t('risk.' + r.risk)} · ${E.districtRows ? Math.round(r.cover * 10) / 10 : ''} ${t('unit.days')}`);
    mk.on('click', () => ctx.select('district', d.id)); mk.addTo(m.groups.districts);
  }
  for (const n of Object.values(st.nodes)) {
    if (n.type === 'warehouse') {
      const ic = L.divIcon({ className: 'ico-wh' + (ctx.sel.node === n.id ? ' sel' : ''), html: '<i></i>', iconSize: [14, 14] });
      L.marker([n.lat, n.lon], { icon: ic, title: n.name, keyboard: true, alt: n.name }).on('click', () => ctx.select('node', n.id)).bindTooltip(`${lang === 'hi' ? n.hi : n.name} (${t('syn.tag')})`).addTo(m.groups.warehouses);
    } else {
      L.circleMarker([n.lat, n.lon], { radius: 4, color: '#3b4a5a', weight: 1, fillColor: '#9fb0c2', fillOpacity: .9 }).on('click', () => ctx.select('node', n.id)).bindTooltip(`${lang === 'hi' ? n.hi : n.name} (${t('syn.tag')})`).addTo(m.groups.dealers);
    }
  }
  for (const p of Object.values(st.plans)) {
    if (p.grade !== gr || !['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT'].includes(p.status)) continue;
    for (const l of p.legs) {
      const a = st.nodes[l.from], b = st.nodes[p.dest]; if (!a || !b) continue;
      L.polyline([[a.lat, a.lon], [b.lat, b.lon]], { color: '#52606d', weight: 2, dashArray: '6 6', opacity: .9 }).bindTooltip(t('map.link.schematic', { plan: p.id, q: l.q })).addTo(m.groups.links);
      const key = l.from + '>' + p.dest, rt = ctx.routeCache[key];
      if (rt && rt.coords) L.polyline(rt.coords, { color: '#0b5cab', weight: 4, opacity: .85 }).bindTooltip(t('map.route.road', { km: rt.distKm })).addTo(m.groups.routes);
    }
  }
  const z = m.map.getZoom(), selB = ctx.sel.block, selC = ctx.sel.caseId, farmsOn = z >= 8 || !!selD;
  for (const d of Object.values(st.districts)) { const r = rows[d.id]; if (!r) continue; L.marker([d.lat, d.lon], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'cover-lbl cv-' + r.risk, html: '<b>' + (Math.round(r.cover * 10) / 10) + '</b>', iconSize: [34, 16], iconAnchor: [-10, 8] }) }).bindTooltip(t('map.tip.cover', { d: lang === 'hi' ? d.hi : d.name, c: Math.round(r.cover * 10) / 10 })).addTo(m.groups.availability); }
  if (farmsOn) for (const c of Object.values(st.cases)) {
    if (selD && c.districtId !== selD && z < 10) continue;
    const ss = E.soilStatus(st, c), isSel = c.id === selC, inBlk = c.blockId === selB, fill = m.on.soil ? SOILC[ss] : (m.on.crop ? CROPC[c.crop] || '#556' : '#0b3a5a'), line = m.on.crop ? CROPC[c.crop] || '#556' : '#0b2a4a';
    const tip = t('map.tip.farm', { id: c.id, crop: lang === 'hi' ? c.cropHi : c.crop, soil: t('soil.' + ss) }), pick = () => ctx.selectMany({ district: c.districtId, block: c.blockId, caseId: c.id });
    if (z >= 13 || isSel || inBlk) L.polygon(c.geom, { color: isSel ? '#6b2d8a' : line, weight: isSel ? 3 : 1.5, fillColor: fill, fillOpacity: .7 }).on('click', pick).bindTooltip(tip).addTo(m.groups.farms);
    else L.circleMarker([c.lat, c.lon], { radius: isSel ? 6 : 3.5, color: line, weight: 1.5, fillColor: fill, fillOpacity: .9 }).on('click', pick).bindTooltip(tip).addTo(m.groups.farms);
  }
  const wsOf = id => Object.values(st.nodes).find(n => n.type === 'warehouse' && n.id === 'WH-' + id);
  for (const d of Object.values(st.districts)) for (const g2 of S.GRADES) for (const lot of E.lotsAt(st, E.whOf(d.id), g2)) { const x = st.lotStatus[lot.id]; const w = wsOf(d.id); if (x && x.status !== 'CLEARED' && w) L.marker([w.lat + 0.02, w.lon + 0.02], { icon: L.divIcon({ className: 'ico-qc', html: '<i>!</i>', iconSize: [18, 18] }), title: lot.id, keyboard: true }).on('click', () => ctx.selectMany({ district: d.id })).bindTooltip(t('map.tip.hold', { id: lot.id })).addTo(m.groups.quality); }
  for (const key of Object.keys(st.routeHolds)) { const [a, b] = key.split('>'), da = st.districts[a], db = st.districts[b]; if (da && db && st.routeHolds[key]) L.polyline([[da.lat, da.lon], [db.lat, db.lon]], { color: '#b3261e', weight: 5, opacity: .8, dashArray: '2 8' }).bindTooltip(t('map.tip.routehold', { id: key })).addTo(m.groups.quality); }
  for (const b of Object.values(st.blocks)) if (b.pilotCluster) L.marker([b.lat, b.lon], { icon: L.divIcon({ className: 'ico-pilot', html: '<i>★</i>', iconSize: [22, 22] }), keyboard: true, title: b.name }).on('click', () => ctx.selectMany({ district: b.districtId, block: b.id })).bindTooltip(t('map.tip.pilot', { name: lang === 'hi' ? b.hi : b.name })).addTo(m.groups.pilot);
  if (selB && st.blocks[selB]) { const b = st.blocks[selB]; L.circle([b.lat, b.lon], { radius: 6500, color: '#6b2d8a', weight: 1.5, dashArray: '4 6', fillOpacity: .04, interactive: false }).bindTooltip(t('map.tip.block', { name: lang === 'hi' ? b.hi : b.name })).addTo(m.groups.farms); }
  for (const tr of st.transit.filter(x => x.state === 'IN_TRANSIT')) {
    const a = st.nodes[tr.from], b = st.nodes[tr.to]; if (!a || !b) continue;
    const ic = L.divIcon({ className: 'ico-lot', html: '<i></i>', iconSize: [16, 16] });
    L.marker([(a.lat + b.lat) / 2, (a.lon + b.lon) / 2], { icon: ic, title: tr.id, keyboard: true }).on('click', () => ctx.select('node', tr.to)).bindTooltip(t('map.lot.tip', { id: tr.id, lots: tr.lots.map(x => x.id).join(', '), q: tr.qty })).addTo(m.groups.lots);
  }
  LAYERS.forEach(k => { if (m.on[k] && !m.map.hasLayer(m.groups[k])) m.groups[k].addTo(m.map); if (!m.on[k] && m.map.hasLayer(m.groups[k])) m.map.removeLayer(m.groups[k]); });
  const expl = ctx.route === 'graph' || ctx.route === 'map', key = lang + '|' + expl + '|' + LAYERS.map(k => +m.on[k]).join('');
  if (m.rendered !== key) {
    const hi = lang === 'hi';
    m.rendered = key; m.layersUI.replaceChildren(h('legend', {}, t('map.layers')), ...LAYERS.map(k => h('label', { class: 'chk lay' }, h('input', { type: 'checkbox', checked: m.on[k], 'data-layer': k, onchange: e => { m.on[k] = e.target.checked; refresh(ctx); } }), ' ' + t('map.layer.' + k),
      expl && LX[k] ? h('small', { class: 'lay-x', 'data-layer-x': k }, hi ? LX[k][1] : LX[k][0], ' ', h('em', { class: 'lay-c lay-' + LX[k][2] }, hi ? LC[LX[k][2]][1] : LC[LX[k][2]][0])) : null)));
    m.legend.replaceChildren(h('span', { class: 'lgi' }, h('i', { class: 'farmdot' }), t('map.legend.farm')), h('span', { class: 'lgi' }, h('i', { class: 'pilotdot' }), t('map.legend.pilot')), h('span', { class: 'lgi' }, h('i', { class: 'qcdot' }), t('map.legend.quality')), h('span', { class: 'lgi' }, h('i', { class: 'soilsw' }), t('map.legend.soil')), h('span', { class: 'lgi' }, t('map.legend.cover')),h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.ok }), t('risk.ok')), h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.watch }), t('risk.watch')), h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.critical }), t('risk.critical')),
      h('span', { class: 'lgi' }, h('i', { class: 'sq' }), t('map.legend.wh')), h('span', { class: 'lgi' }, h('i', { class: 'dealerdot' }), t('map.legend.dealer')), h('span', { class: 'lgi' }, h('i', { class: 'dash' }), t('map.legend.schematic')), h('span', { class: 'lgi' }, h('i', { class: 'solid' }), t('map.legend.road')), h('span', { class: 'lgi' }, h('i', { class: 'diamond' }), t('map.legend.lot')));
    m.coord.textContent = m.picked ? t('map.coord.sel', { lat: m.picked.lat, lon: m.picked.lon }) : t('map.coord.none');
  }
  m.status.textContent = t('map.status.' + m.status.dataset.status, { n: m.stats.loaded });
}
/** Fit the map to the current selection: farm > block > district > Rajasthan. */
function fit(ctx) {
  const m = get(ctx), st = ctx.state(), L = m.L, sel = ctx.sel; let pts = [];
  if (sel.caseId && st.cases[sel.caseId]) pts = st.cases[sel.caseId].geom;
  else if (sel.block && st.blocks[sel.block]) pts = Object.values(st.cases).filter(c => c.blockId === sel.block).flatMap(c => c.geom);
  else if (sel.district && st.districts[sel.district]) pts = Object.values(st.cases).filter(c => c.districtId === sel.district).map(c => [c.lat, c.lon]).concat([[st.districts[sel.district].lat, st.districts[sel.district].lon]]);
  m.map.invalidateSize();
  if (pts.length) m.map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: sel.caseId ? 15 : 11, animate: false }); else m.map.fitBounds(RAJ_BOUNDS, { padding: [30, 24], animate: false });
}
/** Fetch a road route for one link on explicit user request. Never automatic, never persisted. */
async function fetchRoute(ctx, from, to) {
  const st = ctx.state(), a = st.nodes[from], b = st.nodes[to], key = from + '>' + to, ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: ctl.signal, mode: 'cors' }); if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json(); const rt = j.routes && j.routes[0]; if (!rt) throw new Error('NO_ROUTE');
    ctx.routeCache[key] = { coords: rt.geometry.coordinates.map(([lo, la]) => [la, lo]), distKm: Math.round(rt.distance / 100) / 10, durMin: Math.round(rt.duration / 60) };
  } catch (e) { ctx.routeCache[key] = { error: String(e && e.name === 'AbortError' ? 'TIMEOUT' : (e && e.message) || e) }; }
  finally { clearTimeout(tm); }
  return ctx.routeCache[key];
}
g.URV.map = { get, refresh, fetchRoute, fit, LAYERS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
