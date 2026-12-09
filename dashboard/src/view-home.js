/* Evaluator home: the first ten seconds. One problem statement, one proposition, one primary action, one secondary action.
 * Everything else (provenance, the way the pieces connect, where to explore) is below the fold or behind a disclosure.
 * The district constellation is drawn from the live simulation state (approximate public coordinates, no boundaries). */
(function (g) {
'use strict';
const URV = g.URV, U = URV.ui, { h, svg } = U, E = URV.engine, PV = URV.prov;
const V = URV.views = URV.views || {};
const L = (ctx, p) => (ctx.lang === 'hi' ? p[1] : p[0]);
const RC = { critical: '#b3261e', watch: '#b26a00', ok: '#1b7a43' };

/** Approximate public coordinates projected to a plain canvas. Dots only: no administrative boundary is drawn or implied. */
function constellation(ctx) {
  const st = ctx.state(), rows = E.districtRows(st, 'DAP', 1), W = 440, H = 330, X0 = 69.8, X1 = 78.2, Y0 = 30.3, Y1 = 23.5;
  const px = lon => 24 + (lon - X0) / (X1 - X0) * (W - 48), py = lat => 24 + (lat - Y0) / (Y1 - Y0) * (H - 48), hi = ctx.lang === 'hi';
  const by = Object.fromEntries(rows.map(r => [r.districtId, r])), hub = st.districts.JAI, flagged = rows.filter(r => r.risk !== 'ok');
  const dots = Object.values(st.districts).map(d => {
    const r = by[d.id], risk = r ? r.risk : 'ok', x = px(d.lon), y = py(d.lat), c = RC[risk] || RC.ok, name = hi ? d.hi : d.name, big = d.id === 'JAI' || risk !== 'ok';
    return svg('g', { class: 'cn-d' + (risk !== 'ok' ? ' flag' : ''), 'data-district': d.id },
      svg('line', { x1: px(hub.lon), y1: py(hub.lat), x2: x, y2: y, class: 'cn-l' }),
      risk !== 'ok' ? svg('circle', { cx: x, cy: y, r: 14, class: 'cn-pulse', fill: c }) : null,
      svg('circle', { cx: x, cy: y, r: big ? 7 : 5, fill: c, class: 'cn-c' }),
      svg('text', { x: x + (big ? 11 : 9), y: y + 4, class: 'cn-t' + (big ? '' : ' sm') }, name));
  });
  const label = flagged.length
    ? L(ctx, [flagged.length + ' of ' + rows.length + ' districts are being watched for shortage', rows.length + ' में से ' + flagged.length + ' जिलों में कमी की निगरानी'])
    : L(ctx, ['All ' + rows.length + ' districts have enough cover today', 'आज सभी ' + rows.length + ' जिलों में पर्याप्त भंडार है']);
  return h('figure', { class: 'hm-fig', id: 'hm-constellation' },
    svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'cn', role: 'img', 'aria-label': L(ctx, ['Rajasthan districts as dots, coloured by stock cover. Approximate public coordinates; no boundaries.', 'राजस्थान के जिले बिंदुओं के रूप में, भंडार के अनुसार रंगे हुए। अनुमानित सार्वजनिक निर्देशांक; कोई सीमा नहीं।']) }, svg('title', {}, label), dots),
    h('figcaption', {}, h('strong', {}, label), h('small', {}, L(ctx, ['Computed from the simulation · approximate locations · not official boundaries', 'सिमुलेशन से गणना · अनुमानित स्थान · आधिकारिक सीमाएँ नहीं']))));
}

const STEPS = [
  [['Existing systems', 'मौजूदा सरकारी प्रणालियाँ'], ['stay authoritative', 'अधिकृत बनी रहती हैं']],
  [['Connected evidence', 'जुड़ा हुआ साक्ष्य'], ['FarmGraph', 'फार्मग्राफ']],
  [['Prediction and planning', 'पूर्वानुमान और योजना'], ['before shortages occur', 'कमी आने से पहले']],
  [['Accountable action', 'जवाबदेह कार्रवाई'], ['people decide, every step recorded', 'निर्णय लोग लेते हैं, हर कदम दर्ज']],
];
const EXPLORE = [
  ['twin', ['Farm digital twin', 'खेत का डिजिटल ट्विन'], ['From Rajasthan to a single synthetic farm', 'राजस्थान से एक काल्पनिक खेत तक']],
  ['rails', ['Existing government systems', 'मौजूदा सरकारी प्रणालियाँ'], ['Eight systems, what URVARA adds to each', 'आठ प्रणालियाँ, हर एक में URVARA क्या जोड़ती है']],
  ['ask', ['Ask in Hindi', 'हिंदी में पूछें'], ['Typed or spoken, answered from the live state', 'लिखकर या बोलकर, वर्तमान स्थिति से उत्तर']],
  ['models', ['Technical evidence', 'तकनीकी साक्ष्य'], ['Models, assumptions, tests, pilot plan', 'मॉडल, मान्यताएँ, परीक्षण, पायलट योजना']],
];

/** Two-line button label: the active language leads, the other language sits underneath. */
const label = (ctx, en, hi) => [h('span', { class: 'bi-main', lang: ctx.lang === 'hi' ? 'hi' : 'en' }, ctx.lang === 'hi' ? hi : en), h('small', { class: 'bi-sub', lang: ctx.lang === 'hi' ? 'en' : 'hi' }, ctx.lang === 'hi' ? en : hi)];

V.home = function (ctx) {
  return h('div', { class: 'hm' },
    h('section', { class: 'hm-hero', 'aria-labelledby': 'hm-h' },
      h('div', { class: 'hm-copy' },
        h('details', { class: 'hm-disc', id: 'hm-disc' },
          h('summary', {}, h('span', { class: 'hm-pill' }, L(ctx, ['Synthetic simulation', 'काल्पनिक सिमुलेशन'])), h('span', { class: 'hm-why' }, L(ctx, ['What does that mean?', 'इसका क्या अर्थ है?']))),
          h('div', { class: 'hm-disc-b' }, h('p', {}, L(ctx, ['This is a working demonstration of a proposed system. All data in it is synthetic. It is not connected to any government system, and it does not carry any department’s endorsement or approval.', 'यह एक प्रस्तावित प्रणाली का कार्यशील प्रदर्शन है। इसका सारा डेटा काल्पनिक है। यह किसी सरकारी प्रणाली से जुड़ा नहीं है और इसमें किसी विभाग का समर्थन या अनुमोदन नहीं दर्शाया गया है।'])), PV.legend(ctx))),
        h('h1', { id: 'hm-h', class: 'hm-h' }, h('span', { lang: 'hi' }, 'खाद की कमी होने से पहले समाधान।'), h('small', { lang: 'en' }, 'Anticipate fertilizer shortages before they occur.')),
        h('p', { class: 'hm-sub' }, L(ctx, ['Connected agricultural evidence, predictive planning, scientific nutrient intelligence and accountable distribution.', 'जुड़ा हुआ कृषि साक्ष्य, पूर्वानुमान-आधारित योजना, वैज्ञानिक पोषक-बुद्धिमत्ता और जवाबदेह वितरण।'])),
        h('ul', { class: 'hm-points' },
          h('li', {}, h('b', {}, L(ctx, ['The problem', 'समस्या'])), ' ', L(ctx, ['Demand shifts within days, but the signals sit in separate systems, so shortages are seen late.', 'माँग कुछ ही दिनों में बदल जाती है, पर संकेत अलग-अलग प्रणालियों में बिखरे हैं, इसलिए कमी देर से दिखती है।'])),
          h('li', {}, h('b', {}, L(ctx, ['What URVARA adds', 'URVARA क्या जोड़ती है'])), ' ', L(ctx, ['A forecasting and coordination layer on top of the existing systems, which stay authoritative.', 'मौजूदा प्रणालियों के ऊपर पूर्वानुमान और समन्वय की एक परत; मौजूदा प्रणालियाँ ही अधिकृत रहती हैं।']))),
        h('div', { class: 'hm-cta' },
          h('button', { class: 'btn hm-primary', id: 'hm-start', onclick: () => URV.story.start(ctx) }, label(ctx, 'See the working system in 90 seconds', '90 सेकंड में कार्यशील प्रणाली देखें')),
          h('button', { class: 'btn hm-second', id: 'hm-ops', onclick: () => ctx.goAny('command') }, label(ctx, 'Open the full operations dashboard', 'पूर्ण संचालन डैशबोर्ड खोलें')))),
      h('div', { class: 'hm-vis' }, constellation(ctx))),
    h('section',{class:'acx-entry'},h('button',{class:'btn sec',id:'hm-access',onclick:()=>ctx.goAny('access')},L(ctx,['Explore fictional RajSSO role workspaces','राज एसएसओ की काल्पनिक भूमिका चुनें']))),
    h('section', { class: 'hm-how', 'aria-label': L(ctx, ['How the pieces connect', 'हिस्से कैसे जुड़ते हैं']) },
      h('ol', { class: 'hm-flow' }, STEPS.map((s, i) => h('li', {}, h('span', { class: 'hm-n' }, i + 1), h('strong', {}, L(ctx, s[0])), h('small', {}, L(ctx, s[1])))))),
    h('section', { class: 'hm-explore', 'aria-label': L(ctx, ['Explore further', 'आगे देखें']) },
      h('h2', {}, L(ctx, ['Explore on your own', 'स्वयं देखें'])),
      h('ul', {}, EXPLORE.map(([k, t, d]) => h('li', {}, h('button', { class: 'hm-ex', 'data-explore': k, onclick: () => (k === 'ask' ? URV.assistantUI.open(ctx) : ctx.goAny(k)) }, h('strong', {}, L(ctx, t)), h('small', {}, L(ctx, d))))))),
    h('section', { class: 'hm-pilot', id: 'hm-pilot' },
      h('p', {}, h('strong', {}, '₹79.50 ' + L(ctx, ['lakh', 'लाख'])), ' · ', L(ctx, ['90 days', '90 दिन']), ' · ', L(ctx, ['Jaipur-first controlled pilot', 'जयपुर से शुरू होने वाला नियंत्रित पायलट'])),
      h('p', { class: 'hint' }, L(ctx, ['URVARA complements departmental authority; it does not replace it.', 'URVARA विभागीय अधिकार की पूरक है; उसकी जगह नहीं लेती।']))));
};
URV.homeUI = { constellation };
})(typeof globalThis !== 'undefined' ? globalThis : this);
