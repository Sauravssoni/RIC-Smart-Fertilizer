/* Application shell: compact institutional header, global context bar, notification centre, task inbox, data freshness,
 * operational search and the workspace identity menu. Every number comes from the shared engine state via shell-data.js. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, D = URV.shellData, E = URV.engine, S = URV.seed, P = URV.parts;
const ui = { open: null, q: '', hi: 0, ctxOpen: false, wired: false };
const L = (ctx, en, hi) => (ctx.lang === 'hi' ? hi : en);
const CLS = { critical: 'bad', warn: 'warn', info: 'info' };
const TYPE = { district: ['District', 'जिला'], warehouse: ['Warehouse', 'गोदाम'], dealer: ['Dealer', 'विक्रेता'], farm: ['Farm (synthetic)', 'खेत (काल्पनिक)'], lot: ['Lot', 'लॉट'], plan: ['Transfer plan', 'स्थानांतरण योजना'], allocation: ['Dealer allocation', 'विक्रेता आवंटन'], booking: ['Booking', 'बुकिंग'], task: ['Task', 'कार्य'] };

function setOpen(ctx, k, focusBtn) { ui.open = k; ctx.render(); if (k) { const p = document.getElementById('pop-' + k), f = p && p.querySelector(k === 'search' ? null : 'button,a,select'); if (f) f.focus({ preventScroll: true }); } else if (focusBtn) { const b = document.getElementById(focusBtn); if (b) b.focus(); } }
function wire(ctx) {
  if (ui.wired) return; ui.wired = true;
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && ui.open) { const k = ui.open; ui.open = null; ctx.render(); const b = document.getElementById(k === 'search' ? 'op-search' : 'hb-' + k); if (b) b.focus(); }
    else if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && document.getElementById('op-search')) { e.preventDefault(); document.getElementById('op-search').focus(); }
  });
  document.addEventListener('click', e => { if (ui.open && !e.target.closest('.hb-wrap,.srch')) { ui.open = null; ctx.render(); } });
}

/* ---------- text builders ---------- */
function noteText(ctx, n) {
  const t = ctx.t;
  if (n.kind === 'anomaly') return [t('anom.' + n.anomaly.type), t('anom.' + n.anomaly.type + '.d', Object.assign({}, n.anomaly.params, { errors: n.anomaly.params && n.anomaly.params.errors ? n.anomaly.params.errors.join(', ') : '' }))];
  if (n.kind === 'risk') return [P.distName(ctx, n.districtId) + ' · ' + t('risk.' + n.risk), L(ctx, 'Stock cover ' + n.cover.toFixed(1) + ' days (target ' + E.CONST.TARGET_DAYS + ')', 'भंडार कवर ' + n.cover.toFixed(1) + ' दिन (लक्ष्य ' + E.CONST.TARGET_DAYS + ')')];
  if (n.kind === 'stale') return [P.srcName(ctx, n.row.sourceId) + ' · ' + t('kind.' + n.row.kind), t('fresh.STALE') + ' · ' + n.row.ageH + ' ' + t('unit.hShort')];
  const a = n.audit; return [P.auditText(ctx, a), t('outcome.' + a.outcome) + (a.reason && a.reason !== 'OK' ? ' · ' + t('reason.' + a.reason) : '')];
}
function go(ctx, route, sel) { ui.open = null; if (sel && Object.keys(sel).length) ctx.selectMany(sel); ctx.goAny(route); }

/* ---------- popover plumbing ---------- */
function popBtn(ctx, k, label, face, panel) {
  const open = ui.open === k;
  return h('div', { class: 'hb-wrap' }, h('button', { class: 'hb' + (open ? ' on' : ''), id: 'hb-' + k, type: 'button', 'aria-expanded': String(open), 'aria-controls': 'pop-' + k, 'aria-haspopup': 'dialog', title: label, 'aria-label': label, onclick: () => setOpen(ctx, open ? null : k, 'hb-' + k) }, face),
    open ? h('div', { class: 'pop', id: 'pop-' + k, role: 'dialog', 'aria-label': label }, panel()) : null);
}
const count = n => h('span', { class: 'hb-n', 'aria-hidden': 'true' }, n > 99 ? '99+' : String(n));

/* ---------- notification centre ---------- */
function notifPanel(ctx, prefs, saveSeen) {
  const st = ctx.state(), n = D.notifications(st, { events: 12, anomalyOk: ctx.inScopeAnomaly, districtOk: ctx.inScopeDistrict }), li = x => { const [a, b] = noteText(ctx, x);
    return h('li', { class: 'nt sev-' + x.severity, 'data-kind': x.kind }, h('button', { class: 'nt-b', type: 'button', onclick: () => go(ctx, x.route, x.districtId ? { district: x.districtId } : null) }, h('span', { class: 'dot ' + CLS[x.severity] }), h('span', { class: 'nt-t' }, h('strong', {}, a), h('small', {}, b)), h('time', {}, U.fmtMin(x.atMin, ctx.lang)))); };
  return h('div', { class: 'pop-in' }, h('div', { class: 'pop-h' }, h('strong', {}, L(ctx, 'Notifications', 'सूचनाएँ')), h('button', { class: 'link', id: 'nt-read', type: 'button', onclick: () => { saveSeen(); ctx.render(); } }, L(ctx, 'Mark all read', 'सभी पढ़ी हुई करें'))),
    h('h3', { class: 'pop-s' }, L(ctx, 'Needs attention now', 'अभी ध्यान चाहिए')), h('ul', { class: 'nts', id: 'nt-alerts' }, n.alerts.length ? n.alerts.slice(0, 6).map(li) : h('li', { class: 'empty' }, L(ctx, 'Nothing needs attention.', 'अभी कुछ लंबित नहीं।'))),
    h('h3', { class: 'pop-s' }, L(ctx, 'Recent activity', 'हाल की गतिविधि')), h('ul', { class: 'nts', id: 'nt-events' }, n.events.length ? n.events.slice(0, 8).map(li) : h('li', { class: 'empty' }, L(ctx, 'No activity yet. Actions and incoming data appear here.', 'अभी कोई गतिविधि नहीं। कार्रवाई और आने वाला डेटा यहाँ दिखेगा।'))));
}
/* ---------- task inbox ---------- */
function tasksPanel(ctx) {
  const st = ctx.state(), tasks = D.taskInbox(st, ctx.role).filter(ctx.inScope), t = ctx.t;
  return h('div', { class: 'pop-in' }, h('div', { class: 'pop-h' }, h('strong', {}, L(ctx, 'Task inbox', 'कार्य इनबॉक्स')), h('small', {}, ctx.role === 'all' ? L(ctx, 'Evaluator: all open tasks, view only', 'मूल्यांकनकर्ता: सभी खुले कार्य, केवल देखना') : t('role.' + ctx.role))),
    h('ul', { class: 'nts', id: 'tk-list' }, tasks.length ? tasks.slice(0, 7).map(x => h('li', { class: 'nt', 'data-task': x.id }, h('button', { class: 'nt-b', type: 'button', onclick: () => go(ctx, x.route, x.districtId ? { district: x.districtId } : null) }, h('span', { class: 'dot info' }), h('span', { class: 'nt-t' }, h('strong', {}, t('task.' + x.type)), h('small', {}, [x.districtId ? P.distName(ctx, x.districtId) : null, x.grade, x.id].filter(Boolean).join(' · '))), h('time', {}, U.fmtMin(x.createdMin, ctx.lang))))) : h('li', { class: 'empty' }, t('empty.tasks'))),
    h('button', { class: 'btn sec', id: 'tk-all', type: 'button', onclick: () => go(ctx, 'inbox') }, L(ctx, 'Open the full inbox', 'पूरा इनबॉक्स खोलें')));
}
/* ---------- freshness ---------- */
function freshPanel(ctx) {
  const f = D.freshnessSummary(ctx.state());
  return h('div', { class: 'pop-in' }, h('div', { class: 'pop-h' }, h('strong', {}, L(ctx, 'Data freshness', 'डेटा की ताज़गी'))), h('p', { class: 'hint' }, L(ctx, f.fresh + ' of ' + f.total + ' feeds are inside their agreed freshness window. Ages are in simulated time.', f.total + ' में से ' + f.fresh + ' फ़ीड तय समय-सीमा के भीतर हैं। आयु सिम्युलेटेड समय में है।')),
    P.freshnessStrip(ctx), h('button', { class: 'btn sec', type: 'button', onclick: () => go(ctx, 'sources') }, L(ctx, 'Open sources and events', 'स्रोत और घटनाएँ खोलें')));
}
function freshFace(ctx) {
  const f = D.freshnessSummary(ctx.state()), cls = f.worst === 'FRESH' ? 'ok' : f.worst === 'STALE' ? 'bad' : 'warn';
  return [h('span', { class: 'dot ' + cls }), h('span', { class: 'hb-l' }, L(ctx, 'Data ' + f.fresh + '/' + f.total, 'डेटा ' + f.fresh + '/' + f.total))];
}

/* ---------- operational search ---------- */
/** Search results for the current seat: a bound officer finds only records inside the assigned jurisdiction. */
function findFor(ctx, q, n) {
  const off = ctx.officer, rows = D.search(ctx.state(), q, off ? 60 : n); if (!off) return rows;
  const j = off.juris, ok = r => { const d = r.sel && r.sel.district; if (j.district && d && d !== j.district) return false; if (j.dealer && r.type === 'dealer' && r.id !== j.dealer) return false; if (j.farm && r.type === 'farm' && r.id !== j.farm) return false; return true; };
  return rows.filter(ok).slice(0, n);
}
function searchBox(ctx) {
  const results = findFor(ctx, ui.q, 8), open = ui.open === 'search' && ui.q.trim().length >= 2, pick = r => { ui.q = ''; ui.hi = 0; go(ctx, r.route, r.sel); };
  const input = h('input', { id: 'op-search', type: 'search', autocomplete: 'off', role: 'combobox', 'aria-expanded': String(open), 'aria-controls': 'op-results', 'aria-autocomplete': 'list', 'aria-label': L(ctx, 'Search districts, farms, lots, plans, dealers', 'जिला, खेत, लॉट, योजना, विक्रेता खोजें'), placeholder: L(ctx, 'Search district, farm, lot, plan…  ( / )', 'जिला, खेत, लॉट, योजना खोजें…  ( / )'), value: ui.q,
    oninput: e => { ui.q = e.target.value; ui.hi = 0; ui.open = 'search'; ctx.render(); },
    onfocus: () => { if (ui.q.trim().length >= 2 && ui.open !== 'search') { ui.open = 'search'; ctx.render(); } },
    onkeydown: e => { const r = findFor(ctx, ui.q, 8);
      if (e.key === 'ArrowDown' && r.length) { e.preventDefault(); ui.hi = (ui.hi + 1) % r.length; ctx.render(); } else if (e.key === 'ArrowUp' && r.length) { e.preventDefault(); ui.hi = (ui.hi + r.length - 1) % r.length; ctx.render(); } else if (e.key === 'Enter' && r[ui.hi]) { e.preventDefault(); pick(r[ui.hi]); } } });
  return h('div', { class: 'srch' }, h('span', { class: 'srch-i', 'aria-hidden': 'true' }, '⌕'), input,
    open ? h('ul', { class: 'srch-r', id: 'op-results', role: 'listbox' }, results.length ? results.map((r, i) => h('li', { role: 'option', 'aria-selected': String(i === ui.hi), class: i === ui.hi ? 'on' : '', 'data-type': r.type, 'data-id': r.id }, h('button', { type: 'button', tabindex: '-1', onmousedown: e => e.preventDefault(), onclick: () => pick(r) }, h('span', { class: 'srch-t' }, L(ctx, TYPE[r.type][0], TYPE[r.type][1])), h('strong', {}, ctx.lang === 'hi' && r.hi ? r.hi : r.label), h('small', {}, r.id + (r.sub && r.sub !== r.id ? ' · ' + r.sub : ''))))) : h('li', { class: 'empty', role: 'option', 'aria-selected': 'false' }, L(ctx, 'No match. Try a district, CASE-…, LOT-… or PLN-… code.', 'कोई परिणाम नहीं। जिला, CASE-…, LOT-… या PLN-… कोड आज़माएँ।'))) : null);
}

/* ---------- identity ---------- */
function identity(ctx, a) {
  const T = URV.ssoData, p = T.byRole(ctx.role), sess = a.session, hi = ctx.lang === 'hi', off = ctx.officer, name = off ? off.name[hi ? 1 : 0] : (p ? (hi ? p.hi : p.en) : ctx.role);
  const panel = () => h('div', { class: 'pop-in' }, h('div', { class: 'pop-h' }, h('strong', {}, L(ctx, 'Workspace identity', 'कार्यक्षेत्र पहचान'))),
    h('p', { class: 'id-n' }, h('strong', {}, name), h('span', { class: 'badge warn' }, L(ctx, 'Simulated session', 'सिमुलेटेड सत्र'))), off ? h('div', { class: 'id-off' }, h('p', { class: 'hint' }, off.desig[hi ? 1 : 0]), h('p', { class: 'hint' }, off.unit[hi ? 1 : 0]), h('p', { class: 'id-j' }, h('strong', {}, L(ctx, 'Jurisdiction: ', 'अधिकार-क्षेत्र: ')), off.juris.label[hi ? 1 : 0]), h('p', { class: 'hint' }, L(ctx, 'Fictional seat ' + off.ref + '. No real person or office is implied.', 'काल्पनिक सीट ' + off.ref + '। किसी वास्तविक व्यक्ति या कार्यालय का संकेत नहीं।'))) : p ? h('p', { class: 'hint' }, hi ? p.scope[1] : p.scope[0]) : null,
    h('p', { class: 'hint' }, sess ? L(ctx, 'Demonstration persona saved in this browser only. No sign-in happened and no server is involved.', 'प्रदर्शन-पात्र केवल इस ब्राउज़र में सहेजा है। कोई साइन-इन नहीं हुआ और कोई सर्वर शामिल नहीं।') : L(ctx, 'You are viewing without a persona. Pick one in the RajSSO sandbox to work as a role.', 'आप बिना पात्र के देख रहे हैं। किसी भूमिका में काम करने के लिए RajSSO सैंडबॉक्स में पात्र चुनें।')),
    h('div', { class: 'id-act' }, h('button', { class: 'btn', id: 'id-switch', type: 'button', onclick: () => go(ctx, 'access') }, off ? L(ctx, 'Switch officer', 'अधिकारी बदलें') : L(ctx, 'Switch persona', 'पात्र बदलें')),
      sess ? h('button', { class: 'btn sec', id: 'id-exit', type: 'button', onclick: () => { ui.open = null; a.exit(); } }, L(ctx, 'Exit session', 'सत्र समाप्त करें')) : (a.last ? h('button', { class: 'btn sec', id: 'id-restore', type: 'button', onclick: () => { ui.open = null; a.restore(); } }, L(ctx, 'Restore last persona', 'पिछला पात्र बहाल करें')) : null),
      h('button', { class: 'btn sec', id: 'id-reset', type: 'button', onclick: () => { ui.open = null; ctx.confirmReset(); } }, L(ctx, 'Reset scenario', 'परिदृश्य रीसेट करें'))),
    h('h3', { class: 'pop-s' }, L(ctx, 'Display', 'प्रदर्शन')), prefsRow(ctx, a));
  return popBtn(ctx, 'id', L(ctx, 'Workspace identity and settings', 'कार्यक्षेत्र पहचान और सेटिंग'), [h('span', { class: 'hb-av', 'aria-hidden': 'true' }, name.slice(0, 1)), h('span', { class: 'hb-l hb-id' }, h('strong', {}, name), h('small', {}, sess ? L(ctx, 'Simulated session', 'सिमुलेटेड सत्र') : L(ctx, 'No persona', 'कोई पात्र नहीं')))], panel);
}
function prefsRow(ctx, a) {
  const p = a.prefs(), seg = (key, opts) => h('div', { class: 'seg', role: 'group' }, opts.map(([v, en, hi]) => h('button', { class: 'seg-b', type: 'button', 'data-pref': key + ':' + v, 'aria-pressed': String(p[key] === v), onclick: () => a.setPref(key, v) }, L(ctx, en, hi))));
  return h('div', { class: 'prefs' }, h('div', { class: 'field' }, h('label', {}, L(ctx, 'Text size', 'अक्षर का आकार')), seg('textSize', [['normal', 'Normal', 'सामान्य'], ['large', 'Large', 'बड़ा']])), h('div', { class: 'field' }, h('label', {}, L(ctx, 'Density', 'घनत्व')), seg('density', [['comfortable', 'Comfortable', 'खुला'], ['compact', 'Compact', 'सघन']])),
    h('p', { class: 'hint' }, L(ctx, 'Your context (fertilizer, district, crop) and these settings are remembered in this browser.', 'आपका संदर्भ (उर्वरक, जिला, फसल) और ये सेटिंग इस ब्राउज़र में याद रखी जाती हैं।')));
}

/* ---------- global context bar ---------- */
function contextBar(ctx, a) {
  const t = ctx.t, st = ctx.state(), f = ctx.filters, hi = ctx.lang === 'hi', pr = a.prefs(), wide = !(g.matchMedia && g.matchMedia('(max-width:768px)').matches);
  const dName = f.district === 'ALL' ? t('filters.allDistricts') : (hi ? st.districts[f.district].hi : st.districts[f.district].name), cropName = pr.crop === 'ALL' ? L(ctx, 'All crops', 'सभी फसलें') : (hi ? (S.CROPS.find(c => c[0] === pr.crop) || [0, pr.crop])[1] : pr.crop);
  const season = hi ? 'रबी 2026-27' : 'Rabi 2026-27', summary = [f.grade, dName, cropName, season].join(' · ');
  return h('details', { class: 'ctxbar', id: 'ctxbar', open: wide || ui.ctxOpen ? true : null, ontoggle: e => { if (!wide) ui.ctxOpen = e.target.open; } },
    h('summary', {}, h('span', { class: 'ctx-k' }, L(ctx, 'Context', 'संदर्भ')), h('span', { class: 'ctx-v', id: 'ctx-summary' }, summary)),
    h('div', { class: 'ctx-f', role: 'group', 'aria-label': t('filters.aria') },
      U.field(t('filters.grade'), U.select('f-grade', S.GRADES.map(x => [x, x]), f.grade, v => ctx.setFilter('grade', v))),
      ctx.officer && ctx.officer.juris.district ? U.field(t('filters.district'), h('span', { class: 'ctx-lock', id: 'f-district-lock', title: L(ctx, 'Fixed by your assigned jurisdiction', 'आपके निर्धारित अधिकार-क्षेत्र द्वारा तय') }, '🔒 ' + dName)) : U.field(t('filters.district'), U.select('f-district', [['ALL', t('filters.allDistricts')]].concat(Object.values(st.districts).map(d => [d.id, hi ? d.hi : d.name])), f.district, v => ctx.setFilter('district', v))),
      U.field(L(ctx, 'Crop', 'फसल'), U.select('f-crop', [['ALL', L(ctx, 'All crops', 'सभी फसलें')]].concat(S.CROPS.map(c => [c[0], hi ? c[1] : c[0]])), pr.crop, v => ctx.setFilter('crop', v))),
      U.field(L(ctx, 'Season', 'मौसम'), U.select('f-season', [[D.SEASONS[0], season]], pr.season, v => ctx.setFilter('season', v))),
      U.field(t('filters.week'), U.select('f-week', [1, 2, 3, 4].map(w => [w, U.weekLabel(w, ctx.lang)]), f.week, v => ctx.setFilter('week', +v)))));
}

/* ---------- header ---------- */
function header(ctx, a, parts) {
  const st = ctx.state(), unread = D.unreadCount(st, a.prefs().seenAudit), nTasks = D.taskInbox(st, ctx.role).filter(ctx.inScope).length, n = D.notifications(st, { events: 1, anomalyOk: ctx.inScopeAnomaly, districtOk: ctx.inScopeDistrict });
  const crit = n.alerts.filter(x => x.severity === 'critical').length;
  return h('header', { class: 'apphdr top', role: 'banner' }, h('div', { class: 'ah-row ah-1' }, parts.brand, parts.mode, h('div', { class: 'ah-end' }, parts.lang)),
    h('div', { class: 'ah-row ah-2' }, searchBox(ctx), h('div', { class: 'hdr-tools' },
      popBtn(ctx, 'fresh', L(ctx, 'Data freshness', 'डेटा की ताज़गी'), freshFace(ctx), () => freshPanel(ctx)),
      popBtn(ctx, 'notif', L(ctx, 'Notifications', 'सूचनाएँ') + (unread ? ' (' + unread + ')' : ''), [h('span', { class: 'hb-ic', 'aria-hidden': 'true' }, '🔔'), unread ? count(unread) : (crit ? h('span', { class: 'hb-dot' }) : null)], () => notifPanel(ctx, a.prefs(), a.markSeen)),
      popBtn(ctx, 'tasks', L(ctx, 'Task inbox', 'कार्य इनबॉक्स') + ' (' + nTasks + ')', [h('span', { class: 'hb-ic', 'aria-hidden': 'true' }, '☑'), h('span', { class: 'hb-l' }, L(ctx, 'Tasks', 'कार्य')), nTasks ? count(nTasks) : null], () => tasksPanel(ctx)),
      h('span', { class: 'clock', id: 'simClock', title: ctx.t('sim.clock.title') }, ctx.t('sim.clock', { now: U.fmtMin(st.simMin, ctx.lang) })),
      parts.role, identity(ctx, a))));
}
g.URV.shell = { header, contextBar, wire, ui };
})(typeof globalThis !== 'undefined' ? globalThis : this);
