/* Automation flow: one source event traced through the seven stages from "source update" to "officer task".
 * Every value is read from the envelope's recorded pipeline (rec.pipeline, written by the engine at ingestion) and from the
 * metric snapshots taken immediately before and after that event. Nothing here is typed in: if the engine did not do a stage,
 * the stage is shown as "no action needed" and no number is invented. Stages 1-6 are automatic computation; stage 7 is where a person decides.
 * Used by the guided journey (progressive reveal) and by the Activity view. */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h } = U, A = URV.adapters;
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const first = (rec, n) => (rec.pipeline || []).find(s => s.step === n) || null;
const RISK = { ok: ['Enough cover', 'पर्याप्त भंडार'], watch: ['Watch', 'निगरानी'], critical: ['Critical', 'गंभीर'] };
const rk = (ctx, r) => (RISK[r] ? L(ctx, RISK[r]) : '—');
const n0 = v => (v == null || Number.isNaN(+v) ? '—' : U.nf(+v, 0)), n1 = v => (v == null || Number.isNaN(+v) ? '—' : U.nf(+v, 1));
const shift = v => (v == null ? '—' : (v > 0 ? '+' : '') + n0(v) + '%');

/** Metric snapshot used for before/after. Taken from the engine, never typed. */
function snap(st, d, gr) { const m = URV.engine.metrics(st, d, gr || 'DAP', 1); return { p50: m.f.mid, p90: m.f.hi, shock: m.f.shock, cover: m.cover, risk: m.risk, stock: m.stock, issuable: m.issuable, inbound: m.inbound }; }

/** @returns {Array<{key:string, auto:boolean, state:'done'|'none', title:string[], plain:string[], before:?string, after:?string, detail:?string}>} */
function steps(ctx, st, rec, snaps) {
  if (!rec) return [];
  const sn = snaps || {}, b = sn.before || null, a = sn.after || null;
  const val = first(rec, 'VALIDATION'), fr = first(rec, 'FRESHNESS'), jn = first(rec, 'FARMGRAPH_JOIN'), dm = first(rec, 'DEMAND_RECOMPUTE'), fo = first(rec, 'FLOWOPT_EVALUATED'), tk = first(rec, 'TASKS_OPENED');
  const src = A.SOURCES[rec.sourceId], hi = ctx.lang === 'hi', sname = src ? (hi ? src.hi : src.name) : rec.sourceId, dist = dm ? dm.districtId : jn ? jn.districtId : null, dname = dist && st.districts[dist] ? (hi ? st.districts[dist].hi : st.districts[dist].name) : '';
  const created = fo ? (Array.isArray(fo.plans) ? fo.plans.length : +fo.plans || 0) : 0, tasks = tk ? tk.tasks.map(id => st.tasks[id]).filter(Boolean) : [];
  const accepted = rec.status === 'ACCEPTED';
  return [
    { key: 'source', auto: true, state: 'done', title: ['Source update', 'स्रोत से नई सूचना'], plain: ['A connected system reports a change.', 'किसी जुड़ी प्रणाली ने बदलाव बताया।'],
      before: b ? shift(b.shock) : null, after: a ? shift(a.shock) : (rec.payload && rec.payload.changePct != null ? shift(rec.payload.changePct) : null), detail: sname + ' · ' + ctx.t('kind.' + rec.kind) + (dname ? ' · ' + dname : '') },
    { key: 'validate', auto: true, state: val && val.result === 'VALID' && accepted ? 'done' : 'none', title: ['Validation', 'जाँच'], plain: ['Format, units and freshness are checked before anything is used.', 'उपयोग से पहले प्रारूप, इकाई और ताज़गी की जाँच।'],
      before: null, after: null, detail: val ? (val.result === 'VALID' ? L(ctx, ['Valid', 'मान्य']) : L(ctx, ['Rejected', 'अस्वीकृत'])) + (fr ? ' · ' + (fr.result === 'FRESH' ? L(ctx, ['Fresh', 'ताज़ा']) : fr.result) : '') : null },
    { key: 'graph', auto: true, state: jn ? 'done' : 'none', title: ['FarmGraph updated', 'फार्मग्राफ अद्यतन'], plain: ['The new fact is joined to the district, crops and farms it affects.', 'नई जानकारी उस जिले, फसलों और खेतों से जुड़ती है जिन पर असर पड़ता है।'],
      before: null, after: null, detail: jn ? L(ctx, [(jn.nodes || []).length + ' evidence points linked', (jn.nodes || []).length + ' साक्ष्य बिंदु जुड़े']) : null },
    { key: 'forecast', auto: true, state: dm ? 'done' : 'none', title: ['Forecast changes', 'पूर्वानुमान बदला'], plain: ['Likely demand (P50, the middle estimate) is recomputed.', 'संभावित माँग (P50, यानी मध्य अनुमान) फिर से निकाली जाती है।'],
      before: dm ? n0(dm.p50Before) + ' t' : null, after: dm ? n0(dm.p50After) + ' t' : null, detail: dm ? L(ctx, ['Upper estimate (P90) ', 'ऊपरी अनुमान (P90) ']) + n0(dm.p90Before) + ' → ' + n0(dm.p90After) + ' t' : null },
    { key: 'shortage', auto: true, state: b && a ? 'done' : 'none', title: ['Shortage detected', 'कमी की पहचान'], plain: ['Stock is compared with the new demand to see how many days it will last.', 'भंडार की तुलना नई माँग से कर देखा जाता है कि वह कितने दिन चलेगा।'],
      before: b ? n1(b.cover) + ' ' + L(ctx, ['days', 'दिन']) : null, after: a ? n1(a.cover) + ' ' + L(ctx, ['days', 'दिन']) : null, detail: b && a ? rk(ctx, b.risk) + ' → ' + rk(ctx, a.risk) : null },
    { key: 'allocate', auto: true, state: fo && created ? 'done' : 'none', title: ['Allocation recommended', 'वितरण का सुझाव'], plain: ['The optimiser finds stock elsewhere that can move without harming the donor’s reserve.', 'अनुकूलक दूसरे स्थान का वह स्टॉक खोजता है जो उस स्थान का सुरक्षित भंडार घटाए बिना भेजा जा सके।'],
      before: null, after: fo ? n0(fo.need) + ' t ' + L(ctx, ['needed', 'चाहिए']) : null, detail: fo ? (created ? L(ctx, [created + ' transfer plan proposed', created + ' स्थानांतरण योजना प्रस्तावित']) : L(ctx, ['No transfer needed', 'स्थानांतरण की ज़रूरत नहीं'])) : null },
    { key: 'task', auto: false, state: tasks.length ? 'done' : 'none', title: ['Officer task opened', 'अधिकारी के लिए कार्य खुला'], plain: ['A person must review and decide. The system never approves on its own.', 'निर्णय किसी व्यक्ति को लेना है। प्रणाली अपने आप अनुमोदन नहीं करती।'],
      before: null, after: tasks.length ? String(tasks.length) : null, detail: tasks.length ? tasks.map(t => ctx.t('role.' + t.ownerRole)).join(' · ') : null },
  ];
}

/** @param {{reveal?:number, animate?:boolean}} o  reveal = how many stages to show in full (default all) */
function render(ctx, st, rec, snaps, o) {
  const op = o || {}, list = steps(ctx, st, rec, snaps), reveal = op.reveal == null ? list.length : op.reveal;
  if (!list.length) return h('p', { class: 'hint', id: 'flow-none' }, L(ctx, ['No source event has been processed yet.', 'अभी कोई स्रोत सूचना संसाधित नहीं हुई है।']));
  return h('ol', { class: 'flow' + (op.compact ? ' compact' : ''), id: op.id || 'flow', 'aria-label': L(ctx, ['From a source event to an officer task', 'स्रोत सूचना से अधिकारी के कार्य तक']) },
    list.map((s, i) => {
      const on = i < reveal, cls = 'fl ' + s.state + (on ? ' on' : ' off') + (s.auto ? ' auto' : ' human') + (on && op.animate && i === reveal - 1 ? ' new' : '');
      return h('li', { class: cls, 'data-step': s.key, 'data-state': on ? s.state : 'pending', 'data-lane': s.auto ? 'auto' : 'human' },
        h('span', { class: 'fl-n', 'aria-hidden': 'true' }, i + 1),
        h('div', { class: 'fl-b' },
          h('div', { class: 'fl-h' }, h('strong', {}, L(ctx, s.title)), h('span', { class: 'fl-lane' }, s.auto ? L(ctx, ['Automatic', 'स्वचालित गणना']) : L(ctx, ['Human decision', 'मानव निर्णय']))),
          on ? h('p', { class: 'fl-p' }, L(ctx, s.plain)) : null,
          on && s.state === 'none' ? h('p', { class: 'fl-v none' }, L(ctx, ['No action needed at this stage', 'इस चरण में कोई कार्रवाई आवश्यक नहीं'])) : null,
          on && s.state === 'done' && (s.before != null || s.after != null) ? h('p', { class: 'fl-v' }, s.before != null ? h('span', { class: 'fl-from' }, s.before) : null, s.before != null ? h('span', { class: 'fl-arrow', 'aria-hidden': 'true' }, ' → ') : null, h('span', { class: 'fl-to' }, s.after != null ? s.after : '—')) : null,
          on && s.detail ? h('p', { class: 'fl-d' }, s.detail) : null));
    }));
}
URV.flowUI = { steps, render, snap };
})(typeof globalThis !== 'undefined' ? globalThis : this);
