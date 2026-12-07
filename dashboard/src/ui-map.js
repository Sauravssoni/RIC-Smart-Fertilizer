/* Leaflet map singleton (Leaflet 1.9.4 is vendored locally, BSD-2-Clause).
 * Basemap = OpenStreetMap raster tiles (© OpenStreetMap contributors, ODbL) fetched by the browser.
 * No administrative boundaries are drawn: district points are approximate HQ-town anchors and every
 * warehouse/dealer is a SYNTHETIC offset. If tiles cannot load the map says so and shows a plain
 * lat/lon graticule instead — it never pretends the basemap is available. */
(function (g) {
'use strict';
const { h } = g.URV.ui, E = g.URV.engine, S = g.URV.seed;
const LAYERS = ['districts', 'warehouses', 'dealers', 'links', 'routes', 'lots'];
let inst = null;

function get(ctx) {
  if (inst) return inst;
  const L = g.L, el = h('div', { class: 'mapbox', role: 'application', 'aria-label': ctx.t('map.aria') });
  const host = h('div', { class: 'maphost' }, el), status = h('span', { class: 'map-status', role: 'status', 'data-status': 'loading' }, ctx.t('map.status.loading'));
  const coord = h('span', { class: 'map-coord', id: 'mapCoord' }, ctx.t('map.coord.none'));
  const layersUI = h('fieldset', { class: 'layers' }, h('legend', {}, ctx.t('map.layers')));
  const legend = h('div', { class: 'maplegend' });
  host.append(h('div', { class: 'maptools' }, status, coord), layersUI, legend);
  const map = L.map(el, { zoomControl: true, minZoom: 5, maxZoom: 12, keyboard: true }).setView([26.9, 74.9], 6);
  const stats = { loaded: 0, error: 0, startedAt: Date.now() }, grat = L.layerGroup();
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' }).addTo(map);
  const groups = Object.fromEntries(LAYERS.map(k => [k, L.layerGroup()])); const on = { districts: true, warehouses: true, dealers: false, links: true, routes: true, lots: true };
  let picked = null;
  function setStatus() {
    const unavailable = stats.loaded === 0 && (stats.error >= 2 || (typeof navigator !== 'undefined' && navigator.onLine === false));
    const s = stats.loaded > 0 ? 'loaded' : unavailable ? 'unavailable' : 'loading';
    status.dataset.status = s; status.textContent = ctx.t('map.status.' + s, { n: stats.loaded });
    if (s === 'unavailable') { if (!map.hasLayer(grat)) { for (let la = 22; la <= 31; la++) grat.addLayer(L.polyline([[la, 68], [la, 79]], { color: '#8aa0b4', weight: 1, interactive: false })); for (let lo = 68; lo <= 79; lo++) grat.addLayer(L.polyline([[22, lo], [31, lo]], { color: '#8aa0b4', weight: 1, interactive: false })); grat.addTo(map); } }
    else if (map.hasLayer(grat)) map.removeLayer(grat);
  }
  tiles.on('tileload', () => { stats.loaded++; setStatus(); }); tiles.on('tileerror', () => { stats.error++; setStatus(); });
  setTimeout(setStatus, 4000);
  if (typeof window !== 'undefined') { window.addEventListener('offline', setStatus); window.addEventListener('online', () => { map.invalidateSize(); tiles.redraw(); }); }
  map.on('click', e => {
    if (picked) map.removeLayer(picked); picked = L.circleMarker(e.latlng, { radius: 5, color: '#6b2d8a', weight: 2, fillOpacity: .3 }).addTo(map);
    coord.textContent = ctx.t('map.coord.sel', { lat: e.latlng.lat.toFixed(4), lon: e.latlng.lng.toFixed(4) }); inst.picked = { lat: +e.latlng.lat.toFixed(4), lon: +e.latlng.lng.toFixed(4) };
  });
  LAYERS.forEach(k => { groups[k].addTo(map); });
  inst = { el: host, map, groups, on, stats, status, coord, layersUI, legend, L, picked: null, rendered: '' };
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
  for (const tr of st.transit.filter(x => x.state === 'IN_TRANSIT')) {
    const a = st.nodes[tr.from], b = st.nodes[tr.to]; if (!a || !b) continue;
    const ic = L.divIcon({ className: 'ico-lot', html: '<i></i>', iconSize: [16, 16] });
    L.marker([(a.lat + b.lat) / 2, (a.lon + b.lon) / 2], { icon: ic, title: tr.id, keyboard: true }).on('click', () => ctx.select('node', tr.to)).bindTooltip(t('map.lot.tip', { id: tr.id, lots: tr.lots.map(x => x.id).join(', '), q: tr.qty })).addTo(m.groups.lots);
  }
  LAYERS.forEach(k => { if (m.on[k] && !m.map.hasLayer(m.groups[k])) m.groups[k].addTo(m.map); if (!m.on[k] && m.map.hasLayer(m.groups[k])) m.map.removeLayer(m.groups[k]); });
  const key = lang + '|' + LAYERS.map(k => +m.on[k]).join('');
  if (m.rendered !== key) {
    m.rendered = key; m.layersUI.replaceChildren(h('legend', {}, t('map.layers')), ...LAYERS.map(k => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: m.on[k], 'data-layer': k, onchange: e => { m.on[k] = e.target.checked; refresh(ctx); } }), ' ' + t('map.layer.' + k))));
    m.legend.replaceChildren(h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.ok }), t('risk.ok')), h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.watch }), t('risk.watch')), h('span', { class: 'lgi' }, h('i', { class: 'dot', style: 'background:' + RC.critical }), t('risk.critical')),
      h('span', { class: 'lgi' }, h('i', { class: 'sq' }), t('map.legend.wh')), h('span', { class: 'lgi' }, h('i', { class: 'dealerdot' }), t('map.legend.dealer')), h('span', { class: 'lgi' }, h('i', { class: 'dash' }), t('map.legend.schematic')), h('span', { class: 'lgi' }, h('i', { class: 'solid' }), t('map.legend.road')), h('span', { class: 'lgi' }, h('i', { class: 'diamond' }), t('map.legend.lot')));
    m.coord.textContent = m.picked ? t('map.coord.sel', { lat: m.picked.lat, lon: m.picked.lon }) : t('map.coord.none');
  }
  m.status.textContent = t('map.status.' + m.status.dataset.status, { n: m.stats.loaded });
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
g.URV.map = { get, refresh, fetchRoute, LAYERS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
