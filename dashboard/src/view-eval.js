/* Landing: product hero, capability flow, shortage signals and the evaluator control centre. Opening the page changes nothing; every
 * tour, overview and navigation here starts only on an explicit click. The control centre is deliberately bilingual: Hindi first, English
 * beneath, whatever the interface language is, so an evaluator never has to find a language switch to understand it. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h, panel, badge, nf0 } = U, E = URV.engine, P = URV.parts, PV = URV.prov, A = URV.adapters;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const FLOW = [
  ['rails', ['Existing government systems', 'मौजूदा सरकारी प्रणालियाँ'], ['iFMS · FFS · SHC · AgriStack · IMD · QC', 'iFMS · एफएफएस · एसएचसी · एग्रीस्टैक · आईएमडी · क्यूसी']],
  ['graph', ['Connected agricultural evidence', 'जुड़ा हुआ कृषि साक्ष्य'], ['FarmGraph', 'फार्मग्राफ']],
  ['models', ['Predictive intelligence', 'पूर्वानुमान बुद्धिमत्ता'], ['DemandCast', 'डिमांडकास्ट']],
  ['models', ['Scientifically constrained formulation', 'वैज्ञानिक रूप से सीमित निर्माण'], ['NutrientTwin', 'न्यूट्रिएंटट्विन']],
  ['stock', ['Optimised distribution', 'अनुकूलित वितरण'], ['FlowOpt', 'फ्लोऑप्ट']],
  ['inbox', ['Accountable execution', 'उत्तरदायी निष्पादन'], ['Decision inbox · audit', 'निर्णय इनबॉक्स · ऑडिट']],
];
const OVERVIEW = [
  ['The problem', 'समस्या', ['Fertilizer demand shifts district by district within days, but the evidence that shows it sits in separate systems. Shortages are seen late and moved by hand.', 'उर्वरक की माँग कुछ दिनों में जिले-जिले बदलती है, पर उसे दिखाने वाला साक्ष्य अलग-अलग प्रणालियों में है। कमी देर से दिखती है और हाथ से सँभाली जाती है।']],
  ['What Rajasthan already has', 'राजस्थान के पास पहले से क्या है', ['Eight existing systems for sales, bookings, soil, crop survey, geography, weather, quality and services. They stay authoritative.', 'बिक्री, बुकिंग, मृदा, फसल सर्वेक्षण, भूगोल, मौसम, गुणवत्ता और सेवाओं की आठ मौजूदा प्रणालियाँ। वे ही अधिकृत रहती हैं।']],
  ['What URVARA adds', 'उर्वरक योजना बुद्धिमत्ता प्रणाली क्या जोड़ती है', ['It connects that evidence (FarmGraph), forecasts demand with uncertainty, computes feasible allocations that protect donor reserves, and turns them into accountable tasks.', 'यह उस साक्ष्य को जोड़ती है (फार्मग्राफ), अनिश्चितता सहित माँग का पूर्वानुमान लगाती है, दाता भंडार बचाते हुए व्यावहारिक आवंटन निकालती है, और उन्हें उत्तरदायी कार्यों में बदलती है।']],
];
const SECOND = [['graph', 'फार्मग्राफ देखें', 'Explore FarmGraph'], ['rails', 'सरकारी प्रणालियों से एकीकरण', 'Government system integration'], ['farmer', 'किसान सहायता देखें', 'See farmer help'], ['assurance', 'तकनीकी एवं सत्यापन विवरण', 'Technical and verification details']];

function signals(ctx, st) {
  const gr = ctx.filters.grade, W = +ctx.filters.week, rows = E.districtRows(st, gr, W).slice().sort((a, b) => a.cover - b.cover).filter(r => r.risk !== 'ok' && r.risk !== 'safe').slice(0, 3);
  const all = E.districtRows(st, gr, W);
  return h('div', { class: 'ev-sig', id: 'ev-signals' }, h('h3', {}, L(ctx, ['Predicted shortage signals', 'अनुमानित कमी संकेत']), ' ', PV.chip(ctx, 'SYNTH')),
    rows.length ? h('ul', {}, rows.map(r => h('li', {}, h('button', { class: 'link', 'data-sig': r.districtId, onclick: () => { ctx.select('district', r.districtId); } }, (ctx.lang === 'hi' ? st.districts[r.districtId].hi : st.districts[r.districtId].name)),
      ' ', badge(ctx.t('risk.' + r.risk), U.riskCls[r.risk]), ' ', h('small', {}, L(ctx, ['cover ', 'कवर ']) + U.nf(r.cover) + L(ctx, [' days · P90 demand ', ' दिन · P90 माँग ']) + nf0(r.week.hi) + ' t'))))
      : h('p', { class: 'hint' }, L(ctx, ['No district is below its cover target in the synthetic baseline. Send a source event to watch a signal appear.', 'काल्पनिक आधार स्थिति में कोई जिला अपने कवर लक्ष्य से नीचे नहीं है। संकेत उभरते देखने के लिए स्रोत घटना भेजें।'])),
    h('p', { class: 'hint' }, L(ctx, [all.length + ' districts · grade ' + gr + ' · week ' + W, all.length + ' जिले · ग्रेड ' + gr + ' · सप्ताह ' + W])));
}
function overview(ctx, st) {
  const gr = ctx.filters.grade, W = +ctx.filters.week, rows = E.districtRows(st, gr, W), crit = rows.filter(r => r.risk === 'critical').length, watch = rows.filter(r => r.risk === 'watch').length;
  const open = Object.values(st.tasks).filter(x => x.status === 'OPEN').length, plans = Object.values(st.plans).filter(p => ['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT'].includes(p.status)).length;
  const outcome = L(ctx, ['Right now, in the synthetic simulation: ' + crit + ' district(s) critical, ' + watch + ' on watch, ' + open + ' open officer task(s), ' + plans + ' allocation plan(s) in progress. Every figure is computed from the live simulation state.', 'अभी, काल्पनिक सिमुलेशन में: ' + crit + ' जिला(ले) गंभीर, ' + watch + ' निगरानी में, ' + open + ' अधिकारी कार्य खुले, ' + plans + ' आवंटन योजनाएँ प्रगति में। हर आँकड़ा लाइव सिमुलेशन स्थिति से गणना किया गया है।']);
  return h('div', { class: 'ev-ov', id: 'ev-overview', role: 'region', 'aria-label': L(ctx, ['60-second overview', '60 सेकंड का परिचय']) },
    h('div', { class: 'ev-ov-hd' }, h('h3', {}, L(ctx, ['60-second overview', '60 सेकंड का परिचय'])), h('button', { class: 'btn sec', id: 'ev-ov-close', onclick: () => ctx.selectMany({ evOverview: false }) }, L(ctx, ['Close', 'बंद करें']))),
    h('ol', { class: 'ev-ov-list' }, OVERVIEW.map(o => h('li', {}, h('strong', {}, L(ctx, [o[0], o[1]])), h('p', {}, L(ctx, o[2]))))),
    h('div', { class: 'ev-ov-out' }, h('strong', {}, L(ctx, ['A representative outcome', 'एक प्रतिनिधि परिणाम'])), h('p', {}, outcome)),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => ctx.selectMany({ evOverview: false }) || URV.guide.start(ctx, 'three') }, L(ctx, ['Continue to the 3-minute tour', '3 मिनट के प्रदर्शन पर जाएँ'])), h('button', { class: 'btn sec', onclick: () => ctx.goAny('rails') }, L(ctx, ['See the existing systems', 'मौजूदा प्रणालियाँ देखें']))));
}
function centre(ctx) {
  const bi = (hi, en) => [h('span', { class: 'bi-hi', lang: 'hi' }, hi), h('small', { class: 'bi-en', lang: 'en' }, en)];
  return h('section', { class: 'ev-centre', id: 'ev-centre', 'aria-labelledby': 'ev-h' },
    h('h2', { id: 'ev-h', lang: 'hi' }, 'प्रणाली का मार्गदर्शित प्रदर्शन', h('small', { lang: 'en' }, 'Guided demonstration of the system')),
    h('div', { class: 'ev-paths' },
      h('button', { class: 'btn ev-primary', id: 'ev-start-three', onclick: () => URV.guide.start(ctx, 'three') }, ...bi('3 मिनट में प्रणाली समझें', 'Understand the system in 3 minutes')),
      h('button', { class: 'btn sec', id: 'ev-overview-btn', 'aria-expanded': String(!!ctx.sel.evOverview), onclick: () => ctx.selectMany({ evOverview: !ctx.sel.evOverview }) }, ...bi('60 सेकंड का परिचय', '60-second overview')),
      h('button', { class: 'btn sec', id: 'ev-start-full', onclick: () => URV.guide.start(ctx, 'full') }, ...bi('विस्तृत कार्यप्रवाह देखें', 'Detailed workflow (about 8 minutes)'))),
    h('ul', { class: 'ev-second' }, SECOND.map(s => h('li', {}, h('button', { class: 'btn sec', 'data-ev-go': s[0], onclick: () => ctx.goAny(s[0]) }, ...bi(s[1], s[2]))))),
    h('p', { class: 'hint ev-safe' }, L(ctx, ['Starting a tour puts your own simulation aside safely and restores it on request. Nothing starts until you click.', 'प्रदर्शन शुरू करने पर आपका अपना सिमुलेशन सुरक्षित अलग रखा जाता है और माँगने पर लौटा दिया जाता है। आपके क्लिक करने तक कुछ शुरू नहीं होता।'])));
}
function hero(ctx) {
  const st = ctx.state();
  return h('div', { class: 'ev-hero', id: 'ev-hero' },
    h('div', { class: 'ev-left' },
      h('div', { class: 'ev-title' }, h('h2', { class: 'ev-brand' }, 'RAJ-URVARA AI'), h('p', { class: 'ev-hi', lang: 'hi' }, 'राजस्थान उर्वरक योजना, पोषण एवं वितरण बुद्धिमत्ता प्रणाली'),
        h('p', { class: 'ev-line' }, L(ctx, ['A proposed intelligence layer connecting agricultural evidence, fertilizer planning, scientific formulation and accountable distribution.', 'कृषि साक्ष्य, उर्वरक योजना, वैज्ञानिक निर्माण और उत्तरदायी वितरण को जोड़ने वाली एक प्रस्तावित बुद्धिमत्ता परत।'])),
        h('p', { class: 'ev-chips' }, PV.chip(ctx, 'SYNTH'), PV.chip(ctx, 'PROPOSED'), PV.chip(ctx, 'IMPL'), h('button', { class: 'link', onclick: () => { const d = document.getElementById('prov-legend'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } } }, L(ctx, ['What do these labels mean?', 'इन लेबल का अर्थ?'])))),
      h('ol', { class: 'ev-flow', 'aria-label': L(ctx, ['How the pieces connect', 'हिस्से कैसे जुड़ते हैं']) }, FLOW.map((f, i) => h('li', {}, h('button', { class: 'ev-fl', 'data-flow': f[0], onclick: () => ctx.goAny(f[0]) }, h('span', { class: 'ev-fn' }, i + 1), h('strong', {}, L(ctx, f[1])), h('small', {}, L(ctx, f[2])))))),
      h('p', { class: 'hint' }, L(ctx, ['URVARA complements departmental authority; it does not replace it.', 'यह प्रणाली विभागीय अधिकार की पूरक है; उसकी जगह नहीं लेती।'])),
      centre(ctx), ctx.sel.evOverview ? overview(ctx, st) : null, PV.legend(ctx)),
    h('div', { class: 'ev-right' }, panel(ctx.t('cc.map.title'), h('div', { class: 'mapslot compact', id: 'mapslot-cc' }), { id: 'mapp', actions: h('button', { class: 'btn sec', onclick: () => ctx.nav('map') }, ctx.t('cc.map.open')) }), signals(ctx, st)));
}
/** Shown on every screen while the visitor's own simulation is safely set aside. */
function sessionBar(ctx) {
  const info = ctx.store.stashInfo && ctx.store.stashInfo(); if (!info) return null;
  return h('div', { class: 'status ev-session', id: 'evSession', role: 'status' }, h('span', {}, L(ctx, ['You are viewing an evaluator run. Your own earlier simulation (' + info.count + ' events) is saved safely.', 'आप मूल्यांकन रन देख रहे हैं। आपका अपना पहले का सिमुलेशन (' + info.count + ' घटनाएँ) सुरक्षित रखा है।'])), ' ',
    h('button', { class: 'btn sec', id: 'ev-restore', onclick: () => URV.story.restore(ctx) }, L(ctx, ['Restore my simulation', 'मेरा सिमुलेशन लौटाएँ'])));
}
URV.evalUI = { hero, centre, overview, sessionBar, FLOW };
})(typeof globalThis !== 'undefined' ? globalThis : this);
