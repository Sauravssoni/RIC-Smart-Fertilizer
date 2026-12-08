/* Guided experiences on the real simulated state. Two paths share one engine of steps:
 *   'three' - 3-minute experience, five stages (system today -> FarmGraph -> forecast -> allocation -> farmer & transparency)
 *   'full'  - detailed operational walkthrough, eleven stages (the original 8-minute demo)
 * A tour only starts on an explicit click. Starting moves the visitor's own simulation aside (store.stash) and begins from a clean
 * seed; "restore" puts it back. Navigation steps only move the view; "scripted" buttons dispatch real actions flagged scripted:true,
 * which the audit trail labels as simulated approvals. Everything can also be done by hand in the role workspaces. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, I = URV.i18n;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const st = { active: false, open: true, mode: 'three', step: 0, visited: {}, msg: null, prevLang: null, blocked: false };
let ctxRef = null, root = null;
const key = (n, k) => 'gd.s' + n + '.' + k;
const OPEN = ['PROPOSED', 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT'];
const MIN = { three: [0.5, 0.5, 0.75, 0.75, 0.5], full: [0.5, 1.25, 0.75, 0.75, 0.5, 0.75, 0.75, 0.75, 0.75, 0.75, 0.5] };
const MODE_NAME = { three: ['Three-minute guided experience', '3 मिनट का निर्देशित अनुभव'], full: ['Detailed operational walkthrough', 'विस्तृत कार्यप्रवाह'] };
const LAB = { see: ['What you are seeing', 'आप क्या देख रहे हैं'], why: ['Why it matters', 'यह क्यों महत्वपूर्ण है'], next: ['Next action', 'अगला कदम'] };

const livePlan = (s, d) => Object.values(s.plans).filter(p => !p.seed && p.districtId === d && p.grade === 'DAP' && OPEN.includes(p.status)).pop() || null;
function said(ctx, a) {
  if (!a) return { ok: false, m: '—' };
  const ok = a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED', r = a.reason && a.reason !== 'OK' ? (I.D['reason.' + a.reason] ? ctx.t('reason.' + a.reason) : a.reason) : '';
  return { ok, m: ctx.t('act.' + a.action) + (r ? ' · ' + r : ''), a };
}
function setMsg(ctx, r) { st.msg = { ok: r.ok, text: ctx.t(r.ok ? 'gd.done' : 'gd.fail', { m: r.m }) }; }
function drive(ctx, d) {
  let last = { ok: false, m: ctx.t('gd.noplan') }, got = false;
  for (let i = 0; i < 12; i++) {
    const s = ctx.state(), p = livePlan(s, d); if (!p) return got ? { ok: true, m: ctx.t('plan.status.RECEIVED') } : last;
    let a;
    if (p.status === 'PROPOSED') a = ctx.actAs('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED: simulated district recommendation' });
    else if (p.status === 'RECOMMENDED') a = ctx.actAs('state', 'approve_plan', { planId: p.id });
    else if (p.status === 'APPROVED') { a = ctx.actAs('dealer', 'dispatch', { planId: p.id }); if (a && a.outcome === 'REJECTED') a = ctx.actAs('state', 'revalidate_plan', { planId: p.id }); }
    else if (p.status === 'IN_TRANSIT') { s.transit.filter(t => t.planId === p.id && t.state === 'IN_TRANSIT').forEach(t => { a = ctx.actAs('dealer', 'receive', { transitId: t.id }); if (a && a.outcome === 'ACCEPTED') got = true; }); if (got) return said(ctx, a); }
    last = said(ctx, a); if (!last.ok) return got ? { ok: true, m: ctx.t('plan.status.RECEIVED') } : last;
  }
  return last;
}
const A = {
  scenario: id => ctx => { ctx.runScenario(id); return { ok: true, m: ctx.t('sc.' + id + '.title') }; },
  recommend: ctx => { const p = livePlan(ctx.state(), 'SIK'); if (!p) return { ok: false, m: ctx.t('gd.noplan') }; return said(ctx, p.status === 'PROPOSED' ? ctx.actAs('district', 'recommend_plan', { planId: p.id, note: 'SCRIPTED: simulated district recommendation' }) : null); },
  approve: ctx => { const p = livePlan(ctx.state(), 'SIK'); if (!p) return { ok: false, m: ctx.t('gd.noplan') }; return said(ctx, p.status === 'RECOMMENDED' ? ctx.actAs('state', 'approve_plan', { planId: p.id }) : null); },
  holdLot: ctx => {
    const p = livePlan(ctx.state(), 'SIK'); if (!p || !p.legs || !p.legs[0] || !p.legs[0].lots[0]) return { ok: false, m: ctx.t('gd.noplan') };
    return said(ctx, ctx.actAs('qc', 'hold_lot', { lotId: p.legs[0].lots[0].lotId, reason: 'SCRIPTED: simulated sample failure' }));
  },
  deliver: ctx => drive(ctx, 'SIK'),
  ask: q => ctx => { URV.assistantUI.ask(ctx, q); return { ok: true, m: q }; },
  farmerAck: ctx => {
    const t = ctx.state().transit.filter(x => x.to === 'WH-SIK' && x.state === 'RECEIVED').pop(); if (!t) return { ok: false, m: ctx.t('gd.noplan') };
    return said(ctx, ctx.actAs('farmer', 'farmer_ack', { transitId: t.id }));
  },
  exp: ctx => { ctx.exportAudit(); return { ok: true, m: '' }; },
};
const sikSel = (id, ctx) => { const c = ctx.state().cases[id]; return { district: 'SIK', block: c ? c.blockId : null, caseId: id, fgNode: null }; };
const selOnly = fn => ctx => { ctx.selectMany(fn(ctx)); return { ok: true, m: '' }; };

/* Detailed walkthrough: titles, explanations and button labels come from the i18n dictionary (gd.sN.*); what/why/next are inline. */
const FULL = [
  { route: 'command', focus: '#risk', enter: ctx => { ctx.setRole('all'); ctx.clearSel(); }, acts: [],
    see: ['A risk table, key indicators and a map for the synthetic districts.', 'काल्पनिक जिलों की जोखिम तालिका, मुख्य संकेतक और नक्शा।'], why: ['A state planner sees stock cover, uncertainty and open decisions in one place.', 'राज्य योजनाकार को स्टॉक कवर, अनिश्चितता और खुले निर्णय एक ही जगह दिखते हैं।'], next: ['Select Next to open FarmGraph.', 'फार्मग्राफ खोलने के लिए "आगे" दबाएँ।'] },
  { route: 'graph', focus: '.fgws', enter: ctx => ctx.selectMany({ district: 'JAI', block: 'JAI-B1', caseId: 'CASE-JAI-001', fgNode: null }), acts: [],
    see: ['The evidence chain of one fictional Jaipur farm: crop, soil, nutrient need and demand.', 'जयपुर के एक काल्पनिक खेत की साक्ष्य-श्रृंखला: फसल, मृदा, पोषक आवश्यकता और माँग।'], why: ['Fragmented records become one connected context for a decision.', 'बिखरे हुए रिकॉर्ड निर्णय के लिए एक जुड़े हुए संदर्भ में बदलते हैं।'], next: ['Click any node to read its source, age and dependencies.', 'किसी भी नोड पर क्लिक करके उसका स्रोत, आयु और निर्भरताएँ देखें।'] },
  { route: 'sources', focus: '#main', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [{ k: 'a1', run: A.scenario('demand_surge') }],
    see: ['Source feeds with freshness, validation and quarantine results.', 'स्रोत फ़ीड, उनकी ताज़गी, सत्यापन और क्वारंटीन परिणाम।'], why: ['Duplicate, stale or malformed records are stopped before they reach the forecast.', 'दोहराए गए, पुराने या त्रुटिपूर्ण रिकॉर्ड पूर्वानुमान तक पहुँचने से पहले रोक दिए जाते हैं।'], next: ['Send the synthetic demand-surge events.', 'काल्पनिक माँग-वृद्धि घटनाएँ भेजें।'] },
  { route: 'models', focus: '#main', enter: ctx => ctx.selectMany(sikSel('CASE-SIK-001', ctx)), acts: [{ k: 'a1', run: selOnly(ctx => sikSel('CASE-SIK-001', ctx)) }, { k: 'a2', run: selOnly(ctx => sikSel('CASE-SIK-004', ctx)) }],
    see: ['The nutrient calculation for a farm, with the approved-rule reference and soil freshness.', 'किसी खेत की पोषक गणना, स्वीकृत नियम के संदर्भ और मृदा की ताज़गी के साथ।'], why: ['Advice stays rule-bound; missing or stale evidence is shown, not hidden.', 'सलाह नियमों से बँधी रहती है; अनुपलब्ध या पुराने साक्ष्य छिपाए नहीं जाते।'], next: ['Compare the two farms.', 'दोनों खेतों की तुलना करें।'] },
  { route: 'command', focus: '#drill', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [],
    see: ['Sikar demand bands and stock cover after the new events.', 'नई घटनाओं के बाद सीकर की माँग सीमाएँ और स्टॉक कवर।'], why: ['The forecast recalculates from evidence, not from a manual spreadsheet.', 'पूर्वानुमान हाथ की तालिका से नहीं, साक्ष्य से दोबारा गणना होता है।'], next: ['Read the cover days against the P90 demand.', 'कवर दिनों को P90 माँग के सामने पढ़ें।'] },
  { route: 'stock', focus: '#main', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }), acts: [{ k: 'a1', run: A.scenario('competing_shortages') }],
    see: ['Competing shortages with allocation proposals, protected donor reserves and transit.', 'प्रतिस्पर्धी कमी, आवंटन प्रस्ताव, संरक्षित दाता भंडार और परिवहन।'], why: ['Stock is conserved and donors are never drained below their reserve.', 'स्टॉक संरक्षित रहता है और दाता जिले अपने आरक्षित स्तर से नीचे नहीं जाते।'], next: ['Trigger the competing shortages.', 'प्रतिस्पर्धी कमी की स्थिति चलाएँ।'] },
  { route: 'inbox', focus: '#main', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.recommend }, { k: 'a2', s: 1, run: A.approve }],
    see: ['The plan moves from district recommendation to state approval.', 'योजना जिला अनुशंसा से राज्य अनुमोदन तक जाती है।'], why: ['Consequential decisions stay human-authorised. These buttons are scripted simulations and are labelled so.', 'महत्वपूर्ण निर्णय मानव-अधिकृत रहते हैं। ये बटन स्क्रिप्टेड सिमुलेशन हैं और ऐसे ही चिह्नित हैं।'], next: ['Run both simulated steps.', 'दोनों सिमुलेटेड चरण चलाएँ।'] },
  { route: 'inbox', focus: '#main', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.holdLot }],
    see: ['A lot is held after a simulated sample failure.', 'काल्पनिक नमूना विफलता के बाद एक लॉट रोका जाता है।'], why: ['A held lot cannot ship; the plan is re-validated before anything moves.', 'रोका गया लॉट भेजा नहीं जा सकता; कुछ भी चलने से पहले योजना की पुनः जाँच होती है।'], next: ['Apply the simulated quality hold.', 'सिमुलेटेड गुणवत्ता रोक लगाएँ।'] },
  { route: 'stock', focus: '#main', enter: () => {}, acts: [{ k: 'a1', s: 1, run: A.deliver }],
    see: ['Dispatch, transit and receipt reconciliation.', 'प्रेषण, परिवहन और प्राप्ति का मिलान।'], why: ['The dealer receipt closes the loop and updates stock everywhere.', 'डीलर की प्राप्ति चक्र पूरा करती है और हर जगह स्टॉक अद्यतन करती है।'], next: ['Run the delivery.', 'वितरण चलाएँ।'] },
  { route: 'farmer', focus: '#main', enter: ctx => { ctx.selectMany(sikSel('CASE-SIK-001', ctx)); }, hiLang: true, acts: [{ k: 'a1', run: A.ask('सीकर में डीएपी का कितना स्टॉक है?') }, { k: 'a2', s: 1, run: A.farmerAck }],
    see: ['The Hindi-first farmer view and an assistant answer taken from the live state.', 'हिंदी-प्रधान किसान दृश्य और लाइव स्थिति से लिया गया सहायक का उत्तर।'], why: ['The farmer sees the same truth as the officers, in plain language.', 'किसान को वही सच दिखता है जो अधिकारियों को, सरल भाषा में।'], next: ['Ask the question, then acknowledge receipt.', 'प्रश्न पूछें, फिर प्राप्ति स्वीकार करें।'] },
  { route: 'assurance', focus: '#main', enter: () => {}, acts: [{ k: 'a1', run: A.exp }],
    see: ['The audit trail and verification evidence for everything just done.', 'अभी किए गए हर काम का ऑडिट ट्रेल और सत्यापन साक्ष्य।'], why: ['Scripted steps are labelled; the hash is a local integrity snapshot, not a signature.', 'स्क्रिप्टेड चरण चिह्नित हैं; हैश स्थानीय अखंडता स्नैपशॉट है, हस्ताक्षर नहीं।'], next: ['Export the audit file.', 'ऑडिट फ़ाइल निर्यात करें।'] },
];

/* Three-minute experience: five stages, all text inline (Hindi first in the stage names). */
const THREE = [
  { route: 'rails', focus: '#rails-grid', enter: ctx => { ctx.setRole('all'); ctx.clearSel(); },
    t: ['1 · Rajasthan\'s current arrangement', '1 · राजस्थान की वर्तमान व्यवस्था'],
    x: ['Rajasthan already runs fertilizer sales, soil testing, crop survey, weather, quality and service systems. URVARA reads from them; it does not replace them.', 'राजस्थान में उर्वरक बिक्री, मृदा परीक्षण, फसल सर्वेक्षण, मौसम, गुणवत्ता और सेवा प्रणालियाँ पहले से चल रही हैं। उर्वरक योजना बुद्धिमत्ता प्रणाली इनसे पढ़ती है; इन्हें बदलती नहीं।'],
    see: ['Eight existing government systems, each with its data contract and integration status.', 'आठ मौजूदा सरकारी प्रणालियाँ, हर एक का डेटा अनुबंध और एकीकरण स्थिति के साथ।'], why: ['Existing systems stay authoritative. Nothing here is claimed as a live connection.', 'मौजूदा प्रणालियाँ ही अधिकृत रहती हैं। यहाँ कोई भी लाइव कनेक्शन होने का दावा नहीं है।'], next: ['Open the iFMS rail to see its synthetic data envelope.', 'iFMS रेल खोलकर उसका काल्पनिक डेटा लिफ़ाफ़ा देखें।'],
    acts: [{ k: 'a1', lab: ['Open the iFMS / DBT rail', 'iFMS / डीबीटी रेल खोलें'], run: selOnly(() => ({ rail: 'IFMS_DBT' })) }] },
  { route: 'graph', focus: '.fgws', enter: ctx => ctx.selectMany({ district: 'JAI', block: 'JAI-B1', caseId: 'CASE-JAI-001', fgNode: null }),
    t: ['2 · FarmGraph and agricultural intelligence', '2 · फार्मग्राफ एवं कृषि बुद्धिमत्ता'],
    x: ['FarmGraph connects geography, farm, crop, soil, weather, nutrient need, demand, stock and delivery into one evidence chain.', 'फार्मग्राफ भूगोल, खेत, फसल, मृदा, मौसम, पोषक आवश्यकता, माँग, स्टॉक और वितरण को एक साक्ष्य-श्रृंखला में जोड़ता है।'],
    see: ['One fictional Jaipur farm and the nodes that feed its fertilizer need.', 'जयपुर का एक काल्पनिक खेत और वे नोड जो उसकी उर्वरक आवश्यकता तय करते हैं।'], why: ['A decision uses the complete context of farm, crop, district and network.', 'निर्णय खेत, फसल, जिले और वितरण नेटवर्क के पूरे संदर्भ का उपयोग करता है।'], next: ['Select the soil node, then the demand node.', 'पहले मृदा नोड, फिर माँग नोड चुनें।'],
    acts: [{ k: 'a1', lab: ['Show soil evidence', 'मृदा साक्ष्य दिखाएँ'], run: selOnly(() => ({ fgNode: 'soil' })) }, { k: 'a2', lab: ['Show predicted demand', 'अनुमानित माँग दिखाएँ'], run: selOnly(() => ({ fgNode: 'demand' })) }] },
  { route: 'activity', focus: '#ac-chain, #act-timeline', refocus: true, enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }),
    t: ['3 · Automatic demand forecast', '3 · स्वचालित मांग पूर्वानुमान'],
    x: ['New crop-survey and booking events are validated, linked into FarmGraph and the forecast recalculates by itself.', 'नए फसल-सर्वेक्षण और बुकिंग घटनाएँ सत्यापित होकर फार्मग्राफ से जुड़ती हैं और पूर्वानुमान अपने-आप दोबारा गणना होता है।'],
    see: ['An activity timeline: what changed, which source triggered it, before and after values.', 'गतिविधि समयरेखा: क्या बदला, किस स्रोत ने बदला, पहले और बाद के मान।'], why: ['Automation is visible and explainable; people act only where authority is needed.', 'स्वचालन दिखता है और समझाया जा सकता है; मनुष्य केवल वहीं निर्णय लेते हैं जहाँ अधिकार चाहिए।'], next: ['Send the synthetic demand-surge events.', 'काल्पनिक माँग-वृद्धि घटनाएँ भेजें।'],
    acts: [{ k: 'a1', lab: ['Send demand-surge events', 'माँग-वृद्धि घटनाएँ भेजें'], run: A.scenario('demand_surge') }] },
  { route: 'stock', focus: '#main', enter: ctx => ctx.selectMany({ district: 'SIK', block: null, caseId: null }),
    t: ['4 · Smart allocation and distribution', '4 · स्मार्ट आवंटन एवं वितरण'],
    x: ['Where shortages compete, the optimiser proposes feasible moves that keep every donor above its protected reserve. People approve; the system tracks delivery.', 'जहाँ कमी में प्रतिस्पर्धा हो, वहाँ ऑप्टिमाइज़र ऐसे व्यावहारिक स्थानांतरण सुझाता है जिनमें हर दाता अपने संरक्षित भंडार से ऊपर रहे। अनुमोदन मनुष्य करते हैं; प्रणाली वितरण पर नज़र रखती है।'],
    see: ['Competing district shortages, an allocation plan, transit and receipt.', 'जिलों की प्रतिस्पर्धी कमी, आवंटन योजना, परिवहन और प्राप्ति।'], why: ['Stock is conserved and a held or stale approval cannot ship.', 'स्टॉक संरक्षित रहता है और रोका गया या पुराना अनुमोदन भेजा नहीं जा सकता।'], next: ['Create the shortage, then run the simulated approval and delivery.', 'कमी की स्थिति बनाएँ, फिर सिमुलेटेड अनुमोदन और वितरण चलाएँ।'],
    acts: [{ k: 'a1', lab: ['Create competing shortages', 'प्रतिस्पर्धी कमी बनाएँ'], run: A.scenario('competing_shortages') }, { k: 'a2', s: 1, lab: ['Simulate approval and delivery', 'अनुमोदन और वितरण का सिमुलेशन'], run: A.deliver }] },
  { route: 'farmer', focus: '#main', hiLang: true, enter: ctx => ctx.selectMany(sikSel('CASE-SIK-001', ctx)),
    t: ['5 · Farmer help and transparency', '5 · किसान सहायता एवं पारदर्शिता'],
    x: ['The farmer sees stock, delivery status and crop context in Hindi, can ask in plain language, and every step is in an audit trail.', 'किसान हिंदी में स्टॉक, वितरण स्थिति और फसल संदर्भ देखता है, सरल भाषा में पूछ सकता है, और हर कदम ऑडिट ट्रेल में दर्ज होता है।'],
    see: ['The mobile-first farmer view and an answer taken from the live state.', 'मोबाइल-प्रथम किसान दृश्य और लाइव स्थिति से लिया गया उत्तर।'], why: ['The farmer and the officer see the same truth; the assistant never prescribes a dose.', 'किसान और अधिकारी को एक ही सच दिखता है; सहायक कभी मात्रा नहीं बताता।'], next: ['Ask the question, then acknowledge receipt.', 'प्रश्न पूछें, फिर प्राप्ति स्वीकार करें।'],
    acts: [{ k: 'a1', lab: ['Ask in Hindi: stock in Sikar?', 'हिंदी में पूछें: सीकर में स्टॉक?'], run: A.ask('सीकर में डीएपी का कितना स्टॉक है?') }, { k: 'a2', s: 1, lab: ['Simulate farmer acknowledgement', 'किसान की प्राप्ति-स्वीकृति का सिमुलेशन'], run: A.farmerAck }] },
];

const steps = () => (st.mode === 'three' ? THREE : FULL);
const txt = (ctx, S, n, f) => (S[f] ? L(ctx, S[f]) : ctx.t(key(n, f)));
const reduced = () => !!(g.matchMedia && g.matchMedia('(prefers-reduced-motion: reduce)').matches);
function focusStep(S) {
  g.setTimeout(() => { const el = S.focus && document.querySelector(S.focus); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: reduced() ? 'auto' : 'smooth' }); }, 120);
}
function langFor(ctx, S) {
  if (S.hiLang) { if (st.prevLang == null) st.prevLang = ctx.lang; if (ctx.lang !== 'hi') ctx.setLang('hi'); }
  else if (st.prevLang != null) { const p = st.prevLang; st.prevLang = null; if (p !== ctx.lang) ctx.setLang(p); }
}
function go(ctx, n) {
  const list = steps(); st.step = Math.max(0, Math.min(list.length - 1, n)); st.msg = null; st.visited[st.step] = true;
  const S = list[st.step]; langFor(ctx, S); S.enter(ctx); ctx.nav(S.route); paint(); focusStep(S);
}
function start(ctx, mode) {
  if (!st.active) {
    const r = ctx.store.stash(); st.blocked = !r.ok; if (!r.ok) { st.active = false; paint(); return r; }
  }
  st.mode = mode === 'full' ? 'full' : 'three'; st.active = true; st.open = true; st.visited = {}; st.blocked = false; go(ctx, 0); return { ok: true };
}
function exit(ctx) { if (st.prevLang != null) { const p = st.prevLang; st.prevLang = null; if (p !== ctx.lang) ctx.setLang(p); } st.active = false; paint(); }
function restore(ctx) { exit(ctx); const r = ctx.store.restore(); ctx.selectMany({ district: null, block: null, caseId: null, fgNode: null, rail: null }); return r; }

function paint() {
  const ctx = ctxRef; if (!ctx || !root) return; const t = ctx.t, list = steps(), total = MIN[st.mode].reduce((a, b) => a + b, 0);
  document.body.classList.toggle('gd-on', st.active && st.open);
  if (!st.active) {
    root.replaceChildren(ctx.route === 'command' ? h('span', { hidden: true }) : h('button', { class: 'btn gd-start', id: 'gd-start', onclick: () => { ctx.nav('command'); g.setTimeout(() => { const c = document.getElementById('ev-centre'); if (c) { c.scrollIntoView({ block: 'start' }); const b = c.querySelector('button'); if (b) b.focus({ preventScroll: true }); } }, 60); } },
      h('span', { lang: 'hi' }, 'मार्गदर्शित प्रदर्शन'), ' · ', h('span', { lang: 'en' }, 'Guided tour'))); return;
  }
  if (!st.open) { root.replaceChildren(h('button', { class: 'btn gd-pill', id: 'gd-open', onclick: () => { st.open = true; paint(); } }, t('gd.open', { n: st.step + 1, m: list.length }))); return; }
  const i = st.step, S = list[i], n = i + 1, info = ctx.store.stashInfo();
  const dots = h('ol', { class: 'gd-dots', 'aria-hidden': 'true' }, list.map((x, j) => h('li', { class: (j === i ? 'cur ' : '') + (st.visited[j] ? 'seen' : '') })));
  const acts = S.acts.map(a => h('button', { class: 'btn' + (a.s ? ' sec' : ''), 'data-gd-act': a.k, onclick: () => { const r = a.run(ctx); if (r && r.m !== '') setMsg(ctx, r); else st.msg = null; paint(); if (S.refocus) focusStep(S); } }, (a.s ? '◇ ' : '') + (a.lab ? L(ctx, a.lab) : t(key(n, a.k)))));
  const row = (f, v) => h('p', { class: 'gd-row' }, h('strong', {}, L(ctx, LAB[f]) + ': '), L(ctx, v));
  root.replaceChildren(h('section', { class: 'gd-panel', id: 'gd-panel', role: 'region', 'aria-label': t('gd.title') },
    h('div', { class: 'gd-c1' },
      h('div', { class: 'gd-hd' }, h('strong', {}, L(ctx, MODE_NAME[st.mode])), h('span', { class: 'gd-step', id: 'gd-step' }, t('gd.step', { n, m: list.length })), h('button', { class: 'btn sec', id: 'gd-hide', onclick: () => { st.open = false; paint(); } }, t('gd.collapse'))),
      dots, h('h3', { class: 'gd-t', id: 'gd-title' }, txt(ctx, S, n, 't')), h('p', { class: 'gd-x' }, txt(ctx, S, n, 'x'))),
    h('div', { class: 'gd-c2' }, row('see', S.see), row('why', S.why), row('next', S.next),
      info ? h('p', { class: 'hint gd-iso', id: 'gd-iso' }, L(ctx, ['Your own simulation (' + info.count + ' events) is saved safely and is not changed by this tour.', 'आपका अपना सिमुलेशन (' + info.count + ' घटनाएँ) सुरक्षित रखा है और इस प्रदर्शन से नहीं बदलता।']), ' ', h('button', { class: 'link', id: 'gd-restore', onclick: () => restore(ctx) }, L(ctx, ['Restore it now', 'अभी पुनर्स्थापित करें']))) : null),
    h('div', { class: 'gd-c3' },
      acts.length ? h('div', { class: 'row gd-acts' }, acts) : null, S.acts.some(a => a.s) ? h('p', { class: 'hint' }, '◇ ' + t('gd.real')) : null,
      st.msg ? h('p', { class: 'status ' + (st.msg.ok ? '' : 'warn'), id: 'gd-msg', role: 'status' }, st.msg.text) : null,
      h('div', { class: 'row gd-nav' }, h('button', { class: 'btn sec', id: 'gd-prev', disabled: i === 0 || null, onclick: () => go(ctx, i - 1) }, t('gd.prev')),
        i < list.length - 1 ? h('button', { class: 'btn', id: 'gd-next', onclick: () => go(ctx, i + 1) }, t('gd.next')) : h('button', { class: 'btn', id: 'gd-finish', onclick: () => exit(ctx) }, t('gd.finish')),
        h('button', { class: 'btn sec', id: 'gd-reset', onclick: async () => { await ctx.confirmReset(); st.visited = {}; go(ctx, 0); } }, t('gd.reset')), h('button', { class: 'btn sec', id: 'gd-exit', onclick: () => exit(ctx) }, t('gd.exit'))),
      h('p', { class: 'hint gd-time' }, t('gd.time', { m: MIN[st.mode][i], t: total })))));
  /* The panel is docked to the bottom edge and the page reserves exactly its height, so it never covers content. */
  const pn = root.firstChild; if (pn) document.body.style.setProperty('--gd-h', Math.ceil(pn.getBoundingClientRect().height) + 'px');
}
function mount(ctx) { ctxRef = ctx; if (!root) { root = h('div', { id: 'gd-root', class: 'gd-root' }); document.body.appendChild(root); } paint(); }
URV.guide = { mount, start: (ctx, mode) => start(ctx || ctxRef, mode), restore: ctx => restore(ctx || ctxRef), exit: ctx => exit(ctx || ctxRef), state: st, STEPS: FULL.length, MODES: { three: THREE.length, full: FULL.length } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
