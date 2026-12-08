/* The four engines explained in plain language (DemandCast, NutrientTwin, FlowOpt, ModelOps / RAJ-NUTRI) plus a live DemandCast
 * contributor breakdown computed by the real engine for one district and grade. Nothing here is a claim of field accuracy:
 * the implementation status of every part is stated with the five-way classification below. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h, panel, nf, nf0 } = U, E = URV.engine, S = URV.seed;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);

/* Five-way implementation status. Colour classes reuse the provenance palette so one legend explains both. */
const ST = {
  DET: { cls: 'prov-impl', en: 'Implemented · deterministic simulation', hi: 'लागू · निर्धारक सिमुलेशन' },
  OPT: { cls: 'prov-impl', en: 'Implemented · mathematical optimisation', hi: 'लागू · गणितीय अनुकूलन' },
  SYN: { cls: 'prov-synth', en: 'Synthetic benchmark', hi: 'काल्पनिक बेंचमार्क' },
  PROD: { cls: 'prov-prop', en: 'Proposed · production ML training', hi: 'प्रस्तावित · उत्पादन ML प्रशिक्षण' },
  RES: { cls: 'prov-plan', en: 'Future · scientific research', hi: 'भावी · वैज्ञानिक अनुसंधान' },
};
const stChip = (ctx, k) => h('span', { class: 'prov ' + ST[k].cls, 'data-eng-status': k }, L(ctx, [ST[k].en, ST[k].hi]));

const ENG = [
  { id: 'demandcast', name: 'DemandCast', tag: ['Demand forecast', 'माँग पूर्वानुमान'], st: ['DET', 'SYN', 'PROD'],
    rows: [
      [['Reads', 'क्या पढ़ता है'], ['The last 14-day district baseline, source signals (crop-area, rainfall, soil-health, dealer-booking events) and the farm-level requirement from FarmGraph.', 'पिछले 14 दिनों का ज़िला आधार, स्रोत संकेत (फसल क्षेत्र, वर्षा, मृदा स्वास्थ्य, डीलर बुकिंग) और फार्मग्राफ से खेत-स्तर की आवश्यकता।']],
      [['Computes', 'क्या गणना करता है'], ['Expected demand = baseline × (1 + signal shift %) + dealer bookings + farm-level requirement. A lower and an upper planning band are fixed fractions (×0.85 and ×1.20) of that value; they are a simulation rule, not a calibrated statistical interval.', 'अपेक्षित माँग = आधार × (1 + संकेत परिवर्तन %) + डीलर बुकिंग + खेत-स्तर आवश्यकता। निचली और ऊपरी योजना सीमाएँ इसके निश्चित अंश (×0.85 और ×1.20) हैं; यह सिमुलेशन नियम है, अंशांकित सांख्यिकीय अंतराल नहीं।']],
      [['Produces', 'क्या देता है'], ['A forecast with a band for each district and grade, weeks of stock cover, and a critical / watch / adequate status.', 'हर ज़िले और ग्रेड के लिए बैंड सहित पूर्वानुमान, स्टॉक कवर के सप्ताह और गंभीर / निगरानी / पर्याप्त स्थिति।']],
      [['Recomputes when', 'पुनः गणना कब'], ['Every accepted source event that touches the district or grade. Rejected, duplicate or stale events never move the forecast.', 'हर स्वीकृत स्रोत घटना पर जो ज़िले या ग्रेड को छूती है। अस्वीकृत, दोहराई या पुरानी घटनाएँ पूर्वानुमान नहीं बदलतीं।']],
      [['Evidence', 'साक्ष्य'], ['The arithmetic is executed by the engine in this application and replays identically from the audit log. A synthetic backtest below compares it with a seasonal baseline; it says nothing about real Rajasthan accuracy.', 'यह गणना इसी एप्लिकेशन का इंजन चलाता है और ऑडिट लॉग से हू-ब-हू दोहराई जा सकती है। नीचे का काल्पनिक बैकटेस्ट इसकी तुलना मौसमी आधार से करता है; यह राजस्थान की वास्तविक सटीकता के बारे में कुछ नहीं कहता।']],
      [['If information is missing', 'जानकारी न होने पर'], ['A missing source leaves the baseline in force and the freshness strip shows the gap; the system never invents a value.', 'स्रोत न मिलने पर आधार लागू रहता है और ताज़गी पट्टी में अंतर दिखता है; सिस्टम कोई मान गढ़ता नहीं।']],
      [['Production path', 'उत्पादन मार्ग'], ['A quantile model (for example gradient-boosted trees) trained on authorised historical sales and stock records, validated on held-out seasons before any use. Not started: it needs department data and approval.', 'अधिकृत ऐतिहासिक बिक्री और स्टॉक अभिलेखों पर प्रशिक्षित क्वांटाइल मॉडल (जैसे ग्रेडिएंट-बूस्टेड ट्री), उपयोग से पहले अलग रखे गए सीज़न पर सत्यापित। अभी शुरू नहीं हुआ: इसके लिए विभागीय डेटा और अनुमोदन चाहिए।']],
    ] },
  { id: 'nutrienttwin', name: 'NutrientTwin', tag: ['Nutrient requirement', 'पोषक आवश्यकता'], st: ['DET', 'RES'],
    rows: [
      [['Reads', 'क्या पढ़ता है'], ['Holding area, crop target for N, P₂O₅ and K₂O, and the soil-health evidence and its age for each farm case.', 'प्रत्येक खेत प्रकरण का क्षेत्रफल, N, P₂O₅ और K₂O का फसल लक्ष्य, तथा मृदा स्वास्थ्य साक्ष्य और उसकी आयु।']],
      [['Computes', 'क्या गणना करता है'], ['Converts the nutrient target into DAP, urea and MOP quantities by simple mass balance, and rolls cases up to a district requirement that feeds DemandCast.', 'सरल द्रव्यमान संतुलन से पोषक लक्ष्य को DAP, यूरिया और MOP मात्रा में बदलता है और प्रकरणों को ज़िला आवश्यकता में जोड़ता है जो DemandCast में जाती है।']],
      [['Produces', 'क्या देता है'], ['A quantity per case and a status: fresh evidence, stale evidence or no evidence.', 'प्रत्येक प्रकरण की मात्रा और स्थिति: ताज़ा साक्ष्य, पुराना साक्ष्य या कोई साक्ष्य नहीं।']],
      [['Recomputes when', 'पुनः गणना कब'], ['A soil-health record, a crop-survey record or a target is accepted for the case.', 'प्रकरण के लिए मृदा स्वास्थ्य रिकॉर्ड, फसल सर्वेक्षण रिकॉर्ड या लक्ष्य स्वीकार होने पर।']],
      [['Evidence', 'साक्ष्य'], ['Executed in this application. No agronomic recommendation is made: advice would require rules the department has approved (STCR), and none are loaded.', 'इसी एप्लिकेशन में चलता है। कोई कृषि सिफ़ारिश नहीं दी जाती: सलाह के लिए विभाग द्वारा स्वीकृत नियम (STCR) चाहिए और कोई लोड नहीं है।']],
      [['If information is missing', 'जानकारी न होने पर'], ['With stale or absent soil evidence the case is flagged and excluded from the confident total; the engine abstains rather than guesses.', 'पुराने या अनुपस्थित मृदा साक्ष्य पर प्रकरण चिह्नित होता है और भरोसेमंद योग से बाहर रहता है; इंजन अनुमान नहीं लगाता, विरत रहता है।']],
      [['Production path', 'उत्पादन मार्ग'], ['Department-approved STCR rules first; later, scientific research on crop response with agricultural universities. Neither exists yet.', 'पहले विभाग द्वारा स्वीकृत STCR नियम; बाद में कृषि विश्वविद्यालयों के साथ फसल-प्रतिक्रिया पर वैज्ञानिक अनुसंधान। अभी दोनों नहीं हैं।']],
    ] },
  { id: 'flowopt', name: 'FlowOpt', tag: ['Allocation and distribution', 'आवंटन एवं वितरण'], st: ['OPT'],
    rows: [
      [['Reads', 'क्या पढ़ता है'], ['Stock by warehouse and grade, lot quality status, stock in transit, warehouse capacity and each district’s forecast need.', 'गोदाम और ग्रेड अनुसार स्टॉक, लॉट की गुणवत्ता स्थिति, मार्ग में स्टॉक, गोदाम क्षमता और प्रत्येक ज़िले की अनुमानित आवश्यकता।']],
      [['Computes', 'क्या गणना करता है'], ['Finds a feasible set of transfers that covers shortages from surplus districts while keeping each donor’s protected reserve (7 days of expected demand), respecting capacity, and using only lots that passed quality review.', 'ऐसे सम्भव स्थानान्तरण खोजता है जो अधिशेष ज़िलों से कमी पूरी करें, हर दाता का संरक्षित रिज़र्व (7 दिन की अपेक्षित माँग) बनाए रखें, क्षमता का सम्मान करें और केवल गुणवत्ता-समीक्षा पास लॉट इस्तेमाल करें।']],
      [['Produces', 'क्या देता है'], ['A draft plan: from, to, quantity and lot for every move, with the cover before and after. It is a proposal, not an order.', 'मसौदा योजना: हर स्थानान्तरण का कहाँ से, कहाँ, मात्रा और लॉट, तथा पहले और बाद का कवर। यह प्रस्ताव है, आदेश नहीं।']],
      [['Recomputes when', 'पुनः गणना कब'], ['A forecast changes, a lot is held or released, or stock is received. Stock conservation is re-checked after every change.', 'पूर्वानुमान बदलने, लॉट रोके या छोड़े जाने, या स्टॉक प्राप्त होने पर। हर बदलाव के बाद स्टॉक संरक्षण फिर जाँचा जाता है।']],
      [['Evidence', 'साक्ष्य'], ['Executed in this application; the safeguards are covered by automated tests. A human with the right role must approve before anything moves, and a stale approval is refused.', 'इसी एप्लिकेशन में चलता है; सुरक्षा उपाय स्वचालित परीक्षणों से जाँचे जाते हैं। कुछ भी चलने से पहले सही भूमिका वाले व्यक्ति का अनुमोदन आवश्यक है और पुराना अनुमोदन अस्वीकार होता है।']],
      [['If information is missing', 'जानकारी न होने पर'], ['If no feasible plan exists, it says so and leaves the shortage open for the officer; it never breaches a reserve to make the numbers work.', 'यदि कोई सम्भव योजना नहीं है तो वह बताता है और कमी अधिकारी के लिए खुली रखता है; आँकड़े मिलाने के लिए रिज़र्व कभी नहीं तोड़ता।']],
      [['Production path', 'उत्पादन मार्ग'], ['Real road distances, truck capacities and departmental movement rules replace the synthetic network; the optimisation itself is already in place.', 'वास्तविक सड़क दूरी, ट्रक क्षमता और विभागीय आवागमन नियम काल्पनिक नेटवर्क की जगह लेंगे; अनुकूलन स्वयं पहले से मौजूद है।']],
    ] },
  { id: 'modelops', name: 'ModelOps · RAJ-NUTRI', tag: ['Model governance and assistant', 'मॉडल प्रबंधन एवं सहायक'], st: ['SYN', 'PROD', 'RES'],
    rows: [
      [['Reads', 'क्या पढ़ता है'], ['Model versions, evaluation sets and drift statistics; for the assistant, the live simulation state and a fixed set of approved facts.', 'मॉडल संस्करण, मूल्यांकन सेट और ड्रिफ्ट आँकड़े; सहायक के लिए जीवंत सिमुलेशन स्थिति और स्वीकृत तथ्यों का निश्चित समूह।']],
      [['Computes', 'क्या गणना करता है'], ['A registry of components with status, a drift check (population stability index) on synthetic data, and release gates that a model must pass before use.', 'स्थिति सहित घटकों का रजिस्टर, काल्पनिक डेटा पर ड्रिफ्ट जाँच (PSI) और रिलीज़ द्वार जिन्हें मॉडल को उपयोग से पहले पास करना होगा।']],
      [['Produces', 'क्या देता है'], ['A visible record of what is implemented, what is a benchmark and what is not started. Today’s assistant answers from the engine’s state with fixed rules, and the speech relay only converts voice to editable text.', 'क्या लागू है, क्या बेंचमार्क है और क्या शुरू नहीं हुआ इसका दृश्य अभिलेख। आज का सहायक इंजन की स्थिति से निश्चित नियमों पर उत्तर देता है और वाणी रिले केवल आवाज़ को संपादन-योग्य पाठ में बदलता है।']],
      [['Recomputes when', 'पुनः गणना कब'], ['A new model version is registered or new reference data arrives.', 'नया मॉडल संस्करण पंजीकृत होने या नया संदर्भ डेटा आने पर।']],
      [['Evidence', 'साक्ष्य'], ['The benchmark is synthetic and is shown as such. RAJ-NUTRI, a language assistant for nutrient guidance, is a proposal: no model has been trained and no field accuracy exists.', 'बेंचमार्क काल्पनिक है और वैसा ही दिखाया गया है। RAJ-NUTRI, पोषण मार्गदर्शन का भाषा सहायक, एक प्रस्ताव है: कोई मॉडल प्रशिक्षित नहीं हुआ और कोई क्षेत्रीय सटीकता उपलब्ध नहीं है।']],
      [['If information is missing', 'जानकारी न होने पर'], ['The assistant says it cannot answer and points to the relevant screen; it does not prescribe fertilizer.', 'सहायक बताता है कि वह उत्तर नहीं दे सकता और संबंधित स्क्रीन दिखाता है; वह खाद की सिफ़ारिश नहीं करता।']],
      [['Production path', 'उत्पादन मार्ग'], ['Train on authorised data, evaluate on held-out seasons and by district, then a shadow run beside officers before any decision use. All steps need department approval.', 'अधिकृत डेटा पर प्रशिक्षण, अलग रखे गए सीज़न और ज़िलेवार मूल्यांकन, फिर निर्णय में उपयोग से पहले अधिकारियों के साथ शैडो रन। सभी चरणों के लिए विभागीय अनुमोदन चाहिए।']],
    ] },
];

function engineCard(ctx, e) {
  return h('article', { class: 'eng-card', id: 'eng-' + e.id, 'data-eng': e.id },
    h('header', {}, h('h3', {}, e.name), h('span', { class: 'eng-tag' }, L(ctx, e.tag)), h('span', { class: 'eng-sts' }, e.st.map(k => stChip(ctx, k)))),
    h('dl', { class: 'eng-dl' }, e.rows.flatMap(r => [h('dt', {}, L(ctx, r[0])), h('dd', {}, L(ctx, r[1]))])));
}

/* ---------- live DemandCast breakdown, computed by the real engine ---------- */
function pick(ctx) {
  const s = ctx.state(), ids = Object.keys(s.districts), sel = ctx.sel || {};
  let d = sel.engD && s.districts[sel.engD] ? sel.engD : (sel.district && s.districts[sel.district] ? sel.district : null), gr = sel.engGr && S.GRADES.includes(sel.engGr) ? sel.engGr : 'DAP';
  if (!d) { let best = null; for (const id of ids) { const m = E.metrics(s, id, gr, 1); if (!best || m.cover < best.cover) best = { id, cover: m.cover }; } d = best ? best.id : ids[0]; }
  return { s, d, gr, ids };
}
function bar(ctx, parts, total) {
  return h('div', { class: 'dc-bar', role: 'img', 'aria-label': parts.map(p => L(ctx, p.n) + ' ' + nf(p.v, 1) + ' t').join(', ') },
    parts.filter(p => p.v > 0).map(p => h('span', { class: 'dc-seg ' + p.cls, style: 'flex:' + p.v + ' 0 0', title: L(ctx, p.n) + ' · ' + nf(p.v, 1) + ' t' })));
}
function contributors(ctx) {
  const { s, d, gr, ids } = pick(ctx), f = E.dem(s, d, gr), base = s.base14[d][gr], shockT = base * f.shock / 100, nd = E.needFor(s, d, gr);
  const m = [1, 2, 3, 4].map(w => E.metrics(s, d, gr, w)), hi = ctx.lang === 'hi', dn = id => (hi ? s.districts[id].hi : s.districts[id].name);
  const parts = [{ n: ['14-day baseline', '14 दिन का आधार'], v: base, cls: 'c1' }, { n: ['Source-signal shift', 'स्रोत संकेत परिवर्तन'], v: shockT, cls: shockT >= 0 ? 'c2' : 'c3' }, { n: ['Dealer bookings', 'डीलर बुकिंग'], v: f.booking, cls: 'c4' }, { n: ['Farm-level requirement', 'खेत-स्तर आवश्यकता'], v: f.farmT, cls: 'c5' }];
  const row = (p) => h('tr', {}, h('th', { scope: 'row' }, h('span', { class: 'dc-key ' + p.cls }), L(ctx, p.n)), h('td', { class: 'num' }, (p.v >= 0 && p.cls !== 'c1' ? '+' : '') + nf(p.v, 1)));
  const sel = (id, label, opts, val, key) => h('label', { class: 'field' }, h('span', {}, label), h('select', { id, onchange: ev => ctx.selectMany({ [key]: ev.target.value }) }, opts.map(([v, t]) => h('option', Object.assign({ value: v }, v === val ? { selected: 'selected' } : {}), t))));
  const status = c => ({ critical: L(ctx, ['Critical', 'गंभीर']), watch: L(ctx, ['Watch', 'निगरानी']), ok: L(ctx, ['Adequate', 'पर्याप्त']) }[c] || c);
  const iv = nd.need > 0
    ? L(ctx, ['Intervention opportunity: about ' + nf0(nd.need) + ' t of ' + gr + ' would bring this district to the target cover; ' + nf0(nd.target) + ' t fits the receiving warehouse today. FlowOpt looks for it in surplus districts without touching their protected reserve.', 'हस्तक्षेप अवसर: इस ज़िले को लक्षित कवर तक लाने के लिए लगभग ' + nf0(nd.need) + ' टन ' + gr + ' चाहिए; आज प्राप्तकर्ता गोदाम में ' + nf0(nd.target) + ' टन समा सकता है। FlowOpt इसे अधिशेष ज़िलों से, उनका संरक्षित रिज़र्व छुए बिना, खोजता है।'])
    : L(ctx, ['For the 14-day target window no transfer is needed for ' + gr + ' here: stock and inbound cover the target. Later weeks assume no new supply, so a falling cover there is a prompt to plan resupply, not an order.', 'अगले 14 दिनों के लक्ष्य के लिए यहाँ ' + gr + ' का स्थानान्तरण आवश्यक नहीं: स्टॉक और आगत लक्ष्य को पूरा करते हैं। बाद के सप्ताहों में नई आपूर्ति नहीं मानी गई है, इसलिए वहाँ घटता कवर पुनः आपूर्ति की योजना का संकेत है, आदेश नहीं।']);
  return panel(L(ctx, ['DemandCast, computed live', 'DemandCast, जीवंत गणना']), h('div', { id: 'dc-live' },
    h('p', { class: 'hint' }, L(ctx, ['This is the engine’s own arithmetic on the current simulation state, for 14 days. It changes when you send a source event or apply a scenario. Values are synthetic.', 'यह वर्तमान सिमुलेशन स्थिति पर इंजन की अपनी गणना है (14 दिन)। स्रोत घटना भेजने या परिदृश्य लागू करने पर यह बदलती है। मान काल्पनिक हैं।'])),
    h('div', { class: 'row' }, sel('dc-d', L(ctx, ['District', 'ज़िला']), ids.map(id => [id, dn(id)]), d, 'engD'), sel('dc-g', L(ctx, ['Grade', 'ग्रेड']), S.GRADES.map(x => [x, x]), gr, 'engGr')),
    bar(ctx, parts, f.mid),
    U.table([{ label: L(ctx, ['Contributor', 'योगदानकर्ता']) }, { label: L(ctx, ['Tonnes', 'टन']), num: true }],
      [...parts.map(row), h('tr', { class: 'dc-total' }, h('th', { scope: 'row' }, L(ctx, ['Expected demand (mid)', 'अपेक्षित माँग (मध्य)'])), h('td', { class: 'num', id: 'dc-mid' }, nf(f.mid, 1))),
        h('tr', {}, h('th', { scope: 'row' }, L(ctx, ['Planning band (lower – upper)', 'योजना सीमा (निचली – ऊपरी)'])), h('td', { class: 'num' }, nf(f.lo, 1) + ' – ' + nf(f.hi, 1)))], { dense: true, caption: L(ctx, ['What makes up this forecast', 'इस पूर्वानुमान में क्या शामिल है']) }),
    h('h4', {}, L(ctx, ['Four-week outlook', 'चार सप्ताह का दृष्टिकोण'])),
    U.table([{ label: L(ctx, ['Week', 'सप्ताह']) }, { label: L(ctx, ['Expected', 'अपेक्षित']), num: true }, { label: L(ctx, ['Band', 'सीमा']), num: true }, { label: L(ctx, ['Cover (days)', 'कवर (दिन)']), num: true }, { label: L(ctx, ['Status', 'स्थिति']) }],
      m.map((x, i) => h('tr', { 'data-wk': i + 1 }, h('th', { scope: 'row' }, 'W' + (i + 1)), h('td', { class: 'num' }, nf(x.week.mid, 1)), h('td', { class: 'num' }, nf(x.week.lo, 1) + ' – ' + nf(x.week.hi, 1)), h('td', { class: 'num' }, nf(x.cover, 1)), h('td', {}, status(x.risk)))), { dense: true, caption: L(ctx, ['Four-week outlook', 'चार सप्ताह का दृष्टिकोण']) }),
    h('p', { class: 'dc-iv', id: 'dc-iv' }, iv),
    h('p', { class: 'hint' }, L(ctx, ['Assumptions: baseline and bookings are synthetic; seasonal weights are fixed for the four weeks; no weather model is used beyond the rainfall signal event.', 'मान्यताएँ: आधार और बुकिंग काल्पनिक हैं; चार सप्ताह के मौसमी भार निश्चित हैं; वर्षा संकेत घटना के अलावा कोई मौसम मॉडल नहीं है।']))), { id: 'demandcast-live' });
}

function explainer(ctx) {
  return h('div', { id: 'engines' },
    panel(L(ctx, ['How the four engines work', 'चारों इंजन कैसे काम करते हैं']), h('div', {},
      h('p', { class: 'hint' }, L(ctx, ['Each engine below says what it reads, what it computes, when it recalculates and what happens when information is missing. The coloured label on every part tells you whether it genuinely runs here, is a synthetic benchmark, or is only proposed.', 'नीचे हर इंजन बताता है कि वह क्या पढ़ता है, क्या गणना करता है, कब पुनः गणना करता है और जानकारी न होने पर क्या होता है। हर भाग का रंगीन लेबल बताता है कि वह यहाँ वास्तव में चलता है, काल्पनिक बेंचमार्क है या केवल प्रस्तावित।'])),
      h('div', { class: 'eng-legend' }, Object.keys(ST).map(k => stChip(ctx, k))),
      h('div', { class: 'eng-grid' }, ENG.map(e => engineCard(ctx, e)))), { id: 'engines-intro' }),
    contributors(ctx));
}

/* ---------- 90-day roadmap, responsibilities and the longer-term vision (pilot view) ---------- */
const DAYS = [
  ['Day 15', 'दिन 15', ['Data and site readiness', 'डेटा एवं स्थल तत्परता'], ['Data-sharing authorisations in place; the three clusters and the participating officers named; consent process agreed; a read-only test feed confirmed.', 'डेटा साझाकरण अनुमतियाँ तैयार; तीन समूह और भाग लेने वाले अधिकारी नामित; सहमति प्रक्रिया तय; केवल-पठन परीक्षण फ़ीड की पुष्टि।']],
  ['Day 35', 'दिन 35', ['FarmGraph, approved rules, predictive shadow run', 'फार्मग्राफ, स्वीकृत नियम, पूर्वानुमान शैडो रन'], ['FarmGraph populated from authorised records; department-approved rules loaded; forecasts run beside officers’ own planning without changing any decision.', 'अधिकृत अभिलेखों से फार्मग्राफ भरा गया; विभाग-स्वीकृत नियम लोड; पूर्वानुमान अधिकारियों की अपनी योजना के साथ चलते हैं, किसी निर्णय को बदले बिना।']],
  ['Day 65', 'दिन 65', ['Controlled deployment and field workflows', 'नियंत्रित परिनियोजन एवं क्षेत्रीय कार्यप्रवाह'], ['Officers, dealers, warehouses and consenting farmers use the workflows for the pilot clusters; every action stays human-authorised and audited.', 'अधिकारी, डीलर, गोदाम और सहमति देने वाले किसान पायलट समूहों में कार्यप्रवाह का उपयोग करते हैं; हर कार्रवाई मानव-अधिकृत और ऑडिट-योग्य रहती है।']],
  ['Day 90', 'दिन 90', ['Acceptance, training, handover', 'स्वीकृति, प्रशिक्षण, हस्तांतरण'], ['Results reviewed against the agreed thresholds, officers trained, documentation and operating procedures handed over, and a go / no-go recommendation for any extension.', 'तय सीमाओं के विरुद्ध परिणामों की समीक्षा, अधिकारियों का प्रशिक्षण, दस्तावेज़ और संचालन प्रक्रियाओं का हस्तांतरण, तथा विस्तार के लिए आगे बढ़ने / न बढ़ने की संस्तुति।']],
];
const GOV = [['Authorise access to the departmental data the pilot needs, and name the data owners.', 'पायलट के लिए आवश्यक विभागीय डेटा तक पहुँच अधिकृत करना और डेटा स्वामी नामित करना।'], ['Nominate pilot officers, warehouses and clusters, and facilitate farmer consent.', 'पायलट अधिकारी, गोदाम और समूह नामित करना तथा किसान सहमति में सहायता करना।'], ['Approve the agronomic rules (STCR) the system may use; no advice is given without them.', 'वे कृषि नियम (STCR) स्वीकृत करना जिनका सिस्टम उपयोग कर सके; इनके बिना कोई सलाह नहीं दी जाती।'], ['Review results and decide on acceptance and any extension.', 'परिणामों की समीक्षा करना तथा स्वीकृति और विस्तार पर निर्णय लेना।']];
const SYN = [['Build and configure FarmGraph, the source connectors and the four engines for the pilot clusters.', 'पायलट समूहों के लिए फार्मग्राफ, स्रोत कनेक्टर और चारों इंजन बनाना व कॉन्फ़िगर करना।'], ['Run the shadow period, report results honestly against the agreed thresholds, and fix defects.', 'शैडो अवधि चलाना, तय सीमाओं के विरुद्ध परिणाम ईमानदारी से बताना और त्रुटियाँ सुधारना।'], ['Design for privacy and security from the start (consent, minimal data, audit trail).', 'आरम्भ से गोपनीयता और सुरक्षा का ध्यान (सहमति, न्यूनतम डेटा, ऑडिट ट्रेल)।'], ['Train officers and hand over documentation and operating procedures.', 'अधिकारियों को प्रशिक्षित करना और दस्तावेज़ व संचालन प्रक्रियाएँ सौंपना।']];
const VISION = [['After a successful pilot, extend cluster by cluster to more districts, always as a layer beside the department’s own systems.', 'सफल पायलट के बाद समूह-दर-समूह अधिक ज़िलों तक विस्तार, सदैव विभाग की अपनी प्रणालियों के साथ एक परत के रूप में।'], ['Move from simulated sources to authorised live data rail by rail, each with its own written approval.', 'काल्पनिक स्रोतों से अधिकृत जीवंत डेटा की ओर, एक-एक रेल करके, प्रत्येक की अपनी लिखित स्वीकृति के साथ।'], ['Train production forecasting models on authorised history and validate them before any decision use.', 'अधिकृत इतिहास पर उत्पादन पूर्वानुमान मॉडल प्रशिक्षित करना और निर्णय में उपयोग से पहले उन्हें सत्यापित करना।'], ['Research crop response with agricultural universities so that approved rules can improve over time.', 'कृषि विश्वविद्यालयों के साथ फसल-प्रतिक्रिया पर अनुसंधान ताकि स्वीकृत नियम समय के साथ बेहतर हो सकें।']];
function roadmap(ctx) {
  const PV = URV.prov, ul = a => h('ul', {}, a.map(x => h('li', {}, L(ctx, x))));
  return h('div', { id: 'roadmap' },
    panel(L(ctx, ['90-day roadmap', '90 दिन की रूपरेखा']), h('ol', { class: 'rm-steps' }, DAYS.map(d => h('li', { 'data-day': d[0].replace('Day ', 'D') }, h('strong', {}, L(ctx, [d[0], d[1]]) + ' · ' + L(ctx, d[2])), h('span', {}, L(ctx, d[3]))))), { id: 'rm-days' }),
    h('div', { class: 'cols' },
      panel(L(ctx, ['Government responsibilities', 'सरकार की ज़िम्मेदारियाँ']), ul(GOV), { id: 'rm-gov' }),
      panel(L(ctx, ['Syntheon responsibilities', 'सिंथियॉन की ज़िम्मेदारियाँ']), ul(SYN), { id: 'rm-syn' })),
    panel(L(ctx, ['Longer-term vision', 'दीर्घकालिक दृष्टि']), h('div', {}, PV ? h('p', {}, PV.chip(ctx, 'PLANNED')) : null, ul(VISION), h('p', { class: 'hint' }, L(ctx, ['Everything in this panel is a proposal that depends on department decisions; none of it is implemented or promised.', 'इस पैनल की हर बात एक प्रस्ताव है जो विभागीय निर्णयों पर निर्भर है; इसमें से कुछ भी लागू या वचनबद्ध नहीं है।']))), { id: 'rm-vision' }));
}

URV.enginesUI = { panel: explainer, roadmap, ENG, ST };
})(typeof globalThis !== 'undefined' ? globalThis : this);
