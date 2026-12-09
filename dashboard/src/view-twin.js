/* FarmGraph digital twin: a map-centred workspace. Default view is a calm overview (districts and the pilot); selecting a district or a
 * synthetic farm switches on the farm, soil and warehouse layers and updates a four-question panel:
 *   What is this? What evidence supports it? What does URVARA derive from it? What decision does it enable?
 * All figures come from the engine (metrics, farmGraph, envelopes). Locations are approximate public reference points or synthetic anchors. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h, nf } = U, E = URV.engine, PV = URV.prov, M = URV.map;
const V = URV.views = URV.views || {};
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const CAT = [
  ['ctx', ['Agricultural context', 'कृषि संदर्भ'], ['districts', 'pilot', 'crop']],
  ['evi', ['Soil and crop evidence', 'मिट्टी और फसल साक्ष्य'], ['soil', 'farms']],
  ['sup', ['Demand and supply', 'माँग और आपूर्ति'], ['availability', 'warehouses', 'dealers']],
  ['dst', ['Distribution', 'वितरण'], ['links', 'routes']],
  ['qa', ['Quality and accountability', 'गुणवत्ता और जवाबदेही'], ['quality', 'lots']],
];
const OVERVIEW = ['districts', 'availability', 'pilot'], DETAIL = ['districts', 'availability', 'pilot', 'farms', 'soil', 'warehouses'];
let touched = false, inited = false, lastKey = null;
const CROP_HI = { Mustard: 'सरसों', Wheat: 'गेहूँ', Gram: 'चना', Barley: 'जौ', Cotton: 'कपास', Bajra: 'बाजरा' };

function setLayers(ctx, keys) { const m = M.get(ctx); M.LAYERS.forEach(k => { m.on[k] = keys.includes(k); }); }
function applyDefaults(ctx) {
  if (touched) return; const sel = ctx.sel, key = [sel.district, sel.caseId].join('|'); if (key === lastKey && inited) return; lastKey = key;
  if (!g.L) return; setLayers(ctx, sel.district || sel.caseId ? DETAIL : OVERVIEW); inited = true;
}
function toggles(ctx) {
  if (!g.L) return null; const m = M.get(ctx);
  const cats = CAT.map(([k, t, keys]) => { const on = keys.filter(x => m.on[x]).length, all = on === keys.length;
    return h('button', { class: 'chip-btn' + (on ? ' on' : ''), id: 'tw-cat-' + k, 'data-cat': k, 'aria-pressed': String(all), title: keys.map(x => ctx.t('map.layer.' + x)).join(' · '),
      onclick: () => { touched = true; const to = !all; keys.forEach(x => { m.on[x] = to; }); M.refresh(ctx); ctx.render(); } }, L(ctx, t), h('small', {}, ' ' + on + '/' + keys.length)); });
  const adv = h('details', { class: 'tw-adv', id: 'tw-adv' }, h('summary', {}, L(ctx, ['Advanced layers', 'विस्तृत परतें'])),
    h('div', { class: 'tw-advl' }, M.LAYERS.map(k => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!m.on[k], 'data-layer': k, onchange: e => { touched = true; m.on[k] = e.target.checked; M.refresh(ctx); ctx.render(); } }), ' ' + ctx.t('map.layer.' + k)))));
  return h('div', { class: 'tw-layers' }, h('div', { class: 'tw-cats', role: 'group', 'aria-label': L(ctx, ['Map layers by category', 'श्रेणी के अनुसार नक्शे की परतें']) }, cats,
    h('button', { class: 'btn link', id: 'tw-reset', onclick: () => { touched = false; lastKey = null; applyDefaults(ctx); M.refresh(ctx); ctx.render(); } }, L(ctx, ['Reset view', 'दृश्य रीसेट करें'])) ), adv);
}
function picker(ctx) {
  const st = ctx.state(), hi = ctx.lang === 'hi', d = ctx.sel.district, cases = d ? Object.values(st.cases).filter(c => c.districtId === d) : [];
  return h('div', { class: 'tw-pick' },
    h('label', { for: 'tw-d' }, L(ctx, ['District', 'ज़िला'])), U.select('tw-d', [['', L(ctx, ['All Rajasthan', 'पूरा राजस्थान'])]].concat(Object.values(st.districts).map(x => [x.id, hi ? x.hi : x.name])), d || '', v => (v ? ctx.select('district', v) : ctx.clearSel()), L(ctx, ['District', 'ज़िला'])),
    d ? h('label', { for: 'tw-f' }, L(ctx, ['Synthetic farm', 'काल्पनिक खेत'])) : null,
    d ? U.select('tw-f', [['', L(ctx, ['— none —', '— कोई नहीं —'])]].concat(cases.map(c => [c.id, c.id + ' · ' + (hi ? CROP_HI[c.crop] || c.crop : c.crop)])), ctx.sel.caseId || '', v => (v ? ctx.selectMany({ district: d, block: st.cases[v].blockId, caseId: v }) : ctx.selectMany({ district: d, block: null, caseId: null })), L(ctx, ['Synthetic farm', 'काल्पनिक खेत'])) : null);
}
const Q = (ctx, id, q, a) => h('div', { class: 'tw-q', id: 'tw-q-' + id }, h('dt', {}, L(ctx, q)), h('dd', {}, a));
const ul = items => h('ul', {}, items.filter(Boolean).map(x => h('li', {}, x)));
const risk = (ctx, r) => (r === 'ok' ? L(ctx, ['enough cover', 'पर्याप्त भंडार']) : r === 'watch' ? L(ctx, ['watch', 'निगरानी']) : L(ctx, ['critical', 'गंभीर']));

function overview(ctx) {
  const st = ctx.state(), rows = E.districtRows(st, 'DAP', 1), flagged = rows.filter(r => r.risk !== 'ok'), hi = ctx.lang === 'hi';
  return [Q(ctx, 'what', ['What is this?', 'यह क्या है?'], L(ctx, ['Rajasthan at a glance: ' + rows.length + ' districts, each with synthetic farms. Select a district on the map or in the list to look closer.', 'एक नज़र में राजस्थान: ' + rows.length + ' ज़िले, हर एक में काल्पनिक खेत। नज़दीक से देखने के लिए नक्शे या सूची से ज़िला चुनें।'])),
    Q(ctx, 'evidence', ['What evidence supports it?', 'इसे कौन-सा साक्ष्य सहारा देता है?'], L(ctx, ['Approximate district reference points, synthetic stock, sales, soil and weather records. None of it is real.', 'ज़िलों के अनुमानित संदर्भ बिंदु, तथा काल्पनिक स्टॉक, बिक्री, मिट्टी और मौसम के रिकॉर्ड। इनमें से कुछ भी असली नहीं।'])),
    Q(ctx, 'derive', ['What does URVARA derive?', 'URVARA क्या निकालती है?'], flagged.length ? L(ctx, [flagged.length + ' district(s) need attention: ', flagged.length + ' ज़िले(ों) पर ध्यान चाहिए: ']) : L(ctx, ['No district is short today.', 'आज किसी ज़िले में कमी नहीं है।'])),
    flagged.length ? h('ul', { class: 'tw-flag' }, flagged.map(r => h('li', {}, h('button', { class: 'btn link', 'data-pick': r.districtId, onclick: () => ctx.select('district', r.districtId) }, (hi ? st.districts[r.districtId].hi : st.districts[r.districtId].name) + ' · ' + nf(r.cover, 1) + ' ' + L(ctx, ['days', 'दिन']) + ' · ' + risk(ctx, r.risk))))) : null,
    Q(ctx, 'decide', ['What decision does it enable?', 'इससे कौन-सा निर्णय संभव होता है?'], L(ctx, ['Where to look first, before a shortage becomes visible on the shelf.', 'पहले कहाँ देखना है, इससे पहले कि कमी अलमारी पर दिखे।']))];
}
function district(ctx, d) {
  const st = ctx.state(), hi = ctx.lang === 'hi', dd = st.districts[d], m = E.metrics(st, d, 'DAP', 1), cases = Object.values(st.cases).filter(c => c.districtId === d), blocks = Object.values(st.blocks).filter(b => b.districtId === d);
  const ev = st.envelopes.filter(e => e.status === 'ACCEPTED' && e.payload && e.payload.districtId === d).length, soil = cases.filter(c => c.soil).length, wx = st.envelopes.some(e => e.kind === 'RAINFALL_FORECAST' && e.status === 'ACCEPTED' && e.payload.districtId === d);
  const plan = Object.values(st.plans).filter(p => p.districtId === d && p.grade === 'DAP' && !p.seed && !['SUPERSEDED', 'CANCELLED'].includes(p.status)).pop();
  return [Q(ctx, 'what', ['What is this?', 'यह क्या है?'], L(ctx, [dd.name + ': an approximate headquarters reference point, with ' + cases.length + ' synthetic farm cases in ' + blocks.length + ' synthetic blocks. It is not an official boundary.', (hi ? dd.hi : dd.name) + ': एक अनुमानित मुख्यालय संदर्भ बिंदु, जिसमें ' + blocks.length + ' काल्पनिक खंडों में ' + cases.length + ' काल्पनिक खेत हैं। यह आधिकारिक सीमा नहीं है।'])),
    Q(ctx, 'evidence', ['What evidence supports it?', 'इसे कौन-सा साक्ष्य सहारा देता है?'], ul([L(ctx, ['DAP stock on hand: ' + nf(m.stock, 0) + ' t', 'हाथ में डीएपी स्टॉक: ' + nf(m.stock, 0) + ' टन']), L(ctx, [ev + ' accepted source event(s) for this district', 'इस ज़िले के लिए ' + ev + ' स्वीकृत स्रोत सूचना(एँ)']), L(ctx, ['Soil records on ' + soil + ' of ' + cases.length + ' farms', cases.length + ' में से ' + soil + ' खेतों के मिट्टी रिकॉर्ड']), wx ? L(ctx, ['A weather outlook is on record', 'मौसम का अनुमान दर्ज है']) : L(ctx, ['No weather outlook received yet', 'अभी मौसम का अनुमान नहीं मिला']), PV.chip(ctx, 'synth')])),
    Q(ctx, 'derive', ['What does URVARA derive?', 'URVARA क्या निकालती है?'], ul([L(ctx, ['Likely demand (P50, the middle estimate): ' + nf(m.f.mid, 0) + ' t', 'संभावित माँग (P50, मध्य अनुमान): ' + nf(m.f.mid, 0) + ' टन']), L(ctx, ['Stock lasts ' + nf(m.cover, 1) + ' days: ' + risk(ctx, m.risk), 'स्टॉक ' + nf(m.cover, 1) + ' दिन चलेगा: ' + risk(ctx, m.risk)]), plan ? L(ctx, ['A transfer plan is ' + plan.status.toLowerCase().replace('_', ' ') + ' (' + plan.id + ')', 'स्थानांतरण योजना ' + plan.id + ' की स्थिति: ' + ctx.t('plan.status.' + plan.status)]) : null, PV.chip(ctx, 'impl')])),
    Q(ctx, 'decide', ['What decision does it enable?', 'इससे कौन-सा निर्णय संभव होता है?'], m.risk === 'ok' ? L(ctx, ['None needed now. URVARA keeps watching.', 'अभी किसी निर्णय की ज़रूरत नहीं। URVARA निगरानी रखती है।']) : h('span', {}, L(ctx, ['Whether to approve moving stock here from a district that can spare it. ', 'क्या ऐसे ज़िले से यहाँ स्टॉक भेजने को मंज़ूरी दी जाए जो उसे दे सकता है। ']), h('button', { class: 'btn link', id: 'tw-open-inbox', onclick: () => ctx.goAny('inbox') }, L(ctx, ['Open the task list ›', 'कार्य-सूची खोलें ›']))))];
}
const NODE = { plot: ['Crop and area', 'फसल और रकबा'], soil: ['Soil test', 'मिट्टी की जाँच'], weather: ['Weather outlook', 'मौसम का अनुमान'], rule: ['Approved dose rule', 'स्वीकृत मात्रा-नियम'], demand: ['Demand estimate', 'माँग का अनुमान'] };
function farm(ctx, id) {
  const st = ctx.state(), hi = ctx.lang === 'hi', fg = E.farmGraph(st, id); if (!fg) return district(ctx, ctx.sel.district);
  const c = st.cases[id], by = Object.fromEntries(fg.nodes.map(n => [n.key, n])), soilState = by.soil.state, d = by.demand.data, nut = d.nutrientStatus;
  const ST = { ok: ['on record', 'दर्ज'], stale: ['out of date', 'पुराना'], missing: ['missing', 'अनुपलब्ध'], placeholder: ['not available', 'उपलब्ध नहीं'], alert: ['needs attention', 'ध्यान चाहिए'] };
  return [Q(ctx, 'what', ['What is this?', 'यह क्या है?'], L(ctx, ['A synthetic farm case (' + id + '): ' + c.crop + ', ' + c.areaHa + ' ha. It has no real owner and no real boundary.', 'एक काल्पनिक खेत (' + id + '): ' + (CROP_HI[c.crop] || c.crop) + ', ' + c.areaHa + ' हेक्टेयर। इसका कोई असली मालिक या सीमा नहीं है।'])),
    Q(ctx, 'evidence', ['What evidence supports it?', 'इसे कौन-सा साक्ष्य सहारा देता है?'], h('ul', { class: 'tw-ev' }, ['plot', 'soil', 'weather', 'rule'].map(k => h('li', { 'data-node': k, class: 'ev-' + by[k].state }, h('b', {}, L(ctx, NODE[k])), ': ', L(ctx, ST[by[k].state] || ST.ok), ' ', PV.chip(ctx, by[k].access === 'SYNTHETIC_FIXTURE' ? 'synth' : by[k].access === 'NOT_AVAILABLE' ? 'plan' : 'synth'))))),
    Q(ctx, 'derive', ['What does URVARA derive?', 'URVARA क्या निकालती है?'], ul([nut === 'OK' || d.dapKgPerHa != null ? L(ctx, ['Illustrative DAP need: ' + nf(d.dapKgPerHa, 0) + ' kg per ha (placeholder rule, not an agronomic recommendation)', 'उदाहरण-स्वरूप डीएपी ज़रूरत: ' + nf(d.dapKgPerHa, 0) + ' किग्रा प्रति हेक्टेयर (स्थानधारक नियम, कृषि-सलाह नहीं)']) : L(ctx, ['No dose is produced: an approved rule or a soil record is missing', 'कोई मात्रा नहीं बनी: स्वीकृत नियम या मिट्टी का रिकॉर्ड नहीं है']), L(ctx, ['District demand (P50): ' + nf(d.p50, 0) + ' t · stock lasts ' + nf(d.coverDays, 1) + ' days', 'ज़िले की माँग (P50): ' + nf(d.p50, 0) + ' टन · स्टॉक ' + nf(d.coverDays, 1) + ' दिन चलेगा']), PV.chip(ctx, 'impl')])),
    Q(ctx, 'decide', ['What decision does it enable?', 'इससे कौन-सा निर्णय संभव होता है?'], soilState === 'ok' ? L(ctx, ['This farm’s need is counted in the district forecast.', 'इस खेत की ज़रूरत ज़िले के पूर्वानुमान में गिनी जाती है।']) : L(ctx, ['Order a soil retest: without a fresh record the farm cannot be counted with confidence.', 'मिट्टी की दोबारा जाँच कराएँ: ताज़ा रिकॉर्ड के बिना खेत को भरोसे से नहीं गिना जा सकता।'])),
    h('p', {}, h('button', { class: 'btn link', id: 'tw-open-graph', onclick: () => ctx.goAny('graph') }, L(ctx, ['Open the full evidence graph (technical view) ›', 'पूरा साक्ष्य ग्राफ़ (तकनीकी दृश्य) खोलें ›'])))];
}

/* Live operating picture and next steps for the selection. Values are read from the shared engine state, so they move when anyone acts. */
function live(ctx, d) {
  const st = ctx.state(), gr = ctx.filters.grade || 'DAP', m = E.metrics(st, d, gr, 1), dls = Object.values(st.nodes).filter(n => n.type === 'dealer' && n.districtId === d);
  const shelf = dls.reduce((a, n) => a + E.shelfOf(st, n.id, gr), 0), booked = dls.reduce((a, n) => a + E.bookedOpen(st, n.id, gr), 0), open = Object.values(st.tasks).filter(t => t.status === 'OPEN' && t.districtId === d).length;
  const road = ((st.lm && st.lm.dtransit) || []).filter(x => x.state === 'IN_TRANSIT' && x.grade === gr && dls.some(n => n.id === x.to)).reduce((a, x) => a + x.qty, 0);
  const f = (a, b) => nf(a, b);
  return h('div', { class: 'tw-live', id: 'tw-live' }, h('h3', {}, L(ctx, ['Operating picture (' + gr + ')', 'संचालन चित्र (' + gr + ')'])),
    h('ul', {}, [
      L(ctx, ['Warehouse stock ' + f(m.stock, 0) + ' t · demand P50 ' + f(m.f.mid, 0) + ' t · cover ' + f(m.cover, 1) + ' days (' + risk(ctx, m.risk) + ')', 'गोदाम स्टॉक ' + f(m.stock, 0) + ' टन · माँग P50 ' + f(m.f.mid, 0) + ' टन · कवर ' + f(m.cover, 1) + ' दिन (' + risk(ctx, m.risk) + ')']),
      L(ctx, ['Dealer shelf (traced from receipts) ' + f(shelf, 2) + ' t, booked ' + f(booked, 2) + ' t, on the way ' + f(road, 2) + ' t', 'विक्रेता शेल्फ (प्राप्तियों से ट्रेस) ' + f(shelf, 2) + ' टन, बुक ' + f(booked, 2) + ' टन, रास्ते में ' + f(road, 2) + ' टन']),
      L(ctx, [open + ' open task(s) for this district', 'इस जिले के ' + open + ' खुले कार्य'])].map(x => h('li', {}, x))));
}
function steps(ctx, d) {
  const b = (id, en, hi, fn) => h('button', { class: 'btn sec', id, type: 'button', onclick: fn }, L(ctx, [en, hi]));
  return h('div', { class: 'tw-next', id: 'tw-next' }, h('h3', {}, L(ctx, ['Next steps', 'अगले कदम'])), h('div', { class: 'row' },
    b('tw-n-inbox', 'Open the decision inbox', 'निर्णय इनबॉक्स खोलें', () => ctx.goAny('inbox')),
    b('tw-n-alloc', 'Authorise stock for a dealer', 'विक्रेता के लिए स्टॉक स्वीकृत करें', () => { ctx.select('district', d); ctx.setRole('district'); ctx.nav('work'); }),
    b('tw-n-stock', 'See stock and lots', 'स्टॉक और लॉट देखें', () => ctx.nav('stock')),
    b('tw-n-graph', 'Open FarmGraph evidence', 'फार्मग्राफ साक्ष्य खोलें', () => ctx.goAny('graph'))));
}
function panelBody(ctx) { const s = ctx.sel; return s.caseId ? farm(ctx, s.caseId) : s.district ? district(ctx, s.district) : s.node ? district(ctx, E.distOf(s.node)) : overview(ctx); }

V.twin = function (ctx) {
  applyDefaults(ctx);
  return h('div', { class: 'tw', id: 'twin' },
    h('p', { class: 'hint tw-intro' }, L(ctx, ['Start from Rajasthan, choose a district, then a synthetic farm. Each choice shows what the evidence is, what URVARA derives and what it lets someone decide.', 'राजस्थान से शुरू करें, एक ज़िला चुनें, फिर एक काल्पनिक खेत। हर चुनाव दिखाता है कि साक्ष्य क्या है, URVARA क्या निकालती है और उससे कौन-सा निर्णय लिया जा सकता है।'])),
    picker(ctx), toggles(ctx),
    h('div', { class: 'tw-body' }, h('div', { class: 'tw-map' }, h('div', { class: 'mapslot', id: 'mapslot-tw' })),
      h('aside', { class: 'tw-panel', id: 'tw-panel', 'aria-live': 'polite', 'aria-label': L(ctx, ['About the selection', 'चयन के बारे में']) }, h('h2', {}, ctx.sel.caseId ? ctx.sel.caseId : ctx.sel.district ? ((ctx.lang === 'hi' ? ctx.state().districts[ctx.sel.district].hi : ctx.state().districts[ctx.sel.district].name)) : L(ctx, ['Rajasthan', 'राजस्थान'])), h('dl', {}, panelBody(ctx)), ctx.sel.district || ctx.sel.caseId || ctx.sel.node ? live(ctx, ctx.sel.caseId ? ctx.state().cases[ctx.sel.caseId].districtId : ctx.sel.district || E.distOf(ctx.sel.node)) : null, ctx.sel.district || ctx.sel.caseId ? steps(ctx, ctx.sel.caseId ? ctx.state().cases[ctx.sel.caseId].districtId : ctx.sel.district) : null)),
    PV.legend(ctx));
};
URV.twinUI = { CAT };
})(typeof globalThis !== 'undefined' ? globalThis : this);
