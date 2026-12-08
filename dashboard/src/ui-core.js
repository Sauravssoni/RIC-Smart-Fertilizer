/* Small DOM/format/chart helpers shared by all views. No framework, no network. */
(function (g) {
'use strict';
const S = g.URV.seed;

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v; else if (k === 'checked' || k === 'disabled' || k === 'selected') { if (v) el.setAttribute(k, ''); if (k === 'checked') el.checked = !!v; }
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = k => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.appendChild(k.nodeType ? k : document.createTextNode(String(k))); };
  kids.forEach(add); return el;
}
const NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v); else el.setAttribute(k, v); }
  const add = k => { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.appendChild(k.nodeType ? k : document.createTextNode(String(k))); };
  kids.forEach(add); return el;
}

/* ---- formatting (Latin digits in both languages so quantities are never ambiguous) ---- */
const nf = (n, d = 1) => (n == null || !Number.isFinite(n) ? '—' : Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }));
const nf0 = n => nf(n, 0);
function fmtMin(min, lang, withTime = true) {
  if (min == null) return '—';
  const d = new Date(S.BASE_MS + min * 60000);
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', Object.assign({ timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', numberingSystem: 'latn' }, withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } : {})).format(d);
}
const weekLabel = (w, lang) => 'W' + w + ' · ' + fmtMin((w - 1) * 7 * 1440, lang, false);

/* ---- components ---- */
const riskCls = { critical: 'risk-critical', watch: 'risk-watch', ok: 'risk-ok' };
function badge(text, cls) { return h('span', { class: 'badge ' + (cls || '') }, text); }
function tile(label, value, sub, cls) { return h('div', { class: 'tile ' + (cls || '') }, h('span', { class: 'tile-l' }, label), h('strong', { class: 'tile-v' }, value), sub ? h('small', {}, sub) : null); }
function panel(title, body, opts = {}) { return h('section', { class: 'panel ' + (opts.class || ''), 'aria-labelledby': opts.id ? opts.id + '-h' : null, id: opts.id }, h('div', { class: 'panel-h' }, h('h2', { id: opts.id ? opts.id + '-h' : null }, title), opts.actions || null), body); }
function table(cols, rows, opts = {}) {
  return h('div', { class: 'tablewrap', tabindex: opts.scroll === false ? null : '0', role: 'region', 'aria-label': opts.label || null },
    h('table', { class: 'tbl' + (opts.dense ? ' dense' : '') }, opts.caption ? h('caption', { class: 'sr' }, opts.caption) : null,
      h('thead', {}, h('tr', {}, cols.map(c => h('th', { scope: 'col', class: c.num ? 'num' : '' }, c.label)))),
      h('tbody', {}, rows.length ? rows : h('tr', {}, h('td', { colspan: cols.length, class: 'empty' }, opts.empty || '—')))));
}
function field(label, input, hint) { const id = input.id || ('f' + Math.random().toString(36).slice(2, 8)); input.id = id; return h('div', { class: 'field' }, h('label', { for: id }, label), input, hint ? h('small', { class: 'hint' }, hint) : null); }
function select(id, options, value, onchange, label) { return h('select', { id, 'aria-label': label || null, onchange: e => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l))); }
function download(name, text, mime = 'application/json') {
  const blob = new Blob([text], { type: mime }), url = URL.createObjectURL(blob), a = h('a', { href: url, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ---- chart: projected stock vs P10/P50/P90 weekly demand for one district+grade ---- */
function demandChart(ctx, d, gr) {
  const E = g.URV.engine, st = ctx.state(), t = ctx.t, W = S.WEEKS, ms = [1, 2, 3, 4].map(w => E.metrics(st, d, gr, w));
  const maxV = Math.max(...ms.map(m => Math.max(m.week.hi, m.start))) * 1.1 || 1, X0 = 54, X1 = 500, Y0 = 20, Y1 = 190;
  const x = i => X0 + (X1 - X0) * (i + 0.5) / W, y = v => Y1 - (Y1 - Y0) * Math.max(0, v) / maxV, bw = 34;
  const el = svg('svg', { viewBox: '0 0 520 230', role: 'img', class: 'chart', 'aria-label': t('chart.demand.aria', { district: ctx.lang === 'hi' ? st.districts[d].hi : st.districts[d].name, grade: gr }) },
    svg('title', {}, t('chart.demand.aria', { district: ctx.lang === 'hi' ? st.districts[d].hi : st.districts[d].name, grade: gr })));
  for (let k = 0; k <= 4; k++) { const v = maxV * k / 4; el.appendChild(svg('line', { x1: X0, x2: X1, y1: y(v), y2: y(v), class: 'grid' })); el.appendChild(svg('text', { x: X0 - 6, y: y(v) + 4, class: 'axis', 'text-anchor': 'end' }, nf0(v))); }
  ms.forEach((m, i) => {
    el.appendChild(svg('rect', { x: x(i) - bw / 2, y: y(m.week.hi), width: bw, height: Math.max(1, y(m.week.lo) - y(m.week.hi)), class: 'band' }));
    el.appendChild(svg('line', { x1: x(i) - bw / 2, x2: x(i) + bw / 2, y1: y(m.week.mid), y2: y(m.week.mid), class: 'p50' }));
    el.appendChild(svg('circle', { cx: x(i), cy: y(m.start), r: 5, class: 'stockdot ' + (riskCls[m.risk] || '') }));
    el.appendChild(svg('text', { x: x(i), y: 212, class: 'axis', 'text-anchor': 'middle' }, 'W' + (i + 1)));
  });
  el.appendChild(svg('polyline', { points: ms.map((m, i) => x(i) + ',' + y(m.start)).join(' '), class: 'stockline' }));
  el.appendChild(svg('text', { x: X1, y: 12, class: 'axis', 'text-anchor': 'end' }, t('unit.t')));
  const tbl = table([{ label: t('col.week') }, { label: t('col.p10'), num: true }, { label: t('col.p50'), num: true }, { label: t('col.p90'), num: true }, { label: t('col.startStock'), num: true }, { label: t('col.cover'), num: true }],
    ms.map((m, i) => h('tr', {}, h('th', { scope: 'row' }, 'W' + (i + 1)), h('td', { class: 'num' }, nf0(m.week.lo)), h('td', { class: 'num' }, nf0(m.week.mid)), h('td', { class: 'num' }, nf0(m.week.hi)), h('td', { class: 'num' }, nf0(m.start)), h('td', { class: 'num' }, nf(m.cover)))), { dense: true, caption: t('chart.demand.table') });
  return h('figure', { class: 'figure' }, el,
    h('figcaption', { class: 'legend' }, h('span', { class: 'lg band' }, t('chart.legend.band')), h('span', { class: 'lg p50' }, t('chart.legend.p50')), h('span', { class: 'lg stock' }, t('chart.legend.stock'))),
    h('details', {}, h('summary', {}, t('chart.showTable')), tbl));
}

g.URV.ui = { h, svg, nf, nf0, fmtMin, weekLabel, riskCls, badge, tile, panel, table, field, select, download, demandChart };
})(typeof globalThis !== 'undefined' ? globalThis : this);
