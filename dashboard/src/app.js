/* Application shell: routing, role preview, language, filters, shared actions, rendering. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, E = URV.engine, SC = URV.scenarios, I = URV.i18n, M = URV.map, H = URV.hash, S = URV.seed, SD = URV.shellData, SSO = URV.sso, SSOD = URV.ssoData, SH = URV.shell, OFF = URV.officers;
const ROUTES = ['command', 'graph', 'rails', 'activity', 'inbox', 'sources', 'map', 'stock', 'models', 'pilot', 'assurance', 'farmer', 'twin', 'home', 'story', 'access', 'live'];
/* Three experiences in one application. Evaluator: full-screen, no operations shell (home, story). Operations centre: the working
 * application. Technical evidence: architecture, integrations, models, assurance. The routes themselves are unchanged. */
const STAGE = ['home', 'story'], FULL = STAGE, GATEWAY = ['access'], EVIDENCE = ['rails', 'sources', 'models', 'pilot', 'assurance', 'graph'];
const modeOf = r => (r === 'access' ? 'ops' : STAGE.includes(r) ? 'eval' : EVIDENCE.includes(r) ? 'evidence' : 'ops');
const GROUPS = {
  ops: [['State intelligence', 'राज्य स्तरीय बुद्धिमत्ता', ['command', 'map']], ['Farm and nutrient intelligence', 'खेत एवं पोषक बुद्धिमत्ता', ['twin', 'graph']], ['Supply and distribution', 'आपूर्ति एवं वितरण', ['stock', 'inbox', 'activity', 'live']],
    ['Stakeholder services', 'हितधारक सेवाएँ', ['work', 'farmer', 'access']], ['Integration and assurance', 'एकीकरण एवं आश्वासन', ['rails', 'sources', 'assurance']]],
  evidence: [['Architecture and integration', 'वास्तुकला एवं एकीकरण', ['rails', 'sources']], ['Models and science', 'मॉडल एवं विज्ञान', ['models', 'graph']], ['Pilot and governance', 'पायलट एवं शासन', ['pilot', 'assurance']]],
};
const NAV = { all: ['work', ...ROUTES], state: ['work', ...ROUTES.filter(r => r !== 'farmer')], district: ['work', 'command', 'graph', 'rails', 'activity', 'inbox', 'sources', 'map', 'stock'], warehouse: ['work', 'activity', 'inbox', 'stock', 'map'], dealer: ['work', 'activity', 'inbox', 'stock', 'map'], qc: ['work', 'activity', 'inbox', 'stock', 'sources', 'map'], research: ['work', 'graph', 'rails', 'models', 'map'], farmer: ['farmer'] };
for (const k of Object.keys(NAV)) NAV[k] = [...new Set([...NAV[k], 'twin', 'home', 'story', 'access', 'live'])];
const HOME = { all: 'command', state: 'work', district: 'work', warehouse: 'work', dealer: 'work', qc: 'work', research: 'work', farmer: 'farmer' };
const ls = (() => { try { g.localStorage.setItem('urvara.t', '1'); g.localStorage.removeItem('urvara.t'); return g.localStorage; } catch (e) { return null; } })();
const ss = (() => { try { return g.sessionStorage; } catch (e) { return null; } })();
const store = URV.store.create();

const prefs = SD.loadPrefs(ls), sess0 = SSO && SSO.get();
const ui = { role: (ss && ss.getItem('urvara.slic.role')) || (sess0 && sess0.role) || 'all', lang: (ls && ls.getItem('urvara.slic.lang')) || null, route: 'home', filters: { grade: prefs.grade, district: prefs.district, week: prefs.week, crop: prefs.crop, season: prefs.season }, sel: {}, routeCache: {}, navOpen: new Set(), navClosed: new Set(), legacyResult: null, testReport: null, build: null };
if (!ROUTES.length || !NAV[ui.role]) ui.role = 'all';
try { Object.assign(ui.sel, JSON.parse((ss && ss.getItem('urvara.slic.sel')) || '{}')); } catch (e) { /* ignore */ }
const langNow = () => ui.lang || 'hi';
const persist = () => { if (prefs.remember) SD.savePrefs(ls, Object.assign({}, prefs, { grade: ui.filters.grade, district: ui.filters.district, week: ui.filters.week, crop: ui.filters.crop, season: ui.filters.season })); };
const saveSel = () => { try { ss && ss.setItem('urvara.slic.sel', JSON.stringify(ui.sel)); } catch (e) { /* ignore */ } };

function parseHash() {
  const m = (g.location.hash || '').replace(/^#\/?/, '').split('?'), route = m[0] || '', q = new URLSearchParams(m[1] || '');
  ui.route = route || (ui.role === 'all' ? 'home' : HOME[ui.role]);
  if (q.get('g') && S.GRADES.includes(q.get('g'))) ui.filters.grade = q.get('g'); if (q.get('d')) ui.filters.district = q.get('d'); if (q.get('w') && [1, 2, 3, 4].includes(+q.get('w'))) ui.filters.week = +q.get('w');
  if (!NAV[ui.role].includes(ui.route)) ui.route = HOME[ui.role];
}
function writeHash() { const q = new URLSearchParams({ g: ui.filters.grade, d: ui.filters.district, w: ui.filters.week }); const nh = '#/' + ui.route + '?' + q; if (g.location.hash !== nh) g.history.replaceState(null, '', nh); }

function toast(msg, cls) { const el = document.getElementById('toast'); el.textContent = msg; el.className = 'toast show ' + (cls || ''); clearTimeout(toast.tm); toast.tm = setTimeout(() => { el.className = 'toast'; }, 6000); }
function confirmDialog(message, okLabel, cancelLabel) {
  return new Promise(res => {
    if (typeof HTMLDialogElement === 'undefined') return res(g.confirm(message));
    const dlg = h('dialog', { class: 'dlg', id: 'confirmDlg', 'aria-labelledby': 'dlgmsg' }, h('form', { method: 'dialog' }, h('p', { id: 'dlgmsg' }, message), h('div', { class: 'row' }, h('button', { class: 'btn danger', value: 'ok', id: 'dlgOk' }, okLabel), h('button', { class: 'btn sec', value: 'cancel', id: 'dlgCancel' }, cancelLabel))));
    dlg.addEventListener('close', () => { const ok = dlg.returnValue === 'ok'; dlg.remove(); res(ok); }); document.body.appendChild(dlg); dlg.showModal();
  });
}

const workMode = () => !!(SSO && SSO.get()) && OFF.isWorkSeat(ui.role);
/** True when the seat is bound to a district other than `d` (the request is outside its jurisdiction). */
const bound = d => { if (!workMode()) return false; const j = OFF.officerOf(ui.role).juris; return !!(j.district && d !== j.district); };
/** A bound seat always looks at its own district, shop and holding. */
function applyJurisdiction() {
  if (!workMode()) return; const j = OFF.officerOf(ui.role).juris;
  if (j.district) { ui.filters.district = j.district; if (ui.sel.district !== j.district) { ui.sel.district = j.district; ui.sel.node = null; ui.sel.block = null; ui.sel.caseId = null; } }
  if (j.farm) ui.sel.caseId = j.farm; if (j.dealer) ui.sel.node = j.dealer; saveSel();
}
const ctx = {
  store, role: 'all', lang: 'en', filters: ui.filters, sel: ui.sel, routeCache: ui.routeCache,
  t: (k, v) => I.t(langNow(), k, v), state: () => store.getState(), render: () => render(),
  get legacyResult() { return ui.legacyResult; }, get testReport() { return ui.testReport; },
  i18nParity: () => I.parity().ok,
  /** The fictional officer seat of an active RajSSO sandbox session (null for anonymous visitors and the read-only evaluator). */
  get officer() { return workMode() ? OFF.officerOf(ui.role) : null; },
  inScope(task) { return !workMode() || OFF.taskInScope(ui.role, store.getState(), task); },
  /** Is this task mine? Owner (with the depot-count rule) and, in work mode, inside the seat's jurisdiction. */
  owns(task) { return (ui.role === 'all' || OFF.ownsTask(ui.role, store.getState(), task)) && ctx.inScope(task); },
  inScopeDistrict(d) { return !bound(d); },
  inScopeAnomaly(a) { return !workMode() || OFF.anomalyInScope(ui.role, store.getState(), a); },
  /** May the current role (and, in work mode, the seat) perform this action on these parameters? The same test act() applies, so a control never invites a refused action. */
  can(action, params) { const d = URV.engine.ACTIONS[action]; return !!d && d.roles.includes(ui.role) && (!workMode() || OFF.scopeCheck(ui.role, store.getState(), action, params).ok); },
  act(action, params) {
    const sc = workMode() ? OFF.scopeCheck(ui.role, store.getState(), action, params) : null;
    if (sc && !sc.ok) { ui.denied = { action, why: sc.why, target: sc.target }; const jl = OFF.officerOf(ui.role).juris.label; toast(sc.why === 'NOT_FOR_SEAT' ? LL('This seat does not perform that action. Nothing was changed.', 'यह सीट वह कार्रवाई नहीं करती। कुछ नहीं बदला।') : LL('Outside your assigned jurisdiction (' + jl[0] + '). Nothing was changed.', 'आपके निर्धारित अधिकार-क्षेत्र (' + jl[1] + ') से बाहर। कुछ नहीं बदला।'), 'bad'); return null; }
    const before = store.getState().audit.length; store.dispatch({ type: 'ACTION', role: ui.role, action, params: params || {} });
    const rows = store.getState().audit.slice(before), a = rows[rows.length - 1]; if (!a) return null;
    toast(ctx.t('toast.action', { a: ctx.t('act.' + action), o: ctx.t('outcome.' + a.outcome), r: a.reason && a.reason !== 'OK' ? ctx.t('reason.' + a.reason) : '' }), a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED' ? 'ok' : 'bad'); return a;
  },
  actAs(role, action, params) {
    const before = store.getState().audit.length; store.dispatch({ type: 'ACTION', role, action, params: params || {}, scripted: true });
    const a = store.getState().audit.slice(before).pop(); if (!a) return null;
    toast(ctx.t('toast.action', { a: ctx.t('act.' + action), o: ctx.t('outcome.' + a.outcome), r: a.reason && a.reason !== 'OK' ? ctx.t('reason.' + a.reason) : '' }) + ' (' + ctx.t('gd.scripted') + ')', a.outcome === 'ACCEPTED' || a.outcome === 'QUEUED' ? 'ok' : 'bad'); return a;
  },
  runScenario(id) { const before = store.getState().envelopes.length; SC.play(store, id); const st = store.getState(), n = st.envelopes.slice(before); toast(ctx.t('toast.scenario', { s: ctx.t('sc.' + id + '.title'), a: n.filter(e => e.status === 'ACCEPTED').length, q: n.filter(e => e.status === 'QUARANTINED').length, d: n.filter(e => e.status === 'DUPLICATE_SUPPRESSED').length }), 'ok'); },
  advance(m) { store.dispatch({ type: 'CLOCK', minutes: m, role: 'all' }); toast(ctx.t('toast.clock', { m }), 'ok'); },
  runScripted() { const r = SC.playScripted(store); toast(ctx.t(r.ok ? 'toast.scripted.ok' : 'toast.scripted.fail', { p: r.planId || '—' }), r.ok ? 'ok' : 'bad'); },
  injectEnvelope(sourceId, kind, payload, ageMin) {
    const st = store.getState(), n = st.envelopes.filter(e => e.replay === 'manual').length + 1, env = URV.adapters.makeEnvelope({ id: 'ENV-MANUAL-' + String(n).padStart(3, '0'), sourceId, kind, payload, asOfMin: st.simMin - ageMin, replay: 'manual' });
    store.dispatch({ type: 'ENVELOPE', envelope: env }); return store.getState().envelopes.slice(-1)[0];
  },
  select(k, v) { if (k === 'district' && v && bound(v)) return; ui.sel[k] = v; if (k === 'district' && v) { ui.sel.node = null; const c = store.getState().cases[ui.sel.caseId]; if (!c || c.districtId !== v) { ui.sel.caseId = null; ui.sel.block = null; } } saveSel(); render(); },
  selectMany(o) { if (o.district && bound(o.district)) return; Object.assign(ui.sel, o); if (o.district && !o.node) ui.sel.node = null; saveSel(); render(); },
  clearSel() { ui.sel.district = null; ui.sel.block = null; ui.sel.caseId = null; ui.sel.node = null; saveSel(); render(); },
  setFilter(k, v) {
    if (k === 'district' && v !== 'ALL' && bound(v)) return;
    ui.filters[k] = v; if (k === 'grade' || k === 'district' || k === 'week') writeHash();
    if (k === 'district' && v !== 'ALL') { ui.sel.district = v; ui.sel.node = null; const c = store.getState().cases[ui.sel.caseId]; if (!c || c.districtId !== v) { ui.sel.caseId = null; ui.sel.block = null; } saveSel(); }
    persist(); render();
  },
  prefs: () => prefs,
  setPref(k, v) { Object.assign(prefs, SD.sanitise(Object.assign({}, prefs, { [k]: v }))); persist(); render(); },
  markSeen() { prefs.seenAudit = SD.latestAuditN(store.getState()); persist(); },
  /** Demonstration personas (RajSSO sandbox). No authentication: a persona is a remembered role choice that opens that role's workspace. */
  startPersona(role) { const p = SSOD.byRole(role); if (!p) return null; SSO.start(role); ui.role = role; ss && ss.setItem('urvara.slic.role', role); ui.route = p.home; applyJurisdiction(); writeHash(); render(true); return p; },
  exitPersona() { SSO.exit(); ui.role = 'all'; ss && ss.setItem('urvara.slic.role', 'all'); ui.route = 'command'; writeHash(); render(true); },
  restorePersona() { const r = SSO.last(); return r ? ctx.startPersona(r) : null; },
  get persona() { return SSO.get(); },
  nav(route) { if (!NAV[ui.role].includes(route)) return; ui.route = route; writeHash(); render(true); },
  /** Open a route from a cross-link. If the previewed role cannot see it, the preview moves to the all-access role (visible in the header). */
  goAny(route) { if (!NAV[ui.role].includes(route)) { ui.role = 'all'; ss && ss.setItem('urvara.slic.role', 'all'); } ui.route = route; writeHash(); render(true); },
  setRole(r) { if (!NAV[r]) return; const prev = ui.role, atHome = ui.route === HOME[prev]; ui.role = r; SSO.follow(r); ss && ss.setItem('urvara.slic.role', r); if (atHome || !NAV[r].includes(ui.route)) ui.route = HOME[r]; writeHash(); render(true); },
  setLang(l) { ui.lang = l; ls && ls.setItem('urvara.slic.lang', l); render(); },
  downloadShaFile() { const x = ui.lastExport; if (x) U.download(x.name.replace(/\.json$/, '.sha256'), x.sha + '  ' + x.name + '\n', 'text/plain'); },
  get lastExport() { return ui.lastExport; },
  runLegacy() { ui.legacyResult = URV.legacy.selfTest(); render(); },
  exportAudit() {
    const ev = store.getEvents(), chain = H.buildChain(ev), body = { kind: 'RAJ-URVARA-AUDIT-EXPORT', schema: 1, synthetic: true, seedId: S.SEED_ID, build: ui.build || { commit: 'unstamped' }, disclaimers: ['SYNTHETIC SIMULATION', 'SHA-256 is a LOCAL INTEGRITY SNAPSHOT, not a signature or trusted timestamp'], eventCount: ev.length, headHash: chain.length ? chain[chain.length - 1].digest : H.GENESIS, chain, events: ev }, sha = H.sha256(H.canonical(body));
    U.download('urvara-audit-' + sha.slice(0, 12) + '.json', JSON.stringify({ body, sha256: sha }, null, 1)); ui.lastExport = { name: 'urvara-audit-' + sha.slice(0, 12) + '.json', sha }; render(); toast(ctx.t('toast.exported', { sha: sha.slice(0, 16) }), 'ok'); return sha;
  },
  exportWitness(planId) {
    const w = E.buildWitness(store.getState(), store.getEvents(), planId, ui.build), name = 'urvara-witness-' + planId + '-' + w.sha256.slice(0, 12) + '.json';
    U.download(name, JSON.stringify(w, null, 1)); ui.lastExport = { name, sha: w.sha256 }; render(); toast(ctx.t('toast.exported', { sha: w.sha256.slice(0, 16) }), 'ok'); return w.sha256;
  },
  async confirmReset() { if (await confirmDialog(ctx.t('asr.reset.confirm'), ctx.t('asr.reset.ok'), ctx.t('asr.reset.cancel'))) { store.archiveAndReset(); ui.sel = ctx.sel; toast(ctx.t('toast.reset'), 'ok'); } },
};
Object.defineProperty(ctx, 'role', { get: () => ui.role }); Object.defineProperty(ctx, 'route', { get: () => ui.route }); Object.defineProperty(ctx, 'lang', { get: langNow });

function banner() {
  const t = ctx.t, items = [h('p', { class: 'synth', id: 'synthBanner' }, h('strong', {}, t('banner.synthetic')), ' ', t('banner.preview'), ' ', t('banner.notconnected'))];
  const sb = URV.evalUI && URV.evalUI.sessionBar(ctx); if (sb) items.push(sb);
  const pl = URV.story && URV.story.pill(ctx); if (pl) items.push(pl);
  if (store.mode === 'memory') items.push(h('p', { class: 'status warn', id: 'memBanner', role: 'alert' }, t('banner.memory', { e: store.writeError || '—' })));
  if (store.mode === 'blocked') items.push(h('div', { class: 'status bad', id: 'blockedBanner', role: 'alert' }, h('p', {}, t('banner.blocked', { n: store.incompatible.count, s: String(store.incompatible.schema) })),
    h('div', { class: 'row' }, h('button', { class: 'btn sec', onclick: () => { try { U.download('urvara-old-sandbox.json', g.localStorage.getItem(URV.store.KEY) || ''); } catch (e) { /* ignore */ } } }, t('banner.blocked.export')), h('button', { class: 'btn danger', onclick: async () => { if (await confirmDialog(t('asr.reset.confirm'), t('asr.reset.ok'), t('asr.reset.cancel'))) { store.archiveAndReset(); } } }, t('banner.blocked.reset')))));
  return items;
}
const LL = (en, hi) => (langNow() === 'hi' ? hi : en);
const MODES = [['eval', 'Evaluator experience', 'मूल्यांकन अनुभव', () => 'home'], ['ops', 'Operations centre', 'संचालन केंद्र', () => HOME[ui.role] === 'farmer' ? 'farmer' : (HOME[ui.role] === 'work' ? 'work' : 'command')], ['evidence', 'Technical evidence', 'तकनीकी साक्ष्य', () => 'rails']];
/** The three experiences. Labels are always plain words; the current one is marked. */
function modeSwitch() {
  const cur = modeOf(ui.route);
  return h('nav', { class: 'modesw', 'aria-label': LL('Experience', 'अनुभव चुनें') }, MODES.map(([k, en, hi, to]) => h('a', { href: '#/' + to(), class: 'modeb', id: 'mode-' + k, 'data-mode': k, 'aria-current': cur === k ? 'page' : null, onclick: e => { e.preventDefault(); ctx.goAny(to()); } }, LL(en, hi))));
}
function stageBar() {
  const t = ctx.t, story = ui.route === 'story';
  return h('header', { class: 'stagebar', role: 'banner' }, h('a', { class: 'brand', href: '#/home', onclick: e => { e.preventDefault(); ctx.goAny('home'); }, 'aria-label': 'RAJ-URVARA AI' }, h('img', { src: 'assets/syntheon-mark-small.svg', alt: 'Syntheon', class: 'logo', width: 44, height: 44 }), h('div', {}, h('strong', {}, 'RAJ-URVARA AI'), h('small', {}, LL('by Syntheon Tech', 'सिंथियॉन टेक'))))
    , modeSwitch()
    , story || ui.route === 'home' ? null : h('span', { class: 'stage-sim', id: 'stageSim', title: t('banner.synthetic') + ' ' + t('banner.preview') + ' ' + t('banner.notconnected') }, LL('Synthetic simulation', 'काल्पनिक सिमुलेशन'))
    , h('div', { class: 'seg', role: 'group', 'aria-label': t('lang.label') }, ['hi', 'en'].map(l => h('button', { class: 'seg-b', id: 'lang-' + l, 'aria-pressed': String(langNow() === l), lang: l, onclick: () => ctx.setLang(l) }, l === 'en' ? 'EN' : 'हिन्दी'))));
}
/** The RajSSO sandbox is a dedicated gateway: its own header, no application chrome, always a way back and a way to carry on without any persona. */
function gatewayTop() {
  const t = ctx.t, sess = SSO.get(), back = sess ? HOME[ui.role] : 'command';
  return h('header', { class: 'gw-top', role: 'banner' },
    h('a', { class: 'gw-brand', href: '#/' + back, onclick: e => { e.preventDefault(); ctx.goAny(back); }, 'aria-label': LL('Back to the application', 'एप्लिकेशन पर लौटें') }, h('img', { src: 'assets/syntheon-mark-small.svg', alt: 'Syntheon', class: 'logo', width: 40, height: 40 }),
      h('div', {}, h('strong', {}, 'RajSSO Integration Sandbox'), h('small', {}, LL('A Syntheon simulation of the proposed integration', 'प्रस्तावित एकीकरण का सिंथियॉन सिमुलेशन')))),
    h('nav', { class: 'gw-nav', 'aria-label': LL('Sandbox navigation', 'सैंडबॉक्स नेविगेशन') },
      h('a', { class: 'gw-link', id: 'sso-back', href: '#/' + back, onclick: e => { e.preventDefault(); ctx.goAny(back); } }, sess ? LL('Back to my workspace', 'मेरे कार्यक्षेत्र पर लौटें') : LL('Back to the application', 'एप्लिकेशन पर लौटें')),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('lang.label') }, ['en', 'hi'].map(l => h('button', { class: 'seg-b', id: 'lang-' + l, 'aria-pressed': String(langNow() === l), lang: l, onclick: () => ctx.setLang(l) }, l === 'en' ? 'EN' : 'हिन्दी')))));
}
/** Compact institutional header: brand and mode switch on the first row; search, data freshness, notifications, task inbox, clock, workspace switcher and identity on the second. */
function header() {
  const t = ctx.t, off = ctx.officer, home = off ? HOME[ui.role] : 'home', brand = h('a', { class: 'brand', href: '#/' + home, onclick: e => { e.preventDefault(); ctx.goAny(home); }, 'aria-label': 'RAJ-URVARA AI' }, h('img', { src: 'assets/syntheon-mark-small.svg', alt: 'Syntheon', class: 'logo', width: 36, height: 36 }), h('div', {}, h('strong', {}, 'RAJ-URVARA AI'), h('small', { id: 'app-sub' }, off ? LL(off.app[0], off.app[1]) + ' · ' + LL(off.juris.label[0], off.juris.label[1]) : t('app.tag'))));
  const lang = h('div', { class: 'seg', role: 'group', 'aria-label': t('lang.label') }, ['en', 'hi'].map(l => h('button', { class: 'seg-b', id: 'lang-' + l, 'aria-pressed': String(langNow() === l), lang: l, onclick: () => ctx.setLang(l) }, l === 'en' ? 'EN' : 'हिन्दी')));
  const role = ctx.officer ? null : h('div', { class: 'rolesw' }, h('label', { for: 'roleSel', class: 'rolesw-l' }, LL('Workspace', 'कार्यक्षेत्र')), U.select('roleSel', Object.keys(NAV).map(r => [r, t('role.' + r)]), ui.role, v => ctx.setRole(v), t('role.label')));
  return SH.header(ctx, { prefs: () => prefs, markSeen: ctx.markSeen, setPref: ctx.setPref, session: SSO.get(), last: SSO.last(), exit: ctx.exitPersona, restore: ctx.restorePersona }, { brand, mode: ctx.officer ? null : modeSwitch(), lang, role });
}
function nav() {
  const t = ctx.t, mode = modeOf(ui.route) === 'evidence' ? 'evidence' : 'ops', wide = !(g.matchMedia && g.matchMedia('(max-width:768px)').matches);
  const off = ctx.officer, nT = SD.taskInbox(store.getState(), ui.role).filter(ctx.inScope).length, link = r => h('a', { href: '#/' + r, class: 'navlink', 'data-route': r, 'aria-current': ui.route === r ? 'page' : null, onclick: e => { e.preventDefault(); ctx.nav(r); } }, t('nav.' + r), (r === 'work' || r === 'inbox') && nT ? h('span', { class: 'nbadge', 'aria-label': nT + ' ' + LL('open tasks', 'खुले कार्य') }, nT) : null);
  const groups = GROUPS[mode].map(([en, hi, rs], gi) => { const mine = rs.filter(r => NAV[ui.role].includes(r) && (!off || off.nav.includes(r))); if (!mine.length) return null; const key = mode + gi, open = wide ? !ui.navClosed.has(key) : mine.includes(ui.route) || ui.navOpen.has(key);
    return h('details', { class: 'ngroup', open: open || null, 'data-group': key, ontoggle: e => { if (e.target.open) { ui.navOpen.add(key); ui.navClosed.delete(key); } else { ui.navOpen.delete(key); ui.navClosed.add(key); } } }, h('summary', {}, LL(en, hi)), mine.map(link)); }).filter(Boolean);
  const per = SSOD.byRole(ui.role), tours = h('div', { class: 'ntours' }, h('strong', {}, LL('Optional guides', 'वैकल्पिक मार्गदर्शन')), h('button', { class: 'link', id: 'nav-day', type: 'button', onclick: () => URV.day && URV.day.start(ctx) }, LL('Guided working day', 'कार्य-दिवस मार्गदर्शन')), h('button', { class: 'link', id: 'nav-tour', type: 'button', onclick: () => ctx.goAny('story') }, LL('90-second tour', '90 सेकंड की यात्रा')));
  const idc = off ? h('div', { class: 'nid nid-off', id: 'nav-id' }, h('small', {}, LL('Signed in (simulated)', 'साइन-इन (सिमुलेटेड)')), h('strong', {}, LL(off.name[0], off.name[1])), h('small', {}, LL(off.desig[0], off.desig[1])), h('small', { class: 'nid-j' }, LL(off.juris.label[0], off.juris.label[1])), h('button', { class: 'link', id: 'nav-switch', type: 'button', onclick: () => ctx.goAny('access') }, LL('Switch officer', 'अधिकारी बदलें')))
    : h('div', { class: 'nid', id: 'nav-id' }, h('small', {}, LL('Working as', 'कार्यरत भूमिका')), h('strong', {}, per ? (langNow() === 'hi' ? per.hi : per.en) : ui.role), h('small', {}, SSO.get() ? LL('Simulated session', 'सिमुलेटेड सत्र') : LL('No persona selected', 'कोई पात्र नहीं चुना')));
  return h('nav', { class: 'nav', 'aria-label': t('nav.aria') }, h('details', { class: 'navwrap', open: wide || null }, h('summary', { class: 'navsum' }, '☰ ', LL('Menu', 'मेन्यू'), ' · ', t('nav.' + ui.route)), idc, groups, off ? null : tours));
}
function footer() {
  const t = ctx.t, l = ui.legacyResult, b = ui.build;
  return h('footer', { class: 'foot', role: 'contentinfo' }, h('span', { id: 'footChecks' }, l ? t('foot.checks', { p: l.passed, n: l.total }) : ''), ' · ', h('span', { id: 'footBuild' }, t('foot.build', { c: b && b.commit ? String(b.commit).slice(0, 10) : t('foot.unstamped') })), ' · ', h('span', {}, t('foot.notice')));
}
function captureUI() {
  const a = document.activeElement, vals = {}; document.querySelectorAll('#app input[id], #app textarea[id]').forEach(el => { if (el.type === 'text' || el.type === 'number' || el.tagName === 'TEXTAREA') vals[el.id] = { v: el.value, d: el.dataset.def }; });
  return { id: a && a.id, s: a && a.selectionStart, e: a && a.selectionEnd, vals, y: g.scrollY };
}
function restoreUI(c, keepScroll) {
  Object.entries(c.vals).forEach(([id, o]) => { const v = o.v, el = document.getElementById(id); /* a field whose suggested default changed (data-def) shows the new default, not a stale typed value */ if (el && el.dataset.def === o.d && el.value !== v && (el.type === 'text' || el.type === 'number' || el.tagName === 'TEXTAREA') && !el.closest('#fa-result')) el.value = v; });
  if (c.id) { const el = document.getElementById(c.id); if (el) { try { el.focus({ preventScroll: true }); if (c.s != null && el.setSelectionRange && (el.type === 'text' || el.tagName === 'TEXTAREA')) el.setSelectionRange(c.s, c.e); } catch (e) { /* ignore */ } } }
  if (keepScroll) g.scrollTo(0, c.y);
}
function render(navigated) {
  applyJurisdiction(); const cap = captureUI(), root = document.getElementById('app'), view = URV.views[ui.route];
  document.documentElement.lang = langNow(); ctx.filters = ui.filters; ctx.sel = ui.sel;
  let body; try { body = view ? view(ctx) : h('p', {}, '?'); } catch (e) { console.error(e); body = h('div', { class: 'status bad', role: 'alert', id: 'view-error' }, h('p', {}, ctx.t('error.view') + ' ' + e.message), h('p', { class: 'hint' }, LL('Nothing was lost: your simulation is unchanged.', 'कुछ खोया नहीं: आपका सिमुलेशन जस का तस है।')), h('div', { class: 'row' }, h('button', { class: 'btn', id: 'view-retry', type: 'button', onclick: () => render() }, LL('Try again', 'फिर कोशिश करें')), h('a', { class: 'btn sec', id: 'view-home', href: '#/command' }, LL('Back to the command centre', 'कमान केंद्र पर लौटें')))); }
  document.body.dataset.mode = modeOf(ui.route); document.body.dataset.route = ui.route;
  document.body.classList.toggle('work-mode', workMode()); document.body.classList.toggle('gateway', GATEWAY.includes(ui.route)); document.body.classList.toggle('text-large', prefs.textSize === 'large'); document.body.classList.toggle('dens-compact', prefs.density === 'compact');
  if (FULL.includes(ui.route)) { const sb = URV.evalUI && URV.evalUI.sessionBar(ctx); root.replaceChildren(stageBar(), ...(sb ? [sb] : []), h('main', { id: 'main', tabindex: '-1', class: 'view view-' + ui.route + ' stage' }, body), h('footer', { class: 'stagefoot', role: 'contentinfo' }, modeSwitch(), h('span', { class: 'hint' }, ctx.t('foot.notice')))); }
  else if (GATEWAY.includes(ui.route)) root.replaceChildren(...banner(), gatewayTop(), h('main', { id: 'main', tabindex: '-1', class: 'view view-access gw-main' }, body), footer());
  else root.replaceChildren(...banner(), header(), SH.contextBar(ctx, { prefs: () => prefs }), h('div', { class: 'shell' }, nav(), h('main', { id: 'main', tabindex: '-1', class: 'view view-' + ui.route }, h('h1', { id: 'viewTitle' }, ctx.officer && ui.route === 'work' ? LL(ctx.officer.app[0], ctx.officer.app[1]) : ctx.t('nav.' + ui.route)), body)), footer());
  document.title = ctx.t('nav.' + ui.route) + ' · RAJ-URVARA AI';
  ['mapslot-cc', 'mapslot-full', 'mapslot-fg', 'mapslot-tw'].forEach(id => { const slot = document.getElementById(id); if (!slot) return; if (!g.L) { slot.textContent = ctx.t('map.nolib'); return; } try { const m = M.get(ctx); slot.appendChild(m.el); M.refresh(ctx); setTimeout(() => { m.map.invalidateSize(); if (id === 'mapslot-fg' || id === 'mapslot-tw') { const k = [ctx.sel.district, ctx.sel.block, ctx.sel.caseId].join('|'); if (m.fitKey !== k) { m.fitKey = k; M.fit(ctx); } } }, 0); } catch (e) { console.error(e); slot.textContent = ctx.t('map.error'); } });
  if (URV.assistantUI) URV.assistantUI.mount(ctx);
  if (URV.guide) URV.guide.mount(ctx);
  if (URV.day) URV.day.mount(ctx);
  restoreUI(cap, !navigated); if (navigated) { document.getElementById('main').focus({ preventScroll: true }); g.scrollTo(0, 0); }
}
async function init() {
  parseHash(); try { ui.legacyResult = URV.legacy.selfTest(); } catch (e) { ui.legacyResult = null; }
  document.body.appendChild(h('div', { id: 'toast', class: 'toast', role: 'status', 'aria-live': 'polite' })); SH.wire(ctx);
  store.subscribe(() => render()); g.addEventListener('hashchange', () => { parseHash(); render(true); });
  g.URV_APP = { ctx, store, ui, render, E, SC };
  render(true);
  try { const r = await fetch('build.json', { cache: 'no-store' }); if (r.ok) { ui.build = await r.json(); } } catch (e) { /* unstamped local build */ }
  try { const r = await fetch('test-report.json', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); ui.testReport = j && j.present === false ? null : j; } } catch (e) { /* none */ }
  render(); document.documentElement.setAttribute('data-ready', '1');
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
