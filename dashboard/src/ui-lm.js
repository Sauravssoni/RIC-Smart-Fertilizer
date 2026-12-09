/* Last-mile UI parts: dealer allocation, dispatch, receipt, shelf, bookings. Every control calls an engine action through ctx.act;
 * whether it is allowed is decided by the engine's permission table, so a role without permission sees the control disabled with the reason. */
(function (g) {
'use strict';
const URV = g.URV, E = URV.engine, U = URV.ui, P = URV.parts, { h, badge, panel, table } = U;
const q3 = n => String(Math.round(Number(n || 0) * 1000) / 1000);
const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
const Lc = ctx => (en, hi) => (ctx.lang === 'hi' ? hi : en);
/** Role permission and, for a signed-in officer seat, the same jurisdiction test the action guard applies (so a control never invites a refused action). */
const mayDo = (ctx, a, p) => (ctx.can ? ctx.can(a, p) : E.ACTIONS[a].roles.includes(ctx.role));
const cls = s => (['RECEIVED', 'COLLECTED', 'DISPATCHED'].includes(s) ? 'ok' : ['REJECTED', 'CANCELLED', 'CLOSED_SHORT'].includes(s) ? 'bad' : 'warn');
const input = (id, type, props) => h('input', Object.assign({ id, type, autocomplete: 'off' }, props || {}));
const lmOf = ctx => ctx.state().lm || { allocs: {}, dtransit: [], shelf: {}, bookings: {}, collected: {} };
const dealersOf = (st, d) => Object.values(st.nodes).filter(n => n.type === 'dealer' && (!d || n.districtId === d));

/** District officer: authorise a quantity of one grade from the district warehouse to a local dealer. */
function allocForm(ctx, district) {
  const L = Lc(ctx), st = ctx.state(), gr = ctx.filters.grade || 'DAP', w = E.whOf(district), ds = dealersOf(st, district);
  const free = Math.max(0, Math.round((E.issuable(st, w, gr) - E.allocPending(st, w, gr)) * 1000) / 1000);
  const may = mayDo(ctx, 'allocate_dealer');
  const body = h('div', { class: 'lmform', id: 'lm-alloc' },
    h('p', { class: 'hint' }, L('Releasable from the district warehouse (' + gr + '): ', 'जिला गोदाम से देने योग्य (' + gr + '): '), h('strong', {}, q3(free) + ' t'), ' · ', L('allocated but not yet sent: ', 'आवंटित पर अभी भेजा नहीं: '), q3(E.allocPending(st, w, gr)) + ' t'),
    h('div', { class: 'row' }, U.field(L('Dealer', 'विक्रेता'), U.select('lm-dealer', ds.map(n => [n.id, ctx.lang === 'hi' ? n.hi : n.name]), ds[0] && ds[0].id, () => {})),
      U.field(L('Quantity (tonnes)', 'मात्रा (टन)'), input('lm-qty', 'number', { min: '0.05', step: '0.05', max: '1000', inputmode: 'decimal', value: String(Math.min(free, 5) || '') })),
      U.field(L('Reason (optional)', 'कारण (वैकल्पिक)'), input('lm-note', 'text', { maxlength: 200 }))),
    h('button', { class: 'btn', id: 'lm-allocate', type: 'button', 'data-do': 'allocate_dealer', disabled: !may || !ds.length, onclick: () => ctx.act('allocate_dealer', { dealerId: val('lm-dealer'), grade: gr, qty: Number(val('lm-qty')), note: val('lm-note') }) }, ctx.t('act.allocate_dealer')),
    may ? null : h('small', { class: 'hint' }, ' ' + L('Only the District Agriculture Officer can authorise this.', 'यह केवल जिला कृषि अधिकारी स्वीकृत कर सकते हैं।')));
  return panel(L('Authorise stock for a dealer', 'विक्रेता के लिए स्टॉक स्वीकृत करें'), body, { id: 'lm-alloc-p' });
}

/** Allocation ledger. The warehouse manager can dispatch part or all of an allocation; the district officer or warehouse can close the rest. */
function allocTable(ctx, filter, opts) {
  const L = Lc(ctx), sfx = (opts && opts.sfx) || '', st = ctx.state(), rows = Object.values(lmOf(ctx).allocs).filter(filter || (() => true)).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, (opts && opts.limit) || 10), nm = id => P.nodeName(ctx, id);
  const cols = [{ label: L('Allocation', 'आवंटन') }, { label: L('Dealer', 'विक्रेता') }, { label: 'Grade' }, { label: L('Authorised t', 'स्वीकृत टन'), num: true }, { label: L('Sent t', 'भेजा टन'), num: true }, { label: ctx.t('col.status') }, { label: ctx.t('col.actions') }];
  return table(cols, rows.map(a => {
    const live = a.status === 'AUTHORISED' || a.status === 'PARTIAL', rem = Math.round((a.qty - a.dispatched) * 1000) / 1000;
    return h('tr', { 'data-alloc': a.id }, h('th', { scope: 'row' }, a.id), h('td', {}, nm(a.dealerId)), h('td', {}, a.grade), h('td', { class: 'num' }, q3(a.qty)), h('td', { class: 'num' }, q3(a.dispatched)), h('td', {}, badge(ctx.t('alloc.status.' + a.status), cls(a.status))),
      h('td', {}, live ? h('div', { class: 'row tight' },
        mayDo(ctx, 'dispatch_dealer', { allocId: a.id }) ? [input('ad-qty-' + a.id + sfx, 'number', { min: '0.05', step: '0.05', value: String(rem), 'data-def': String(rem), 'aria-label': L('Tonnes to send now', 'अभी भेजने के टन') }), h('button', { class: 'btn', 'data-do': 'dispatch_dealer', 'data-alloc-id': a.id, type: 'button', onclick: () => ctx.act('dispatch_dealer', { allocId: a.id, qty: Number(val('ad-qty-' + a.id + sfx)) }) }, ctx.t('act.dispatch_dealer'))] : null,
        mayDo(ctx, 'close_allocation', { allocId: a.id }) ? h('button', { class: 'btn sec', 'data-do': 'close_allocation', 'data-alloc-id': a.id, type: 'button', onclick: () => ctx.act('close_allocation', { allocId: a.id }) }, ctx.t('act.close_allocation')) : null) : (a.releasedT ? h('small', { class: 'hint' }, L('Released back: ', 'वापस मुक्त: ') + q3(a.releasedT) + ' t') : '—')));
  }), { empty: L('No dealer allocations yet.', 'अभी कोई विक्रेता आवंटन नहीं।') });
}

/** Deliveries to dealers. The dealer checks the goods and accepts all, part or none; a rejected quantity needs a written reason and goes back to the warehouse. */
function deliveryTable(ctx, filter, opts) {
  const L = Lc(ctx), rows = lmOf(ctx).dtransit.filter(filter || (() => true)).slice().reverse().slice(0, (opts && opts.limit) || 10), nm = id => P.nodeName(ctx, id);
  const cols = [{ label: L('Delivery', 'खेप') }, { label: L('From → to', 'कहाँ से → कहाँ') }, { label: L('Sent t', 'भेजा टन'), num: true }, { label: L('Accepted t', 'स्वीकृत टन'), num: true }, { label: ctx.t('col.status') }, { label: ctx.t('col.actions') }];
  return table(cols, rows.map(d => h('tr', { 'data-dt': d.id }, h('th', { scope: 'row' }, d.id), h('td', {}, nm(d.from) + ' → ' + nm(d.to)), h('td', { class: 'num' }, q3(d.qty)), h('td', { class: 'num' }, d.state === 'IN_TRANSIT' ? '—' : q3(d.acceptedQty)),
    h('td', {}, badge(ctx.t('dt.status.' + d.state), cls(d.state)), d.rejectNote ? h('small', { class: 'hint' }, ' ' + d.rejectNote) : null),
    h('td', {}, d.state === 'IN_TRANSIT' ? receiptControls(ctx, d, (opts && opts.sfx) || '') : '—'))), { empty: L('No deliveries yet.', 'अभी कोई खेप नहीं।') });
}
/* sfx keeps element ids unique when the same delivery is shown both in the table and in a task card. */
function receiptControls(ctx, d, sfx) {
  sfx = sfx || '';
  const L = Lc(ctx);
  if (!mayDo(ctx, 'receive_dealer', { dtId: d.id })) return h('small', { class: 'hint' }, L('Awaiting the dealer', 'विक्रेता की प्रतीक्षा'));
  return h('div', { class: 'row tight' }, input('dr-qty-' + d.id + sfx, 'number', { min: '0', step: '0.05', max: String(d.qty), value: String(d.qty), 'aria-label': L('Tonnes accepted', 'स्वीकार किए टन') }), input('dr-note-' + d.id + sfx, 'text', { maxlength: 200, placeholder: L('Reason if short or damaged', 'कम या खराब हो तो कारण'), 'aria-label': L('Reason', 'कारण') }),
    h('button', { class: 'btn', type: 'button', 'data-do': 'receive_dealer', 'data-dt-id': d.id, onclick: () => ctx.act('receive_dealer', { dtId: d.id, acceptQty: Number(val('dr-qty-' + d.id + sfx)), note: val('dr-note-' + d.id + sfx) }) }, ctx.t('act.receive_dealer')));
}

/** Three different numbers, never merged: warehouse stock, the dealer's own reported figure, and the traced shelf built from receipts. */
function shelfTable(ctx, district, opts) {
  const L = Lc(ctx), st = ctx.state(), gr = ctx.filters.grade || 'DAP', ds = dealersOf(st, district);
  const cols = [{ label: L('Dealer', 'विक्रेता') }, { label: L('Reported by dealer t', 'विक्रेता द्वारा बताया टन'), num: true }, { label: L('Traced shelf t', 'ट्रेस की गई शेल्फ टन'), num: true }, { label: L('On quality hold t', 'गुणवत्ता रोक पर टन'), num: true }, { label: L('Booked t', 'बुक टन'), num: true }, { label: L('Free to book t', 'बुक योग्य टन'), num: true }, { label: L('Bags', 'बोरियाँ'), num: true }];
  if (opts && opts.count) cols.push({ label: ctx.t('col.actions') });
  return table(cols, ds.map(n => {
    const free = E.shelfSellable(st, n.id, gr), held = E.shelfHeld(st, n.id, gr);
    return h('tr', { 'data-shelf': n.id }, h('th', { scope: 'row' }, ctx.lang === 'hi' ? n.hi : n.name), h('td', { class: 'num' }, q3((st.dealerStock[n.id] || {})[gr] || 0)), h('td', { class: 'num' }, q3(E.shelfOf(st, n.id, gr))), h('td', { class: 'num', 'data-held': String(held) }, held > 0 ? h('strong', {}, q3(held)) : q3(0)), h('td', { class: 'num' }, q3(E.bookedOpen(st, n.id, gr))), h('td', { class: 'num' }, q3(free)), h('td', { class: 'num' }, String(Math.max(0, Math.floor(free / E.BAG_T + 1e-9)))),
      opts && opts.count ? h('td', {}, h('div', { class: 'row tight' }, input('sc-' + n.id, 'number', { min: '0', step: '0.05', value: String(E.shelfOf(st, n.id, gr)), 'aria-label': L('Counted tonnes', 'गिने गए टन') }),
        h('button', { class: 'btn sec', type: 'button', 'data-do': 'reconcile_shelf', 'data-dealer': n.id, disabled: !mayDo(ctx, 'reconcile_shelf', { dealerId: n.id }), onclick: () => ctx.act('reconcile_shelf', { dealerId: n.id, grade: gr, countedT: Number(val('sc-' + n.id)) }) }, ctx.t('act.reconcile_shelf')))) : null);
  }), { empty: '—' });
}

/** Farmer bookings (all of them, or one farm's). A farm is a synthetic authorised case. */
function bookingTable(ctx, filter, opts) {
  const L = Lc(ctx), rows = Object.values(lmOf(ctx).bookings).filter(filter || (() => true)).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, (opts && opts.limit) || 10), nm = id => P.nodeName(ctx, id);
  return table([{ label: L('Booking', 'बुकिंग') }, { label: L('Farm', 'खेत') }, { label: L('Dealer', 'विक्रेता') }, { label: L('Bags', 'बोरियाँ'), num: true }, { label: ctx.t('col.status') }, { label: ctx.t('col.actions') }],
    rows.map(b => h('tr', { 'data-booking': b.id }, h('th', { scope: 'row' }, b.id), h('td', {}, b.farmerRef), h('td', {}, nm(b.dealerId)), h('td', { class: 'num' }, String(b.bags)), h('td', {}, badge(ctx.t('bk.status.' + b.status), cls(b.status))),
      h('td', {}, b.status === 'BOOKED' && opts && opts.farmer ? h('div', { class: 'row tight' }, h('button', { class: 'btn', type: 'button', 'data-do': 'collect', 'data-booking-id': b.id, disabled: !mayDo(ctx, 'collect', { bookingId: b.id }), onclick: () => ctx.act('collect', { bookingId: b.id }) }, ctx.t('act.collect')), h('button', { class: 'btn sec', type: 'button', 'data-do': 'cancel_booking', 'data-booking-id': b.id, disabled: !mayDo(ctx, 'cancel_booking'), onclick: () => ctx.act('cancel_booking', { bookingId: b.id }) }, ctx.t('act.cancel_booking'))) : '—'))),
    { empty: L('No bookings yet.', 'अभी कोई बुकिंग नहीं।') });
}

/** Dispatch task card for the warehouse inbox. */
function dispatchCard(ctx, task) {
  const a = lmOf(ctx).allocs[task.refId], L = Lc(ctx); if (!a) return null;
  const rem = Math.round((a.qty - a.dispatched) * 1000) / 1000;
  return h('div', {}, h('p', { class: 'meta' }, L('Authorised ', 'स्वीकृत ') + q3(a.qty) + ' t ' + a.grade + ' → ' + P.nodeName(ctx, a.dealerId) + ' · ' + L('sent ', 'भेजा ') + q3(a.dispatched) + ' t · ' + L('left ', 'शेष ') + q3(rem) + ' t'),
    allocTable(ctx, x => x.id === a.id, { limit: 1, sfx: '-c' }));
}
function receiptCard(ctx, task) {
  const d = lmOf(ctx).dtransit.find(x => x.id === task.refId), L = Lc(ctx); if (!d) return null;
  return h('div', {}, h('p', { class: 'meta' }, d.id + ' · ' + P.nodeName(ctx, d.from) + ' → ' + P.nodeName(ctx, d.to) + ' · ' + q3(d.qty) + ' t ' + d.grade + ' · ' + d.lots.map(l => l.id).join(', ')),
    receiptControls(ctx, d, '-c'), h('small', { class: 'hint' }, L('Accepting adds to the dealer’s traced shelf. A rejected quantity goes back to the warehouse and needs a reason.', 'स्वीकार करने पर मात्रा विक्रेता की ट्रेस शेल्फ में जुड़ती है। अस्वीकृत मात्रा गोदाम को लौटती है और कारण चाहिए।')));
}


/** Farmer service panels: where stock is really available, booking, own bookings, and deliveries on the way to local dealers. */
function farmerPanels(ctx, c) {
  const L = Lc(ctx), st = ctx.state(), d = c.districtId, ds = dealersOf(st, d), grades = (URV.seed && URV.seed.GRADES) || ['DAP'], gr = grades.includes(ctx.filters.grade) ? ctx.filters.grade : 'DAP';
  const may = mayDo(ctx, 'book'), pick = grades.includes(ctx.sel.farmGrade) ? ctx.sel.farmGrade : gr;
  const avail = table([{ label: L('Dealer', 'विक्रेता') }, { label: L('Bags you can book now', 'अभी बुक होने योग्य बोरियाँ'), num: true }, { label: L('Status', 'स्थिति') }], ds.map(n => {
    const free = E.shelfSellable(st, n.id, pick), held = E.shelfHeld(st, n.id, pick), bags = Math.max(0, Math.floor(free / E.BAG_T + 1e-9));
    return h('tr', { 'data-avail': n.id }, h('th', { scope: 'row' }, ctx.lang === 'hi' ? n.hi : n.name), h('td', { class: 'num' }, String(bags)), h('td', {}, badge(bags > 0 ? L('Stock on shelf', 'शेल्फ पर स्टॉक') : held > 0 ? L('On quality hold: not for sale', 'गुणवत्ता रोक पर: बिक्री नहीं') : L('No stock recorded yet', 'अभी स्टॉक दर्ज नहीं'), bags > 0 ? 'ok' : 'warn')));
  }), { empty: '—' });
  const form = h('div', { class: 'row', id: 'fm-book' }, U.field(L('Fertilizer', 'उर्वरक'), U.select('fm-grade', grades.map(x => [x, x]), pick, v => { ctx.select('farmGrade', v); })),
    U.field(L('Dealer', 'विक्रेता'), U.select('fm-dealer', ds.map(n => [n.id, ctx.lang === 'hi' ? n.hi : n.name]), ds[0] && ds[0].id, () => {})),
    U.field(L('Bags (max ' + E.MAX_BAGS + ')', 'बोरियाँ (अधिकतम ' + E.MAX_BAGS + ')'), input('fm-bags', 'number', { min: '1', max: String(E.MAX_BAGS), step: '1', value: '2', inputmode: 'numeric' })),
    h('button', { class: 'btn', id: 'fm-do-book', type: 'button', 'data-do': 'book', disabled: !may || !ds.length, onclick: () => ctx.act('book', { dealerId: val('fm-dealer'), grade: val('fm-grade') || pick, farmerRef: c.id, bags: Number(val('fm-bags')) }) }, ctx.t('act.book')));
  const dlv = lmOf(ctx).dtransit.filter(x => dealersOf(st, d).some(n => n.id === x.to) && x.state === 'IN_TRANSIT');
  return [
    panel(L('Where fertilizer is available', 'खाद कहाँ उपलब्ध है'), h('div', {}, h('p', { class: 'hint' }, L('Only stock recorded on a dealer’s shelf after a checked delivery is shown. Warehouse stock is not promised to you.', 'केवल वही स्टॉक दिखता है जो जाँची गई खेप के बाद विक्रेता की शेल्फ पर दर्ज है। गोदाम का स्टॉक आपके लिए वचनबद्ध नहीं है।')), avail,
      dlv.length ? h('p', { class: 'hint', id: 'fm-incoming' }, L(dlv.length + ' delivery on the way to your local dealers.', 'आपके स्थानीय विक्रेताओं के लिए ' + dlv.length + ' खेप रास्ते में है।')) : null), { id: 'fm-avail' }),
    panel(L('Book bags', 'बोरियाँ बुक करें'), h('div', {}, form, may ? null : h('p', { class: 'hint' }, L('Switch to the Farmer persona to book.', 'बुक करने के लिए किसान पात्र चुनें।'))), { id: 'fm-book-p' }),
    panel(L('My bookings', 'मेरी बुकिंग'), LM_bookings(ctx, c), { id: 'fm-mine' }),
  ];
}
const LM_bookings = (ctx, c) => bookingTable(ctx, b => b.farmerRef === c.id, { farmer: true, limit: 6 });

g.URV.lm = { farmerPanels, allocForm, allocTable, deliveryTable, shelfTable, bookingTable, dispatchCard, receiptCard, q3 };
})(typeof globalThis !== 'undefined' ? globalThis : this);
