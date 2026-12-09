/* Guided working day: an optional, non-blocking coach strip inside the real application. It never navigates by itself, never covers the screen
 * and never acts for the visitor. It highlights the real control for the current step, and a step completes when the shared engine state shows
 * the work was really done (or, for look-and-read steps, when the visitor presses "Got it"). The visitor can stop at any time and keep working. */
(function (g) {
'use strict';
const URV = g.URV, { h } = URV.ui, KEY = 'urvara.day.v1';
const ss = (() => { try { return g.sessionStorage; } catch (e) { return null; } })();
const plans = s => Object.values(s.plans).filter(p => !p.seed);
const planAt = (s, ...st) => plans(s).some(p => st.includes(p.status));
const lm = s => s.lm || { allocs: {}, dtransit: [], bookings: {} };
/* role: the workspace the step is done in; route: where its control lives; target: selector of the real control; done: engine-state test (null = "Got it"). */
const STEPS = [
  { id: 'look', role: null, route: 'command', target: '#mapslot-cc', en: 'Start at the command centre. The map and the risk table show every district’s stock cover. Nothing is hidden or pre-decided.', hi: 'कमान केंद्र से शुरू करें। नक्शा और जोखिम तालिका हर जिले का स्टॉक कवर दिखाती है। कुछ छिपा या पहले से तय नहीं है।', done: null },
  { id: 'event', role: null, route: 'command', target: '#runScenario', en: 'An incoming report starts the day. Choose “Demand surge” in the scenario list and press Run. This injects synthetic sales and booking reports and nothing else.', hi: 'दिन की शुरुआत एक आने वाली रिपोर्ट से होती है। सूची में “माँग में उछाल” चुनकर चलाएँ। इससे केवल काल्पनिक बिक्री और बुकिंग रिपोर्ट आती हैं।', done: s => (s.scenarioRuns.demand_surge || 0) > 0 },
  { id: 'forecast', role: null, route: 'command', target: 'tr[data-district="SIK"]', en: 'The forecast moved and the risk class changed. Find Sikar in the table: cover is lower and a transfer plan has been proposed.', hi: 'पूर्वानुमान बदला और जोखिम श्रेणी बदली। तालिका में सीकर देखें: कवर कम हुआ और स्थानांतरण योजना प्रस्तावित हुई।', done: null },
  { id: 'tasks', role: null, route: 'command', target: '#hb-tasks', en: 'Work reaches people as tasks. Open the Tasks button to see what is waiting, owned by which role.', hi: 'काम लोगों तक कार्य के रूप में पहुँचता है। कार्य बटन खोलकर देखें कि किस भूमिका के पास क्या लंबित है।', done: null },
  { id: 'recommend', role: 'district', route: 'inbox', target: '[data-do="recommend_plan"]', en: 'As the District officer, write a short reason and press Recommend on the transfer.', hi: 'जिला अधिकारी के रूप में संक्षिप्त कारण लिखें और स्थानांतरण पर अनुशंसा दबाएँ।', done: s => planAt(s, 'RECOMMENDED', 'APPROVED', 'IN_TRANSIT', 'RECEIVED') },
  { id: 'approve', role: 'state', route: 'inbox', target: '[data-do="approve_plan"]', en: 'As the State administrator, authorise the recommended transfer. The engine checks reserves before it allows this.', hi: 'राज्य प्रशासक के रूप में अनुशंसित स्थानांतरण स्वीकृत करें। इंजन पहले भंडार जाँचता है।', done: s => planAt(s, 'APPROVED', 'IN_TRANSIT', 'RECEIVED') },
  { id: 'dispatch', role: 'warehouse', route: 'inbox', target: '[data-do="dispatch"]', en: 'As the Warehouse manager, dispatch the approved stock.', hi: 'गोदाम प्रबंधक के रूप में स्वीकृत स्टॉक भेजें।', done: s => planAt(s, 'IN_TRANSIT', 'RECEIVED') },
  { id: 'receive', role: 'warehouse', route: 'inbox', target: '[data-do="receive"]', en: 'When the trucks arrive (advance the simulated clock with +1d if needed), confirm receipt. District stock updates only now.', hi: 'गाड़ियाँ पहुँचने पर (ज़रूरत हो तो +1दि से घड़ी बढ़ाएँ) प्राप्ति की पुष्टि करें। जिले का स्टॉक अभी बदलता है।', done: s => planAt(s, 'RECEIVED') },
  { id: 'allocate', role: 'district', route: 'work', target: '#lm-allocate', en: 'As the District officer, authorise a quantity for a local dealer. Warehouse stock is not dealer stock until it is delivered and received.', hi: 'जिला अधिकारी के रूप में स्थानीय विक्रेता के लिए मात्रा स्वीकृत करें। गोदाम का स्टॉक तब तक विक्रेता का स्टॉक नहीं जब तक खेप पहुँचकर प्राप्त न हो।', done: s => Object.keys(lm(s).allocs).length > 0 },
  { id: 'send', role: 'warehouse', route: 'work', target: '[data-do="dispatch_dealer"]', en: 'As the Warehouse manager, send the allocation to the dealer. You may send part of it.', hi: 'गोदाम प्रबंधक के रूप में आवंटन विक्रेता को भेजें। आप कुछ भाग भी भेज सकते हैं।', done: s => lm(s).dtransit.length > 0 },
  { id: 'dealer', role: 'dealer', route: 'work', target: '[data-do="receive_dealer"]', en: 'As the Dealer, check the delivery and receive it (advance the clock if it has not arrived). The shelf now shows stock.', hi: 'विक्रेता के रूप में खेप जाँचकर प्राप्त करें (न पहुँची हो तो घड़ी बढ़ाएँ)। शेल्फ पर अब स्टॉक दिखता है।', done: s => lm(s).dtransit.some(d => d.state !== 'IN_TRANSIT') },
  { id: 'book', role: 'farmer', route: 'farmer', target: '#fm-do-book', en: 'As the Farmer, book bags. Only stock actually on the dealer shelf can be booked.', hi: 'किसान के रूप में बोरियाँ बुक करें। केवल विक्रेता की शेल्फ पर मौजूद स्टॉक ही बुक हो सकता है।', done: s => Object.keys(lm(s).bookings).length > 0 },
  { id: 'collect', role: 'farmer', route: 'farmer', target: '[data-do="collect"]', en: 'Collect the bags and confirm. The chain from report to farmer is complete.', hi: 'बोरियाँ लेकर पुष्टि करें। रिपोर्ट से किसान तक की श्रृंखला पूरी हुई।', done: s => Object.values(lm(s).bookings).some(b => b.status === 'COLLECTED') },
];
let S = (() => { try { const o = JSON.parse(ss.getItem(KEY) || 'null'); return o && o.active ? { active: true, i: Math.max(0, Math.min(STEPS.length, o.i | 0)) } : { active: false, i: 0 }; } catch (e) { return { active: false, i: 0 }; } })();
const save = () => { try { if (ss) ss.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage unavailable */ } };

/** Skip forward over steps the shared state already shows as done. */
function settle(ctx) { const s = ctx.store.getState(); let moved = false; while (S.i < STEPS.length && STEPS[S.i].done && STEPS[S.i].done(s)) { S.i++; moved = true; } if (moved) save(); }
function start(ctx) { S = { active: true, i: 0 }; save(); settle(ctx); ctx.goAny(STEPS[Math.min(S.i, STEPS.length - 1)].route); ctx.render(); }
function stop(ctx) { S = { active: false, i: 0 }; save(); ctx.render(); }
function goto(ctx, st) { if (st.role && st.role !== ctx.role) ctx.setRole(st.role); ctx.goAny(st.route); }
function highlight(st) {
  document.querySelectorAll('.day-hl').forEach(e => e.classList.remove('day-hl'));
  const el = st && st.target ? document.querySelector(st.target) : null; if (el) el.classList.add('day-hl'); return el;
}
function card(ctx) {
  const hi = ctx.lang === 'hi', L = (en, h2) => (hi ? h2 : en), done = S.i >= STEPS.length, st = STEPS[S.i], n = STEPS.length;
  const bar = h('div', { class: 'day-prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(S.i), 'aria-label': L('Working day progress', 'कार्य-दिवस प्रगति') }, h('span', { style: 'width:' + Math.round(100 * S.i / n) + '%' }));
  if (done) return h('aside', { class: 'day-card', id: 'day-card', 'aria-label': L('Guided working day', 'कार्य-दिवस मार्गदर्शन') }, bar, h('p', { class: 'day-t' }, h('strong', {}, L('Working day complete. ', 'कार्य-दिवस पूरा। ')), L('Every step was done by you through the real controls. Continue exploring freely.', 'हर चरण आपने असली नियंत्रणों से किया। अब स्वतंत्र रूप से देखें।')), h('div', { class: 'row' }, h('button', { class: 'btn', id: 'day-stop', type: 'button', onclick: () => stop(ctx) }, L('Close the guide', 'मार्गदर्शन बंद करें'))));
  const wrongPlace = (st.role && st.role !== ctx.role) || document.body.dataset.route !== st.route, el = document.querySelector(st.target || '#none');
  return h('aside', { class: 'day-card', id: 'day-card', 'aria-label': L('Guided working day', 'कार्य-दिवस मार्गदर्शन') }, bar,
    h('p', { class: 'day-t', id: 'day-text' }, h('span', { class: 'day-n' }, L('Step ', 'चरण ') + (S.i + 1) + '/' + n), ' ', hi ? st.hi : st.en),
    h('div', { class: 'row day-b' },
      wrongPlace ? h('button', { class: 'btn', id: 'day-go', type: 'button', onclick: () => goto(ctx, st) }, st.role && st.role !== ctx.role ? L('Open the ' + ctx.t('role.' + st.role) + ' workspace', ctx.t('role.' + st.role) + ' का कार्यक्षेत्र खोलें') : L('Take me there', 'वहाँ ले चलें')) : (el ? h('button', { class: 'btn sec', id: 'day-show', type: 'button', onclick: () => { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); try { el.focus({ preventScroll: true }); } catch (e) { /* not focusable */ } } }, L('Show me the control', 'नियंत्रण दिखाएँ')) : null),
      st.done ? null : h('button', { class: 'btn', id: 'day-next', type: 'button', onclick: () => { S.i++; save(); ctx.render(); } }, L('Got it', 'समझ गया')),
      st.done ? h('button', { class: 'btn link', id: 'day-skip', type: 'button', onclick: () => { S.i++; save(); ctx.render(); } }, L('Skip this step', 'यह चरण छोड़ें')) : null,
      h('button', { class: 'btn link', id: 'day-stop', type: 'button', onclick: () => stop(ctx) }, L('Stop the guide', 'मार्गदर्शन रोकें'))));
}
/** Called after every render. Adds the strip under the context bar; it takes its own row, so it never covers a control. */
function mount(ctx) {
  const old = document.getElementById('day-card'); if (old) old.remove();
  if (!S.active || ['home', 'story'].includes(document.body.dataset.route)) return;
  settle(ctx); const shell = document.querySelector('#app .shell'); const c = card(ctx);
  if (shell) shell.parentNode.insertBefore(c, shell); else { const m = document.getElementById('main'); if (m) m.parentNode.insertBefore(c, m); }
  highlight(STEPS[S.i]);
}
URV.day = { start, stop, mount, state: () => S, STEPS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
