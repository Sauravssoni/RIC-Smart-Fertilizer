/* Assurance: the 18 preserved logic checks, live engine invariants, audit export, SHA verification, sandbox reset. */
(function (g) {
'use strict';
const V = g.URV.views = g.URV.views || {}, U = g.URV.ui, E = g.URV.engine, H = g.URV.hash, L = g.URV.legacy;
const { h, nf, badge, panel, table, fmtMin } = U;

function engineChecks(ctx) {
  const st = ctx.state(), ev = ctx.store.getEvents(), re = E.replay(ev), cons = E.conservation(st);
  const neg = Object.values(st.stock).some(w => Object.values(w).some(ls => ls.some(l => !(l.qty > 0))));
  const breach = Object.values(st.plans).filter(p => p.status === 'APPROVED').some(p => E.canDispatch(st, p).includes('RESERVE_BREACH'));
  return [['conservation', cons.ok], ['determinism', H.canonical(re) === H.canonical(st)], ['no_zero_or_negative_lots', !neg], ['chain', H.verifyChain(ev, H.buildChain(ev))], ['no_approved_reserve_breach', !breach], ['i18n_parity', ctx.i18nParity()]];
}
V.assurance = function (ctx) {
  const t = ctx.t, st = ctx.state(), ev = ctx.store.getEvents(), chain = H.buildChain(ev), head = chain.length ? chain[chain.length - 1].digest : H.GENESIS;
  const legacy = ctx.legacyResult, eng = engineChecks(ctx);
  const legacyRows = legacy ? legacy.cases.map(c => h('tr', { 'data-check': c[0], 'data-pass': String(c[1]) }, h('th', { scope: 'row' }, c[0]), h('td', {}, badge(c[1] ? 'PASS' : 'FAIL', c[1] ? 'ok' : 'bad')))) : [];
  const plans = Object.values(st.plans).filter(p => !p.seed && ['IN_TRANSIT', 'RECEIVED'].includes(p.status));
  const verifyOut = h('div', { id: 'verify-out', role: 'status', class: 'verifyout' }), paste = h('textarea', { id: 'verify-in', rows: 4, spellcheck: 'false', 'aria-label': t('wit.paste') });
  const verify = text => { let w; try { w = JSON.parse(text); } catch (e) { verifyOut.replaceChildren(h('p', { class: 'status bad' }, t('wit.badjson'))); return; } const v = E.verifyWitness(w);
    verifyOut.replaceChildren(h('p', { class: 'status ' + (v.ok ? '' : 'bad'), 'data-verify': v.ok ? 'PASS' : 'FAIL' }, v.ok ? t('wit.pass') : t('wit.fail', { e: v.errors.join(', ') })), h('ul', {}, h('li', {}, t('wit.sha') + ': ' + (v.shaOk ? 'OK' : 'FAIL')), h('li', {}, t('wit.chain') + ': ' + (v.chainOk ? 'OK' : 'FAIL')), h('li', {}, t('wit.replay') + ': ' + (v.replayOk ? 'OK' : 'FAIL')))); };
  const file = h('input', { type: 'file', id: 'verify-file', accept: '.json,application/json', 'aria-label': t('wit.file'), onchange: e => { const f = e.target.files[0]; if (f) f.text().then(verify); } });
  const rep = ctx.testReport;
  return h('div', { class: 'cols one' },
    panel(t('asr.legacy.title'), h('div', {}, h('p', { class: 'hint' }, t('asr.legacy.note')), h('button', { class: 'btn', id: 'runChecks', onclick: () => ctx.runLegacy() }, t('asr.run')),
      legacy ? h('p', { class: 'status ' + (legacy.passed === legacy.total ? '' : 'bad'), id: 'legacy-summary', 'data-passed': legacy.passed, 'data-total': legacy.total }, t('asr.summary', { p: legacy.passed, n: legacy.total })) : null,
      legacy ? table([{ label: t('col.check') }, { label: t('col.status') }], legacyRows, { dense: true, caption: t('asr.legacy.title') }) : null,
      legacy ? h('p', { class: 'meta' }, t('asr.bench', { tr: legacy.benchmark.train, ex: legacy.benchmark.excluded, c: legacy.benchmark.calibration, te: legacy.benchmark.test, mw: nf(legacy.benchmark.modelWape, 2), bw: nf(legacy.benchmark.baselineWape, 2) })) : null), { id: 'legacy' }),
    panel(t('asr.engine.title'), table([{ label: t('col.check') }, { label: t('col.status') }], eng.map(([k, ok]) => h('tr', { 'data-engcheck': k, 'data-pass': String(ok) }, h('th', { scope: 'row' }, t('eng.' + k)), h('td', {}, badge(ok ? 'PASS' : 'FAIL', ok ? 'ok' : 'bad')))), { dense: true, caption: t('asr.engine.title') }), { id: 'engine' }),
    panel(t('wit.title'), h('div', {}, h('p', { class: 'status warn' }, t('wit.disclaimer')), h('dl', {}, h('dt', {}, t('wit.events')), h('dd', { id: 'ev-count' }, ev.length), h('dt', {}, t('wit.head')), h('dd', {}, h('code', { id: 'head-hash' }, head))),
      h('div', { class: 'row' }, h('button', { class: 'btn', id: 'exportAudit', onclick: () => ctx.exportAudit() }, t('wit.exportAll')), plans.map(p => h('button', { class: 'btn sec', 'data-witness': p.id, onclick: () => ctx.exportWitness(p.id) }, t('wit.exportPlan', { id: p.id })))),
      ctx.lastExport ? h('div', { class: 'status', id: 'lastExport' }, h('p', {}, t('wit.last', { name: ctx.lastExport.name })), h('p', {}, t('wit.sha') + ': ', h('code', { id: 'lastExportSha' }, ctx.lastExport.sha)), h('button', { class: 'btn sec', id: 'downloadSha', onclick: () => ctx.downloadShaFile() }, t('wit.shaFile'))) : null,
      h('h3', {}, t('wit.verify')), h('p', { class: 'hint' }, t('wit.verify.note')), U.field(t('wit.file'), file), U.field(t('wit.paste'), paste), h('button', { class: 'btn sec', id: 'verify-go', onclick: () => verify(paste.value) }, t('wit.verify.go')), verifyOut), { id: 'witness' }),
    panel(t('asr.evidence.title'), h('div', {}, h('p', { class: 'hint' }, t('asr.evidence.note')), rep ? h('div', { id: 'report-summary' }, h('p', { class: 'meta' }, t('asr.report', { c: String(rep.commit || '—').slice(0, 12), when: rep.generatedAt || '—' })),
      h('ul', {}, (rep.suites || []).map(s => h('li', {}, h('strong', {}, s.name), ' — ', s.scope, ': ', s.passed + '/' + s.total, s.failed ? ' (' + s.failed + ' failed)' : ''))), h('p', { class: 'hint' }, (rep.notVerified || []).join(' · '))) : h('p', { class: 'hint', id: 'report-missing' }, t('asr.report.missing')),
      h('ul', {}, ['asr.scope.1', 'asr.scope.2', 'asr.scope.3'].map(k => h('li', {}, t(k))))), { id: 'evidence' }),
    panel(t('asr.reset.title'), h('div', {}, h('p', { class: 'hint' }, t('asr.reset.note')), h('button', { class: 'btn danger', id: 'resetSandbox', onclick: () => ctx.confirmReset() }, t('asr.reset.btn'))), { id: 'reset' }));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
