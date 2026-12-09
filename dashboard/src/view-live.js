/* Live operations replay. Starts only when the visitor clicks Start. It moves the visitor's own scenario aside (store.stash), runs the scripted
 * chain in live-script.js on a clean seed, and can restore the visitor's scenario at any time. Every step is a real engine event; steps on behalf of
 * people are flagged scripted (simulated approvals) in the audit trail. */
(function (g) {
'use strict';
const URV = g.URV, V = URV.views = URV.views || {}, U = URV.ui, LS = URV.liveScript, { h, badge, panel, table, fmtMin } = U;
const KEY = 'urvara.live.v1', TICK_MS = 2400;
const ss = (() => { try { return g.sessionStorage; } catch (e) { return null; } })();
function blank() { return { active: false, i: 0, playing: false, results: [], failed: null, err: null }; }
let S = (() => { try { const o = JSON.parse(ss.getItem(KEY) || 'null'); return o && o.active ? Object.assign(blank(), { active: true, i: Math.max(0, Math.min(LS.STEPS.length, o.i | 0)) }) : blank(); } catch (e) { return blank(); } })();
let timer = null;
const save = () => { try { if (ss) ss.setItem(KEY, JSON.stringify({ active: S.active, i: S.i })); } catch (e) { /* storage unavailable */ } };
const L = ctx => (en, hi) => (ctx.lang === 'hi' ? hi : en);
const asStore = ctx => ({ state: () => ctx.store.getState(), dispatch: ev => ctx.store.dispatch(ev) });
const stop = () => { if (timer) { clearInterval(timer); timer = null; } S.playing = false; };
const WHO = { system: ['Source or clock', 'स्रोत या घड़ी'], district: ['District officer', 'जिला अधिकारी'], state: ['State administrator', 'राज्य प्रशासक'], warehouse: ['Warehouse manager', 'गोदाम प्रबंधक'], dealer: ['Dealer', 'विक्रेता'], farmer: ['Farmer', 'किसान'] };
const PHASE = { source: ['Source', 'स्रोत'], forecast: ['Forecast and risk', 'पूर्वानुमान और जोखिम'], allocation: ['Allocation', 'आवंटन'], warehouse: ['Warehouse', 'गोदाम'], 'last-mile': ['Last mile', 'अंतिम छोर'], farmer: ['Farmer', 'किसान'] };

/** Start: the visitor's own scenario is stashed (never overwritten) and the run begins on a clean seed. */
function begin(ctx) {
  if (!S.active) {
    const r = ctx.store.stash(); if (!r.ok) { S.err = r.reason; ctx.render(); return; }
    S = Object.assign(blank(), { active: true });
  }
  save(); ctx.render();
}
function step(ctx) {
  if (S.i >= LS.STEPS.length) { stop(); return null; }
  const r = LS.runStep(asStore(ctx), S.i); S.results[S.i] = r;
  if (r.ok) S.i++; else { stop(); S.failed = r; }
  save(); ctx.render(); return r;
}
function play(ctx) {
  stop(); S.playing = true;
  timer = setInterval(() => { if (document.body.dataset.route !== 'live' || S.i >= LS.STEPS.length || S.failed) { stop(); ctx.render(); return; } step(ctx); }, TICK_MS); ctx.render();
}
/** Reset keeps the stash: the run just starts again from a clean seed (the abandoned run is archived by the store, not lost). */
function reset(ctx, autoplay) { stop(); ctx.store.archiveAndReset(); S = Object.assign(blank(), { active: true }); save(); if (autoplay) play(ctx); else ctx.render(); }
function exit(ctx) {
  stop(); S = blank(); save(); const had = ctx.store.stashInfo && ctx.store.stashInfo();
  const r = had ? ctx.store.restore() : (ctx.store.archiveAndReset(), { ok: true }); ctx.selectMany && ctx.selectMany({ district: null, block: null, caseId: null }); ctx.goAny('command'); return r;
}

const METRICS = [['demandT', 'Forecast demand, 14-day base (t)', 'पूर्वानुमान माँग, 14 दिन (टन)'], ['coverDays', 'Cover (days)', 'कवर (दिन)'], ['risk', 'Risk class', 'जोखिम श्रेणी'], ['warehouseT', 'District warehouse stock (t)', 'जिला गोदाम स्टॉक (टन)'], ['inboundT', 'On the way to the warehouse (t)', 'गोदाम की ओर रास्ते में (टन)'],
  ['shelfT', 'Dealer traced shelf (t)', 'विक्रेता की ट्रेस शेल्फ (टन)'], ['freeBags', 'Bags a farmer can book', 'किसान के लिए बुक योग्य बोरियाँ'], ['collectedT', 'Collected by farmers (t)', 'किसानों ने ली (टन)'], ['openTasks', 'Open tasks', 'खुले कार्य']];
function changeTable(ctx, r) {
  const l = L(ctx), fmt = (k, v) => (k === 'risk' ? ctx.t('risk.' + v) : String(v));
  const rows = METRICS.filter(m => r.before[m[0]] !== r.after[m[0]] || ['coverDays', 'risk', 'warehouseT'].includes(m[0])).map(m => {
    const a = r.before[m[0]], b = r.after[m[0]], d = typeof a === 'number' ? Math.round((b - a) * 1000) / 1000 : null;
    return h('tr', { 'data-metric': m[0], class: a !== b ? 'chg' : '' }, h('th', { scope: 'row' }, l(m[1], m[2])), h('td', { class: 'num' }, fmt(m[0], a)), h('td', { class: 'num' }, fmt(m[0], b)), h('td', { class: 'num' }, d == null ? (a !== b ? '→' : '—') : (d > 0 ? '+' : '') + d));
  });
  return table([{ label: l('Measure', 'माप') }, { label: l('Before', 'पहले'), num: true }, { label: l('After', 'बाद में'), num: true }, { label: l('Change', 'बदलाव'), num: true }], rows, { dense: true, caption: l('Values before and after this step, from the engine', 'इस चरण से पहले और बाद के मान, इंजन से') });
}
function timeline(ctx) {
  const l = L(ctx);
  return h('ol', { class: 'lv-steps', id: 'lv-steps' }, LS.STEPS.map((s, i) => {
    const st = S.failed && S.failed.i === i ? 'failed' : i < S.i ? 'done' : i === S.i ? 'next' : 'todo';
    return h('li', { class: 'lv-s ' + st, 'data-step': s.id, 'aria-current': st === 'next' ? 'step' : null }, h('span', { class: 'lv-n' }, i + 1),
      h('div', {}, h('strong', {}, ctx.lang === 'hi' ? s.hi : s.en), h('small', {}, l(...WHO[s.who]) + ' · ' + l(...PHASE[s.phase]) + (s.who !== 'system' ? ' · ' + l('simulated decision', 'सिमुलेटेड निर्णय') : ''))),
      st === 'done' ? badge(l('done', 'पूरा'), 'ok') : st === 'failed' ? badge(l('stopped', 'रुका'), 'bad') : null);
  }));
}
function stream(ctx) {
  const l = L(ctx), rows = S.results.filter(Boolean).flatMap(r => r.audit.map(a => Object.assign({ step: r.id }, a))).slice(-8).reverse();
  const name = a => (a.action === 'ENVELOPE' ? l('Source report', 'स्रोत रिपोर्ट') : a.action === 'CLOCK' ? l('Clock', 'घड़ी') : ctx.t('act.' + a.action));
  return h('ul', { class: 'lv-stream', id: 'lv-stream' }, rows.length ? rows.map(a => h('li', {}, h('span', { class: 'lv-t' }, '#' + a.n), ' ', h('strong', {}, name(a)), ' ', badge(a.outcome, a.outcome === 'ACCEPTED' ? 'ok' : 'bad'), a.scripted ? ' ' + l('(simulated approval)', '(सिमुलेटेड स्वीकृति)') : ''))
    : h('li', { class: 'empty' }, l('No events yet. Press Advance or Play.', 'अभी कोई घटना नहीं। आगे बढ़ाएँ या चलाएँ दबाएँ।')));
}
function farmerCard(ctx) {
  const l = L(ctx), s = ctx.store.getState(), sn = LS.snap(s), bk = Object.values(s.lm.bookings).filter(b => b.farmerRef === LS.FARM).pop();
  const line = bk ? (bk.status === 'COLLECTED' ? l('Collected: ' + bk.bags + ' bags confirmed.', 'ली गई: ' + bk.bags + ' बोरियाँ पुष्ट।') : l('Booked: ' + bk.bags + ' bags waiting at the dealer.', 'बुक: ' + bk.bags + ' बोरियाँ विक्रेता के पास प्रतीक्षा में।'))
    : sn.freeBags > 0 ? l(sn.freeBags + ' bags can be booked at the local dealer now.', 'स्थानीय विक्रेता के पास अभी ' + sn.freeBags + ' बोरियाँ बुक हो सकती हैं।')
      : l('Nothing is on the dealer shelf yet. The farmer service says so, and does not promise stock.', 'विक्रेता की शेल्फ पर अभी कुछ नहीं। किसान सेवा यही बताती है, स्टॉक का वादा नहीं करती।');
  return h('p', { class: 'lv-farmer', id: 'lv-farmer', role: 'status' }, line);
}
function controls(ctx) {
  const l = L(ctx), done = S.i >= LS.STEPS.length, can = !done && !S.failed;
  return h('div', { class: 'row lv-ctl', role: 'group', 'aria-label': l('Replay controls', 'रीप्ले नियंत्रण') },
    S.playing ? h('button', { class: 'btn', id: 'live-pause', type: 'button', onclick: () => { stop(); ctx.render(); } }, l('Pause', 'रोकें')) : h('button', { class: 'btn', id: 'live-play', type: 'button', disabled: !can, onclick: () => play(ctx) }, l('Play', 'चलाएँ')),
    h('button', { class: 'btn sec', id: 'live-next', type: 'button', disabled: !can, onclick: () => { stop(); step(ctx); } }, l('Advance one step', 'एक चरण आगे')),
    h('button', { class: 'btn sec', id: 'live-replay', type: 'button', onclick: () => reset(ctx, true) }, l('Replay', 'फिर से चलाएँ')),
    h('button', { class: 'btn sec', id: 'live-reset', type: 'button', onclick: () => reset(ctx, false) }, l('Reset to start', 'शुरुआत पर रीसेट')),
    h('button', { class: 'btn sec', id: 'live-exit', type: 'button', onclick: () => exit(ctx) }, l('Exit and restore my scenario', 'बाहर निकलें और मेरा परिदृश्य लौटाएँ')));
}
function alerts(ctx, now) {
  const l = L(ctx), t = LS.transitions(S.results.filter(Boolean)), nm = i => (ctx.lang === 'hi' ? LS.STEPS[i].hi : LS.STEPS[i].en);
  return t.length ? h('ul', { id: 'lv-alerts' }, t.map(x => h('li', {}, ctx.t('risk.' + x.from) + ' → ' + ctx.t('risk.' + x.to) + ' · ' + nm(x.i))))
    : h('p', { class: 'empty', id: 'lv-alerts' }, l('Sikar DAP is at ' + ctx.t('risk.' + now.risk) + ' (' + now.coverDays + ' days). No change yet.', 'सीकर DAP ' + ctx.t('risk.' + now.risk) + ' पर है (' + now.coverDays + ' दिन)। अभी कोई बदलाव नहीं।'));
}

V.live = function (ctx) {
  const l = L(ctx), s = ctx.store.getState();
  const intro = h('section', { class: 'panel lv-intro', id: 'lv-intro' }, h('h2', {}, l('What this replay shows', 'यह रीप्ले क्या दिखाता है')),
    h('p', {}, l('One synthetic working chain on the real engine: a sales report arrives, the forecast rises, the risk class changes, a transfer is recommended, authorised, dispatched and received, then stock is authorised to a dealer, sent, received onto the shelf, booked by a farmer and collected.', 'असली इंजन पर एक काल्पनिक कार्य-श्रृंखला: बिक्री रिपोर्ट आती है, पूर्वानुमान बढ़ता है, जोखिम श्रेणी बदलती है, स्थानांतरण की अनुशंसा, स्वीकृति, प्रेषण और प्राप्ति होती है, फिर विक्रेता के लिए स्टॉक स्वीकृत होकर भेजा जाता है, शेल्फ पर पहुँचता है, किसान बुक करता है और ले लेता है।')),
    h('p', { class: 'hint' }, l('Approvals in this replay are scripted and simulated; the audit trail marks each one. Nothing is a live feed, a real decision or a real farmer.', 'इस रीप्ले की स्वीकृतियाँ स्क्रिप्टेड और सिमुलेटेड हैं; ऑडिट में हर एक चिह्नित है। कुछ भी लाइव फ़ीड, असली निर्णय या असली किसान नहीं है।')));
  if (!S.active) {
    return h('div', { class: 'live' }, intro, h('section', { class: 'panel', id: 'lv-start-p' },
      h('p', { class: 'hint ev-safe' }, l('Starting puts your own scenario aside safely and runs on a clean one. You can restore yours at any time. Nothing starts until you click.', 'शुरू करने पर आपका अपना परिदृश्य सुरक्षित रूप से अलग रखा जाता है और साफ़ परिदृश्य पर चलता है। आप कभी भी अपना लौटा सकते हैं। क्लिक करने तक कुछ शुरू नहीं होता।')),
      S.err ? h('p', { class: 'status bad', role: 'alert' }, l('Could not set your scenario aside (' + S.err + '). Nothing was changed.', 'आपका परिदृश्य अलग नहीं रखा जा सका (' + S.err + ')। कुछ नहीं बदला।')) : null,
      h('button', { class: 'btn', id: 'live-start', type: 'button', onclick: () => begin(ctx) }, l('Start the synthetic replay', 'काल्पनिक रीप्ले शुरू करें'))));
  }
  const last = S.results.filter(Boolean).pop(), done = S.i >= LS.STEPS.length, now = LS.snap(s), n = LS.STEPS.length;
  return h('div', { class: 'live', id: 'live-run' },
    h('p', { class: 'status warn lv-bar', id: 'lv-bar', role: 'status' }, h('strong', {}, l('Synthetic replay', 'काल्पनिक रीप्ले')), ' · ' + l('Simulated time ', 'सिमुलेटेड समय ') + fmtMin(s.simMin, ctx.lang) + ' · ' + l('step ', 'चरण ') + Math.min(S.i + (done ? 0 : 1), n) + '/' + n + (done ? ' · ' + l('complete', 'पूर्ण') : '')),
    h('div', { class: 'lv-prog', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(n), 'aria-valuenow': String(S.i), 'aria-label': l('Replay progress', 'रीप्ले प्रगति') }, h('span', { style: 'width:' + Math.round(100 * S.i / n) + '%' })),
    controls(ctx),
    S.failed ? h('p', { class: 'status bad', id: 'lv-failed', role: 'alert' }, l('The replay stopped at "' + S.failed.id + '": ' + S.failed.note + '. The engine refused the step; nothing was forced.', 'रीप्ले "' + S.failed.id + '" पर रुका: ' + S.failed.note + '। इंजन ने चरण अस्वीकार किया; कुछ ज़बरदस्ती नहीं हुआ।')) : null,
    h('div', { class: 'lv-grid' },
      panel(l('Steps', 'चरण'), timeline(ctx), { id: 'lv-steps-p' }),
      h('div', { class: 'lv-col' },
        panel(last ? l('What changed: ', 'क्या बदला: ') + (ctx.lang === 'hi' ? LS.STEPS[last.i].hi : LS.STEPS[last.i].en) : l('What changed', 'क्या बदला'), last ? changeTable(ctx, last) : h('p', { class: 'empty' }, l('Run a step to see real before and after values.', 'वास्तविक पहले और बाद के मान देखने के लिए चरण चलाएँ।')), { id: 'lv-change' }),
        panel(l('Alert transitions', 'अलर्ट बदलाव'), alerts(ctx, now), { id: 'lv-alert-p' }),
        panel(l('Recent events', 'हाल की घटनाएँ'), stream(ctx), { id: 'lv-stream-p' }),
        panel(l('What the farmer service shows now', 'किसान सेवा अभी क्या दिखाती है'), h('div', {}, farmerCard(ctx), h('p', { class: 'hint' }, l('Read from the same shared state, not a separate message.', 'उसी साझा स्थिति से पढ़ा गया, अलग संदेश नहीं।'))), { id: 'lv-farmer-p' }))),
    panel(l('Map', 'मानचित्र'), h('div', { class: 'mapslot compact', id: 'mapslot-cc' }), { id: 'lv-map', class: 'wide' }));
};
URV.live = { openDemo: ctx => ctx.goAny('live'), state: () => S, STEPS: LS.STEPS.length, stop };
})(typeof globalThis !== 'undefined' ? globalThis : this);
