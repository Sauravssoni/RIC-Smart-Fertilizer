/* The 90-second evaluator journey: five scenes on the real simulation engine.
 * Isolation: starting stashes the visitor's own simulation (store.stash) and runs on a clean seed; Restore puts it back.
 * Honesty: every state change below is an engine action (a real envelope through ingestion, or a role action flagged scripted:true).
 * Scene numbers come from engine metrics captured before/after the event; the only thing held here is progress (scene, elapsed, snapshots). */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h, svg } = U, E = URV.engine, A = URV.adapters, FL = URV.flowUI;
const V = URV.views = URV.views || {};
const KEY = 'urvara.story.v1', D = 'SIK', GR = 'DAP', LAST = 4;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const store0 = (() => { try { return g.sessionStorage; } catch (e) { return null; } })();
const blank = () => ({ active: false, scene: 0, max: 0, elapsed: 0, paused: false, reveal: 0, before: null, after: null, envId: null, fired: {}, err: null });
let S = (() => { try { const o = JSON.parse(store0 && store0.getItem(KEY) || 'null'); return o && o.active ? Object.assign(blank(), o) : blank(); } catch (e) { return blank(); } })();
const save = () => { if (store0) { try { store0.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable: progress is then kept in memory only */ } } };
const DUR = [14, 16, 18, 18, 18];     // seconds per scene; the whole journey is about 84 s of autoplay
const REVEAL_EVERY = [0, 1800, 1500, 0, 0];

/* ---------- engine helpers (read-only unless named act*) ---------- */
const livePlan = s => Object.values(s.plans).filter(p => !p.seed && p.districtId === D && p.grade === GR && !['SUPERSEDED', 'CANCELLED'].includes(p.status)).pop() || null;
const envRec = s => (S.envId ? s.envelopes.find(e => e.id === S.envId) || null : null);
const nm = (s, id, hi) => { const d = s.districts[id]; return d ? (hi ? d.hi : d.name) : id; };
const whName = (s, w, hi) => nm(s, E.distOf ? E.distOf(w) : w.slice(3), hi);
function actInject(ctx) {
  const s0 = ctx.state(); if (envRec(s0)) return;
  S.before = FL.snap(s0, D, GR); const rec = ctx.injectEnvelope('IFMS_DBT', 'SALES_VELOCITY', { districtId: D, grade: GR, changePct: 40, unit: 'pct' }, 5);
  S.envId = rec ? rec.id : null; S.after = FL.snap(ctx.state(), D, GR); S.err = rec && rec.status === 'ACCEPTED' ? null : 'REJECTED'; save();
}
/** Drive the live plan through the real workflow until it reaches one of `until`. Every action is a scripted role action. */
function actPlan(ctx, until) {
  for (let i = 0; i < 10; i++) {
    const s = ctx.state(), p = livePlan(s); if (!p || until.includes(p.status)) return; let a = null;
    if (p.status === 'PROPOSED') a = ctx.actAs('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED: simulated district recommendation' });
    else if (p.status === 'RECOMMENDED') a = ctx.actAs('state', 'approve_plan', { planId: p.id });
    else if (p.status === 'APPROVED') { a = ctx.actAs('dealer', 'dispatch', { planId: p.id }); if (a && a.outcome === 'REJECTED') a = ctx.actAs('state', 'revalidate_plan', { planId: p.id }); }
    else if (p.status === 'IN_TRANSIT') s.transit.filter(t => t.planId === p.id && t.state === 'IN_TRANSIT').forEach(t => { a = ctx.actAs('dealer', 'receive', { transitId: t.id }); });
    else return;
    if (!a) return;
  }
}
function actDeliver(ctx) {
  /* Dispatch and warehouse receipt only. The engine has no dealer-shelf or farmer-collection event for this transfer, so none is simulated or claimed. */
  actPlan(ctx, ['RECEIVED']);
}
const delivered = s => { const p = livePlan(s); return !!p && p.status === 'RECEIVED'; };
const dealerT = s => Object.values(s.nodes).filter(n => n.type === 'dealer' && n.districtId === D).reduce((a, n) => a + ((s.dealerStock[n.id] || {})[GR] || 0), 0);
const approved = p => !!p && ['APPROVED', 'IN_TRANSIT', 'RECEIVED'].includes(p.status);
/** Make sure the engine is in the state a scene describes, so jumping ahead never shows invented numbers. */
function ensure(ctx, i) { if (i >= 2) actInject(ctx); if (i >= 4) { const p = livePlan(ctx.state()); if (p && !approved(p)) actPlan(ctx, ['APPROVED']); } }

/* ---------- journey control ---------- */
let ctxRef = null, timer = null, last = 0;
function go(ctx, i, o) {
  const n = Math.max(0, Math.min(LAST, i)); ensure(ctx, n);
  S.scene = n; S.max = Math.max(S.max, n); S.elapsed = 0; S.fired = {}; S.reveal = (o && o.instant) || n < S.max || S.paused ? full(n) : 0; S.focus = true; save(); ctx.render();
}
const full = n => (n === 1 ? 7 : n === 2 ? 7 : 0);
function start(ctx) {
  ctxRef = ctx; if (!S.active) { const r = ctx.store.stash(); if (!r.ok) { ctx.goAny('story'); S.err = 'BLOCKED'; return r; } if (URV.guide) URV.guide.exit(ctx); S = Object.assign(blank(), { active: true }); }
  ctx.selectMany({ district: null, block: null, caseId: null, fgNode: null, rail: null }); save(); ensureTimer(); S.focus = true; ctx.goAny('story'); return { ok: true };
}
function replay(ctx) { ctx.store.archiveAndReset(); S = Object.assign(blank(), { active: true }); save(); S.focus = true; ctx.render(); }
function leave(ctx, to) { S.active = false; S.paused = true; save(); ctx.goAny(to || 'home'); }
function restore(ctx) { S = blank(); save(); if (URV.guide) URV.guide.exit(ctx); const r = ctx.store.restore(); ctx.selectMany({ district: null, block: null, caseId: null, fgNode: null, rail: null }); ctx.goAny('home'); return r; }
function drill(ctx, route) { S.paused = true; save(); ctx.goAny(route); }
function ensureTimer() { if (!timer) { last = Date.now(); timer = g.setInterval(tick, 250); } }
function tick() {
  const ctx = ctxRef, now = Date.now(), dt = now - last; last = now;
  if (!S.active || !ctx || ctx.route !== 'story' || S.paused || g.document.hidden) return;
  S.elapsed += dt; const i = S.scene, ms = DUR[i] * 1000, bar = g.document.getElementById('st-bar'); if (bar) bar.style.width = Math.min(100, S.elapsed / ms * 100) + '%';
  const every = REVEAL_EVERY[i];
  if (every) { const base = i === 2 ? 1 : 0, r = Math.min(full(i), base + Math.floor(S.elapsed / every)); if (r > S.reveal) { S.reveal = r; ctx.render(); } }
  if (i === 3 && !S.fired.a && S.elapsed > ms * 0.5) { S.fired.a = true; actPlan(ctx, ['APPROVED']); }
  if (i === 4 && !S.fired.a && S.elapsed > ms * 0.35) { S.fired.a = true; actDeliver(ctx); }
  if (S.elapsed >= ms && i < LAST) go(ctx, i + 1);
}

/* ---------- visuals ---------- */
const RC = { critical: '#b3261e', watch: '#b26a00', ok: '#1b7a43' };
function ecosystem(ctx) {
  const hi = ctx.lang === 'hi', srcs = Object.values(A.SOURCES), cx = 220, cy = 160, R = 118;
  const nodes = srcs.map((s, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / srcs.length, x = cx + R * 1.18 * Math.cos(a), y = cy + R * Math.sin(a);
    return svg('g', { class: 'eco-n', 'data-source': s.id }, svg('line', { x1: cx, y1: cy, x2: x, y2: y, class: 'eco-l' }), svg('rect', { x: x - 56, y: y - 15, width: 112, height: 30, rx: 6, class: 'eco-b' }), svg('text', { x, y: y + 4, class: 'eco-t', 'text-anchor': 'middle' }, hi ? s.hi : s.name)); });
  return h('figure', { class: 'st-fig eco', id: 'st-eco' }, svg('svg', { viewBox: '0 0 440 320', role: 'img', 'aria-label': L(ctx, ['Eight existing government systems around the URVARA layer. Dashed lines mean proposed, not connected.', 'URVARA परत के चारों ओर आठ मौजूदा सरकारी प्रणालियाँ। टूटी रेखा का अर्थ: प्रस्तावित, जुड़ी नहीं।']) },
    nodes, svg('ellipse', { cx, cy, rx: 62, ry: 34, class: 'eco-hub' }), svg('text', { x: cx, y: cy - 2, class: 'eco-ht', 'text-anchor': 'middle' }, 'URVARA'), svg('text', { x: cx, y: cy + 14, class: 'eco-hs', 'text-anchor': 'middle' }, L(ctx, ['forecast + coordination', 'पूर्वानुमान + समन्वय']))),
    h('figcaption', {}, L(ctx, ['Eight existing systems remain authoritative. Here each is a simulated adapter; none is connected.', 'आठ मौजूदा प्रणालियाँ अधिकृत बनी रहती हैं। यहाँ हर एक अनुकरण-अडैप्टर है; कोई भी जुड़ी नहीं है।'])));
}
const ZOOM = { w: 440, h: 380 };
function zoomMap(ctx, reveal) {
  const s = ctx.state(), hi = ctx.lang === 'hi', X0 = 69.8, X1 = 78.2, Y0 = 30.3, Y1 = 23.5, px = lon => 24 + (lon - X0) / (X1 - X0) * (ZOOM.w - 48), py = lat => 24 + (lat - Y0) / (Y1 - Y0) * (ZOOM.h - 48);
  const sk = s.districts[D], sx = px(sk.lon), sy = py(sk.lat), rows = E.districtRows(s, GR, 1), by = Object.fromEntries(rows.map(r => [r.districtId, r]));
  const cs0 = s.cases[caseId(s)], cb0 = cs0 ? s.blocks[cs0.blockId] : null, fx0 = cb0 ? px(cb0.lon) : sx, fy0 = cb0 ? py(cb0.lat) : sy;
  const tf = (x, y, k) => 'translate(' + (ZOOM.w / 2 - x * k) + 'px,' + (ZOOM.h / 2 - y * k) + 'px) scale(' + k + ')', T0 = 'translate(0px,0px) scale(1)', T1 = tf(sx, sy, 3.2), T2 = tf(fx0, fy0, 9);
  const to = reveal >= 2 ? T2 : reveal === 1 ? T1 : T0, from = reveal >= 3 ? T2 : reveal === 2 ? T1 : T0;
  const blocks = Object.values(s.blocks).filter(b => b.districtId === D), fx = fx0 + 1.2, fy = fy0 - 1.2;
  const grat = [];
  for (let lon = 70; lon <= 78; lon++) grat.push(svg('line', { x1: px(lon), y1: 0, x2: px(lon), y2: ZOOM.h, class: 'zm-g' }));
  for (let lat = 24; lat <= 30; lat++) grat.push(svg('line', { x1: 0, y1: py(lat), x2: ZOOM.w, y2: py(lat), class: 'zm-g' }));
  const grp = svg('g', { class: 'zm' + (reveal >= 2 ? ' z2' : ''), style: 'transform:' + from }, grat, Object.values(s.districts).map(d => svg('g', { 'data-district': d.id }, svg('circle', { cx: px(d.lon), cy: py(d.lat), r: d.id === D ? 6 : 4, fill: d.id === D ? RC[(by[d.id] || {}).risk || 'ok'] : '#9aa7a0', class: 'zm-c' }), d.id === D || reveal < 1 ? svg('text', { x: px(d.lon) + 8, y: py(d.lat) + 3, class: 'zm-t' }, hi ? d.hi : d.name) : null)),
    reveal >= 1 ? blocks.map(b => svg('g', { class: 'zm-b', 'data-block': b.id }, svg('circle', { cx: px(b.lon), cy: py(b.lat), r: 1.7, class: 'zm-bc' }), svg('text', { x: px(b.lon) + 3, y: py(b.lat) + 1, class: 'zm-bt' }, hi ? b.hi : b.name))) : null,
    reveal >= 2 ? svg('g', { class: 'zm-farm' }, svg('circle', { cx: fx, cy: fy, r: 1.2, class: 'zm-f' }), svg('text', { x: fx + 2, y: fy + .5, class: 'zm-ft' }, L(ctx, ['synthetic farm', 'काल्पनिक खेत']))) : null);
  if (from !== to) g.requestAnimationFrame(() => g.requestAnimationFrame(() => { grp.style.transform = to; }));
  return h('figure', { class: 'st-fig zmf', id: 'st-zoom' }, svg('svg', { viewBox: '0 0 ' + ZOOM.w + ' ' + ZOOM.h, role: 'img', 'aria-label': L(ctx, ['Map moving from Rajasthan to Sikar district and a synthetic farm. Approximate locations; no boundaries.', 'राजस्थान से सीकर जिले और एक काल्पनिक खेत तक बढ़ता नक्शा। अनुमानित स्थान; कोई सीमा नहीं।']) }, grp),
    h('figcaption', {}, L(ctx, ['Approximate public coordinates · the farm is fictional and has no real owner or boundary', 'अनुमानित सार्वजनिक निर्देशांक · खेत काल्पनिक है, उसका कोई असली मालिक या सीमा नहीं'])));
}
const NODE_TXT = {
  plot: ['The crop and area', 'फसल और रकबा', 'Tells how much nutrient the crop will need.', 'बताता है कि फसल को कितने पोषक तत्व चाहिए होंगे।'],
  soil: ['Soil test', 'मिट्टी की जाँच', 'Shows what the soil already has, so less is wasted.', 'दिखाता है कि मिट्टी में पहले से क्या है, ताकि बर्बादी कम हो।'],
  weather: ['Weather outlook', 'मौसम का अनुमान', 'Rain changes when and how much fertilizer is bought.', 'बारिश से तय होता है कि खाद कब और कितनी खरीदी जाएगी।'],
  rule: ['Approved dose rule', 'स्वीकृत मात्रा-नियम', 'Not bundled here: URVARA shows no dose until an approved rule exists.', 'यहाँ शामिल नहीं: स्वीकृत नियम मिलने तक URVARA कोई मात्रा नहीं बताती।'],
  demand: ['Demand estimate', 'माँग का अनुमान', 'Farm needs add up to a district forecast.', 'खेतों की ज़रूरतें जुड़कर ज़िले का पूर्वानुमान बनती हैं।'],
};
const CROP_HI = { Mustard: 'सरसों', Wheat: 'गेहूँ', Gram: 'चना', Barley: 'जौ' };
const caseId = s => { const c = Object.values(s.cases).find(x => x.districtId === D); return c ? c.id : null; };
function farmItems(ctx, reveal) {
  const s = ctx.state(), id = caseId(s), fg = id ? E.farmGraph(s, id) : null; if (!fg) return h('p', { class: 'hint' }, '—');
  const keys = ['plot', 'soil', 'weather', 'rule', 'demand'], hi = ctx.lang === 'hi', byK = Object.fromEntries(fg.nodes.map(n => [n.key, n]));
  const val = (k, n) => { const d = n.data; if (k === 'plot') return (hi ? CROP_HI[d.crop] || d.crop : d.crop) + ' · ' + d.areaHa + ' ' + L(ctx, ['ha', 'हेक्टेयर']); if (k === 'soil') return ctx.t('soil.' + d.status); if (k === 'weather') return d.rainfallDevPct == null ? L(ctx, ['no forecast received yet', 'अभी कोई पूर्वानुमान नहीं मिला']) : (d.rainfallDevPct > 0 ? '+' : '') + d.rainfallDevPct + '% ' + L(ctx, ['rain vs normal', 'बारिश (सामान्य से)']); if (k === 'rule') return L(ctx, ['not available', 'उपलब्ध नहीं']); return 'P50 ' + U.nf(d.p50, 0) + ' t · ' + U.nf(d.coverDays, 1) + ' ' + L(ctx, ['days', 'दिन']); };
  return h('ul', { class: 'zm-list', id: 'st-farm', 'aria-label': (id || '') + ' ' + L(ctx, ['evidence', 'साक्ष्य']) },
    keys.map((k, i) => { const n = byK[k], on = reveal >= i + 3; return h('li', { class: 'zl' + (on ? ' on' : ' off') + (on && reveal === i + 3 ? ' new' : ''), 'data-node': k }, h('strong', {}, L(ctx, [NODE_TXT[k][0], NODE_TXT[k][1]])), on && n ? [h('span', { class: 'zl-v' }, val(k, n)), h('small', {}, L(ctx, [NODE_TXT[k][2], NODE_TXT[k][3]]))] : null); }));
}
function numbers(ctx) {
  const b = S.before, a = S.after; if (!b || !a) return null; const hi = ctx.lang === 'hi';
  const t = (id, lab, from, to, tone) => h('div', { class: 'nm ' + (tone || ''), id }, h('small', {}, lab), h('span', {}, h('s', {}, from), ' → ', h('b', {}, to)));
  return h('div', { class: 'nms', id: 'st-nums' }, t('nm-p50', L(ctx, ['Likely demand (P50)', 'संभावित माँग (P50)']), U.nf(b.p50, 0) + ' t', U.nf(a.p50, 0) + ' t'),
    t('nm-cover', L(ctx, ['Days of stock left', 'स्टॉक कितने दिन चलेगा']), U.nf(b.cover, 1), U.nf(a.cover, 1), a.risk), t('nm-risk', L(ctx, ['Status', 'स्थिति']), (b.risk === 'ok' ? L(ctx, ['Enough', 'पर्याप्त']) : b.risk), a.risk === 'ok' ? L(ctx, ['Enough', 'पर्याप्त']) : a.risk === 'watch' ? L(ctx, ['Watch', 'निगरानी']) : L(ctx, ['Critical', 'गंभीर']), a.risk));
}
function transfer(ctx) {
  const s = ctx.state(), p = livePlan(s), hi = ctx.lang === 'hi'; if (!p) return h('p', { class: 'status warn', id: 'st-noplan' }, L(ctx, ['The optimiser found no transfer to recommend.', 'योजना इंजन को कोई स्थानांतरण सुझाने की ज़रूरत नहीं मिली।']));
  const legs = p.legs || [], dest = whName(s, 'WH-' + D, hi), unserved = p.unserved || 0, need = p.need != null ? p.need : p.qty + unserved;
  const ladder = [['auto', ['Automatic recommendation', 'स्वचालित सुझाव'], true, true], ['dist', ['District recommends', 'ज़िला अनुशंसा करता है'], false, ['RECOMMENDED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED'].includes(p.status)], ['state', ['State approves', 'राज्य अनुमोदन देता है'], false, approved(p)]];
  return h('div', { class: 'tf', id: 'st-transfer', 'data-plan': p.id, 'data-status': p.status },
    h('div', { class: 'tf-route' }, legs.map(l => h('div', { class: 'tf-leg' }, h('strong', {}, whName(s, l.from, hi)), h('span', { class: 'tf-q' }, '→ ' + U.nf(l.q, 0) + ' t →'), h('strong', {}, dest)))),
    h('dl', { class: 'tf-d' },
      h('div', {}, h('dt', {}, L(ctx, ['Shortfall to cover', 'जितनी कमी पूरी करनी है'])), h('dd', {}, U.nf(need, 0) + ' t')),
      h('div', {}, h('dt', {}, L(ctx, ['Recommended', 'सुझाई गई मात्रा'])), h('dd', {}, U.nf(p.qty, 0) + ' t')),
      h('div', {}, h('dt', {}, L(ctx, ['Still unmet', 'फिर भी बची कमी'])), h('dd', {}, U.nf(unserved, 0) + ' t')),
      legs.slice(0, 1).map(l => [h('div', {}, h('dt', {}, L(ctx, ['Donor keeps a reserve of', 'भेजने वाले ज़िले का सुरक्षित भंडार'])), h('dd', {}, E.CONST.RESERVE_DAYS + ' ' + L(ctx, ['days', 'दिन']))), h('div', {}, h('dt', {}, L(ctx, ['Donor stock after transfer lasts', 'भेजने के बाद उस ज़िले का स्टॉक चलेगा'])), h('dd', { id: 'tf-donor-after' }, U.nf(l.after, 1) + ' ' + L(ctx, ['days', 'दिन'])))])),
    h('ol', { class: 'tf-lad', 'aria-label': L(ctx, ['Who decides', 'निर्णय कौन लेता है']) }, ladder.map(([k, t, auto, done]) => h('li', { class: (done ? 'done ' : 'todo ') + (auto ? 'auto' : 'human'), 'data-rung': k }, h('span', {}, L(ctx, t)), h('small', {}, auto ? L(ctx, ['computed by the engine', 'इंजन द्वारा गणना']) : done ? L(ctx, ['simulated decision recorded', 'अनुकरित निर्णय दर्ज']) : L(ctx, ['needs a person', 'अधिकारी का निर्णय चाहिए']))))));
}
function delivery(ctx) {
  const s = ctx.state(), p = livePlan(s), hi = ctx.lang === 'hi'; if (!p) return null;
  const m = E.metrics(s, D, GR, 1), b = S.before, trs = s.transit.filter(t => t.planId === p.id), got = p.status === 'RECEIVED', rcv = trs.filter(t => t.state === 'RECEIVED'), qty = rcv.reduce((a, t) => a + t.qty, 0), last = rcv[rcv.length - 1];
  const rungs = [[['Authorised', 'अनुमोदित'], approved(p)], [['Dispatched', 'भेजा गया'], trs.length > 0], [['Received at the district warehouse', 'ज़िला गोदाम में प्राप्त'], got], [['Farmer’s view updated (simulated)', 'किसान के दृश्य में अद्यतन (अनुकरित)'], got]];
  const rows = s.audit.filter(a => a.type === 'ACTION').slice(-4);
  return h('div', { class: 'dl', id: 'st-delivery', 'data-plan-status': p.status },
    h('ol', { class: 'dl-steps' }, rungs.map(([t, d], i) => h('li', { class: d ? 'done' : 'todo', 'data-dl': i }, L(ctx, t)))),
    got && b ? h('div', { class: 'nms', id: 'st-stock' }, h('div', { class: 'nm' }, h('small', {}, L(ctx, ['District warehouse stock', 'ज़िला गोदाम का स्टॉक'])), h('span', {}, h('s', {}, U.nf(b.stock, 0) + ' t'), ' → ', h('b', {}, U.nf(m.stock, 0) + ' t'))), h('div', { class: 'nm ' + m.risk }, h('small', {}, L(ctx, ['Days of stock left', 'स्टॉक कितने दिन चलेगा'])), h('span', {}, h('s', {}, U.nf(S.after ? S.after.cover : b.cover, 1)), ' → ', h('b', {}, U.nf(m.cover, 1))))) : null,
    got && last ? h('p', { class: 'dl-farmer', id: 'st-farmer' }, h('b', {}, L(ctx, ['Farmer’s view (simulated, not sent): ', 'किसान का दृश्य (अनुकरित, भेजा नहीं गया): '])), ctx.t('ftask.received', { q: U.nf(qty, 0), at: U.fmtMin(last.receivedMin, ctx.lang) })) : null,
    got ? h('p', { class: 'dl-dealer', id: 'st-dealer' }, h('b', {}, L(ctx, ['Dealer stock, as reported: ', 'विक्रेताओं के पास स्टॉक (रिपोर्ट के अनुसार): '])), U.nf(dealerT(s), 1) + ' t. ', L(ctx, ['A warehouse receipt does not by itself put stock on dealers’ shelves. That needs a separate distribution step, which this tour does not simulate.', 'गोदाम में प्राप्ति से स्टॉक अपने आप विक्रेताओं तक नहीं पहुँचता। उसके लिए अलग वितरण-चरण चाहिए, जिसे यह यात्रा नहीं दिखाती।'])) : null,
    h('ul', { class: 'dl-audit', id: 'st-audit', 'aria-label': L(ctx, ['Audit record', 'लेखा-जोखा']) }, rows.map(a => h('li', {}, h('code', {}, '#' + a.n), ' ', ctx.t('act.' + a.action), ' · ', ctx.t('role.' + a.actor.role), ' · ', ctx.t('outcome.' + a.outcome), a.actor.scripted ? ' · ' + L(ctx, ['simulated', 'अनुकरित']) : ''))));
}
const NEXT = [
  ['fg', 'twin', ['FarmGraph: from one farm to a district', 'FarmGraph: एक खेत से ज़िले तक'], ['Open the digital twin and pick a farm', 'डिजिटल ट्विन खोलें और कोई खेत चुनें']],
  ['ops', 'command', ['Operational intelligence', 'संचालन की जानकारी'], ['Operations Centre: stock, forecasts and tasks', 'संचालन केंद्र: स्टॉक, पूर्वानुमान और कार्य']],
  ['ev', 'rails', ['Technical evidence', 'तकनीकी साक्ष्य'], ['Existing systems, models, tests and the pilot plan', 'मौजूदा प्रणालियाँ, मॉडल, परीक्षण और पायलट योजना']],
];
function close(ctx) {
  const info = ctx.store.stashInfo && ctx.store.stashInfo();
  return h('div', { class: 'st-close', id: 'st-close' }, h('p', { class: 'st-ask' }, h('strong', {}, '₹79.50 ' + L(ctx, ['lakh', 'लाख'])), ' · ', L(ctx, ['90 days', '90 दिन']), ' · ', L(ctx, ['Jaipur-first controlled pilot', 'जयपुर से शुरू होने वाला नियंत्रित पायलट'])),
    h('p', { class: 'hint' }, L(ctx, ['Everything above ran on synthetic data. Day 15, 35, 65 and 90 gates decide whether to continue.', 'ऊपर सब कुछ काल्पनिक डेटा पर चला। 15, 35, 65 और 90वें दिन की समीक्षा तय करती है कि आगे बढ़ना है या नहीं।'])),
    h('p', { class: 'st-next-h' }, h('strong', {}, L(ctx, ['Where to go next', 'आगे कहाँ जाएँ']))),
    h('ul', { class: 'st-next', id: 'st-next-steps' }, NEXT.map(([id, route, t, d]) => h('li', {}, h('button', { class: 'btn' + (id === 'ops' ? '' : ' sec'), id: 'st-' + id, 'data-next': route, onclick: () => leave(ctx, route) }, h('strong', {}, L(ctx, t)), h('small', {}, L(ctx, d)))))),
    h('div', { class: 'row' }, h('button', { class: 'btn link', id: 'st-replay', onclick: () => replay(ctx) }, L(ctx, ['Replay from the start', 'शुरू से फिर देखें'])), info ? h('button', { class: 'btn link', id: 'st-restore', onclick: () => restore(ctx) }, L(ctx, ['Restore my simulation', 'मेरा सिमुलेशन लौटाएँ'])) : null));
}

/* ---------- scenes ---------- */
const SCENES = [
  { id: 'existing', t: ['The systems that already exist', 'जो प्रणालियाँ पहले से मौजूद हैं'], line: ['Sales, farms, soil, weather and quality are already recorded in government systems. Those stay authoritative. URVARA adds one layer on top: it joins their evidence, forecasts ahead, and keeps people accountable.', 'बिक्री, खेत, मिट्टी, मौसम और गुणवत्ता का रिकॉर्ड पहले से सरकारी प्रणालियों में है, और वही अधिकृत रहता है। URVARA ऊपर एक परत जोड़ती है: साक्ष्य को जोड़ना, आगे का अनुमान लगाना और लोगों की जवाबदेही बनाए रखना।'], drill: ['rails', ['Inspect the eight systems', 'आठों प्रणालियाँ देखें']], vis: ctx => ecosystem(ctx) },
  { id: 'farmgraph', t: ['From Rajasthan to one farm', 'राजस्थान से एक खेत तक'], line: ['FarmGraph ties each farm’s crop, soil, weather and nutrient need to supply, so a district forecast is built from the ground up.', 'FarmGraph हर खेत की फसल, मिट्टी, मौसम और पोषक तत्वों की ज़रूरत को आपूर्ति से जोड़ता है, ताकि ज़िले का पूर्वानुमान खेतों से ऊपर की ओर बने।'], drill: ['twin', ['Explore the farm digital twin', 'खेत का डिजिटल ट्विन देखें']],
    vis: (ctx, r) => h('div', { class: 'st-two' }, zoomMap(ctx, r), farmItems(ctx, r)) },
  { id: 'intel', t: ['A real event, traced step by step', 'एक वास्तविक घटना, कदम-दर-कदम'], line: ['A synthetic sales report says DAP sales in Sikar jumped 40%. Watch the engine recompute the forecast and find the shortage before shelves empty.', 'एक काल्पनिक बिक्री रिपोर्ट बताती है कि सीकर में डीएपी की बिक्री 40% बढ़ गई। देखिए, इंजन कैसे पूर्वानुमान फिर से निकालता है और दुकानों में खाद खत्म होने से पहले कमी पकड़ लेता है।'], drill: ['activity', ['Open the full automation timeline', 'पूरी स्वचालन समयरेखा खोलें']],
    vis: (ctx, r) => { const s = ctx.state(), rec = envRec(s); return h('div', { class: 'st-col' }, numbers(ctx), FL.render(ctx, s, rec, { before: S.before, after: S.after }, { reveal: r, animate: true, id: 'st-flow' })); } },
  { id: 'distribute', t: ['Where the stock can come from', 'स्टॉक कहाँ से आ सकता है'], line: ['The optimiser proposes moving stock from a district that can spare it, without cutting that district’s protected reserve. It only recommends: people decide.', 'योजना इंजन ऐसे ज़िले से स्टॉक भेजने का सुझाव देता है जो उसे दे सकता है, और उस ज़िले का सुरक्षित भंडार नहीं घटाता। वह केवल सुझाव देता है; निर्णय अधिकारी लेते हैं।'], drill: ['inbox', ['Open the officer’s task list', 'अधिकारी की कार्य-सूची खोलें']],
    vis: ctx => transfer(ctx), act: { id: 'st-approve', label: ['Simulate district and state approval', 'ज़िला और राज्य की स्वीकृति अनुकरित करें'], run: ctx => { actPlan(ctx, ['APPROVED']); ctx.render(); }, done: s => approved(livePlan(s)) } },
  { id: 'deliver', t: ['Reached the district warehouse, every step on record', 'ज़िला गोदाम तक पहुँचा, हर कदम दर्ज'], line: ['The approved transfer is dispatched and received at the district warehouse. Warehouse stock, the farmer’s view and the audit record change together. Availability at dealers is a separate step.', 'अनुमोदित स्थानांतरण भेजा गया और ज़िला गोदाम में प्राप्त हुआ। गोदाम का स्टॉक, किसान का दृश्य और लेखा-जोखा एक साथ बदलते हैं। विक्रेता के पास उपलब्धता अलग चरण है।'], drill: ['assurance', ['Open the audit and assurance view', 'लेखा-जोखा और आश्वासन देखें']],
    vis: ctx => h('div', { class: 'st-col' }, delivery(ctx), delivered(ctx.state()) ? close(ctx) : null), act: { id: 'st-deliver', label: ['Simulate dispatch and warehouse receipt', 'भेजना और गोदाम में प्राप्ति अनुकरित करें'], run: ctx => { actDeliver(ctx); ctx.render(); }, done: s => delivered(s) } },
];

function controls(ctx) {
  const i = S.scene, sc = SCENES[i], s = ctx.state(), has = sc.act && !sc.act.done(s) && !!livePlan(s);
  return h('div', { class: 'st-ctl', role: 'group', 'aria-label': L(ctx, ['Journey controls', 'यात्रा के नियंत्रण']) },
    sc.act ? h('button', { class: 'btn st-act' + (has ? '' : ' done'), id: sc.act.id, disabled: !has, onclick: () => sc.act.run(ctx) }, has ? L(ctx, sc.act.label) : '✓ ' + L(ctx, ['Done (simulated)', 'हो गया (अनुकरित)'])) : null,
    h('div', { class: 'st-nav' },
      h('button', { class: 'btn sec', id: 'st-prev', disabled: i === 0, onclick: () => go(ctx, i - 1) }, '‹ ' + L(ctx, ['Previous', 'पिछला'])),
      h('button', { class: 'btn sec', id: 'st-pause', 'aria-pressed': String(S.paused), onclick: () => { S.paused = !S.paused; save(); ctx.render(); } }, S.paused ? '▶ ' + L(ctx, ['Play', 'चलाएँ']) : '❚❚ ' + L(ctx, ['Pause', 'रोकें'])),
      h('button', { class: 'btn' + (sc.act ? ' sec' : ''), id: 'st-next', disabled: i === LAST, onclick: () => go(ctx, i + 1) }, L(ctx, ['Next', 'अगला']) + ' ›')));
}
const intro = ctx => h('section', { class: 'st-intro', 'aria-labelledby': 'st-title' }, h('h1', { id: 'st-title', tabindex: '-1' }, L(ctx, ['A 90-second tour on the working system', '90 सेकंड में कार्यशील प्रणाली']),),
  h('p', {}, L(ctx, ['Five short scenes run on the real simulation engine. Your own simulation is set aside and can be restored at any point.', 'पाँच छोटे दृश्य असली सिमुलेशन इंजन पर चलते हैं। आपका अपना सिमुलेशन अलग रख दिया जाता है और कभी भी लौटाया जा सकता है।'])),
  h('button', { class: 'btn hm-primary', id: 'st-begin', onclick: () => start(ctx) }, L(ctx, ['Start the tour', 'यात्रा शुरू करें'])), S.err === 'BLOCKED' ? h('p', { class: 'status bad', role: 'alert' }, L(ctx, ['Your browser blocks saving a safe copy of your simulation, so the tour cannot start without risking it.', 'आपका ब्राउज़र आपके सिमुलेशन की सुरक्षित प्रति रखने से रोकता है, इसलिए यात्रा शुरू नहीं की जा सकती।'])) : null);

V.story = function (ctx) {
  ctxRef = ctx; if (!S.active) return intro(ctx);
  ensureTimer(); const i = S.scene, sc = SCENES[i], s = ctx.state();
  if (S.focus) { S.focus = false; g.setTimeout(() => { const t = g.document.getElementById('st-title'); if (t) t.focus({ preventScroll: true }); }, 0); }
  return h('section', { class: 'st', 'data-scene': sc.id, 'aria-label': L(ctx, ['Guided tour', 'निर्देशित यात्रा']) },
    h('div', { class: 'st-top' }, h('ol', { class: 'st-seg', 'aria-label': L(ctx, ['Scenes', 'दृश्य']) }, SCENES.map((x, k) => h('li', {}, h('button', { class: 'st-dot' + (k === i ? ' cur' : k < i ? ' past' : ''), 'aria-current': k === i ? 'step' : null, 'aria-label': L(ctx, ['Scene ' + (k + 1) + ': ' + x.t[0], 'दृश्य ' + (k + 1) + ': ' + x.t[1]]), onclick: () => go(ctx, k) }, h('span', {}, k + 1))))),
      h('div', { class: 'st-prog', role: 'presentation' }, h('i', { id: 'st-bar', style: 'width:' + Math.min(100, S.elapsed / (DUR[i] * 1000) * 100) + '%' })), h('span', { class: 'st-cnt', id: 'st-cnt' }, L(ctx, ['Scene ' + (i + 1) + ' of 5', 'दृश्य ' + (i + 1) + ' / 5']))),
    h('div', { class: 'st-main' },
      h('div', { class: 'st-text' }, h('h1', { id: 'st-title', tabindex: '-1' }, L(ctx, sc.t)), h('p', { class: 'st-line', id: 'st-line' }, L(ctx, sc.line)),
        S.err === 'REJECTED' && i >= 2 ? h('p', { class: 'status bad', role: 'alert' }, L(ctx, ['The simulated event was not accepted by the engine.', 'अनुकरित घटना को इंजन ने स्वीकार नहीं किया।'])) : null,
        i === 3 || i === 4 ? h('p', { class: 'hint st-sim' }, L(ctx, ['Approvals here are scripted for the demonstration and are labelled “simulated” in the audit record.', 'यहाँ की स्वीकृतियाँ प्रदर्शन के लिए पहले से तय हैं और लेखा-जोखा में “अनुकरित” चिह्नित हैं।'])) : null,
        h('button', { class: 'btn link', id: 'st-drill', onclick: () => drill(ctx, sc.drill[0]) }, L(ctx, sc.drill[1]) + ' ›')),
      h('div', { class: 'st-vis', 'aria-live': 'off' }, sc.vis(ctx, S.reveal))),
    controls(ctx),
    h('div', { class: 'st-iso', id: 'st-iso' }, S.scene < LAST ? h('button', { class: 'btn link', id: 'st-skip', onclick: () => go(ctx, LAST) }, L(ctx, ['Skip to the end', 'सीधे अंत तक'])) : null, h('span', {}, L(ctx, ['Running on a clean synthetic simulation. Your own session is saved safely.', 'एक साफ़ काल्पनिक सिमुलेशन पर चल रहा है। आपका अपना सत्र सुरक्षित रखा है।'])),
      h('button', { class: 'btn link', id: 'st-exit', onclick: () => leave(ctx, 'home') }, L(ctx, ['Exit the tour', 'यात्रा से बाहर निकलें'])), ctx.store.stashInfo && ctx.store.stashInfo() ? h('button', { class: 'btn link', id: 'st-restore2', onclick: () => restore(ctx) }, L(ctx, ['Restore my simulation', 'मेरा सिमुलेशन लौटाएँ'])) : null));
};

/** A small bar on dashboard pages while a journey is paused mid-way, so the visitor never loses their place. */
function pill(ctx) {
  if (!S.active || ctx.route === 'story') return null;
  return h('div', { class: 'status st-pill', id: 'st-pill', role: 'status' }, h('span', {}, L(ctx, ['Tour paused at scene ' + (S.scene + 1) + ' of 5', 'यात्रा दृश्य ' + (S.scene + 1) + ' / 5 पर रुकी है'])),
    h('button', { class: 'btn', id: 'st-return', onclick: () => { S.paused = false; save(); ctx.goAny('story'); } }, L(ctx, ['Return to the tour', 'यात्रा पर लौटें'])));
}
URV.story = { start, restore, replay, pill, state: () => S, SCENES: SCENES.length };
})(typeof globalThis !== 'undefined' ? globalThis : this);
