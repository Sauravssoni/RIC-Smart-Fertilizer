/* RajSSO Integration Sandbox: a dedicated gateway where a visitor picks a FICTIONAL officer seat and lands in that seat's working application.
 * Branded as a Syntheon simulation of a PROPOSED integration. It is not the official portal, asks for no identifier or secret, shows no
 * government emblem, and sends nothing anywhere. Choosing a seat is the whole "sign-in". The anonymous visitor never has to use it. */
(function (g) {
'use strict';
const URV = g.URV, V = URV.views = URV.views || {}, U = URV.ui, { h, badge } = U, T = URV.ssoData, O = URV.officers;
const L = (ctx, en, hi) => (ctx.lang === 'hi' ? hi : en);

function seatCard(ctx, p) {
  const i = ctx.lang === 'hi' ? 1 : 0, o = O.officerOf(p.role), cur = ctx.role === p.role && ctx.persona, ev = p.role === 'all';
  const can = Object.keys(URV.engine.ACTIONS).filter(a => URV.engine.ACTIONS[a].roles.includes(p.role) && !(o.hideCan || []).includes(a)), shown = can.slice(0, 5);
  return h('li', { class: 'pc oc' + (cur ? ' on' : '') + (ev ? ' ro' : ''), 'data-persona': p.role },
    h('div', { class: 'oc-top' }, h('span', { class: 'oc-av', 'aria-hidden': 'true' }, o.name[i].slice(0, 1)), h('div', { class: 'oc-who' }, h('h3', {}, o.name[i]), h('p', { class: 'oc-des' }, o.desig[i])),
      h('span', { class: 'oc-lvl' }, o.level[i])),
    h('p', { class: 'oc-unit hint' }, o.unit[i]),
    h('p', { class: 'oc-ids' }, h('span', { class: 'ofc-chip j' }, h('small', {}, L(ctx, 'Jurisdiction', 'अधिकार-क्षेत्र')), ' ', o.juris.label[i]), h('span', { class: 'ofc-chip' }, h('small', {}, L(ctx, 'Fictional seat', 'काल्पनिक सीट')), ' ', o.ref)),
    h('p', { class: 'oc-open' }, h('strong', {}, L(ctx, 'Opens: ', 'खुलता है: ') + o.app[i] + '. '), o.entry[i]),
    h('p', { class: 'pc-can' }, h('strong', {}, L(ctx, 'May act: ', 'कर सकता है: ')), can.length ? shown.map(a => ctx.t('act.' + a)).join(' · ') + (can.length > shown.length ? ' · +' + (can.length - shown.length) : '') : L(ctx, 'nothing (read only)', 'कुछ नहीं (केवल देखना)')),
    h('details', { class: 'oc-no' }, h('summary', {}, L(ctx, 'What this seat cannot do', 'यह सीट क्या नहीं कर सकती')), h('ul', {}, o.cannot.map(c => h('li', {}, c[i])))),
    h('div', { class: 'oc-act' }, h('button', { class: 'btn', id: 'sso-' + p.role, type: 'button', onclick: () => ctx.startPersona(p.role) }, (cur ? L(ctx, 'Return to ', 'लौटें: ') : L(ctx, 'Enter ', 'प्रवेश: ')) + o.app[i]),
      ev ? h('button', { class: 'btn sec', id: 'sso-demo', type: 'button', onclick: () => (URV.live ? URV.live.openDemo(ctx) : ctx.goAny('live')) }, L(ctx, 'Open the isolated operational demonstration', 'अलग सुरक्षित संचालन प्रदर्शन खोलें')) : null));
}

V.access = function (ctx) {
  const sess = ctx.persona, i = ctx.lang === 'hi' ? 1 : 0, o = O.officerOf(ctx.role), home = sess ? T.byRole(ctx.role).home : 'command';
  return h('div', { class: 'sso gw' },
    h('header', { class: 'sso-h gw-hero' },
      h('div', { class: 'gw-hero-in' }, h('p', { class: 'sso-k' }, L(ctx, 'Syntheon demonstration of a proposed integration', 'प्रस्तावित एकीकरण का सिंथियॉन प्रदर्शन')),
        h('h1', { id: 'sso-title', class: 'sso-t' }, h('span', { lang: 'en' }, 'RajSSO Integration Sandbox'), h('span', { class: 'sso-t2', lang: 'hi' }, 'राजस्थान एकल साइन-ऑन का प्रस्तावित प्रदर्शन')),
        h('p', { class: 'gw-lead' }, L(ctx, 'Choose a fictional officer seat and step straight into that officer’s working application. The seat decides the jurisdiction, the controls and the first screen. Everything runs on one shared simulation, so what one seat does, the next seat sees.', 'एक काल्पनिक अधिकारी सीट चुनें और सीधे उस अधिकारी के कार्य-एप्लिकेशन में जाएँ। सीट से अधिकार-क्षेत्र, नियंत्रण और पहली स्क्रीन तय होती है। सब कुछ एक साझा सिमुलेशन पर चलता है, इसलिए एक सीट का किया अगली सीट को दिखता है।')),
        h('p', { class: 'sso-warn', id: 'sso-warn', role: 'note' }, h('strong', {}, L(ctx, 'This is not Rajasthan’s official single sign-on portal. ', 'यह राजस्थान का आधिकारिक एकल साइन-ऑन पोर्टल नहीं है। ')),
          L(ctx, 'It asks for no SSO ID, password, OTP or Aadhaar number, uses no government logo, and sends nothing to any server. The officers, offices and reference numbers are fictional.', 'इसमें कोई SSO आईडी, पासवर्ड, ओटीपी या आधार संख्या नहीं माँगी जाती, कोई सरकारी प्रतीक नहीं है और कुछ भी किसी सर्वर को नहीं भेजा जाता। अधिकारी, कार्यालय और संदर्भ संख्याएँ काल्पनिक हैं।')),
        h('p', { class: 'sso-st', id: 'sso-status' }, sess ? [badge(L(ctx, 'Simulated session', 'सिमुलेटेड सत्र'), 'warn'), ' ', L(ctx, 'Working as ', 'कार्यरत: '), h('strong', {}, o.name[i] + ', ' + o.app[i])] : L(ctx, 'No persona selected. The public link stays open to everyone: you can look around without choosing one.', 'कोई पात्र नहीं चुना। सार्वजनिक लिंक सभी के लिए खुला रहता है: बिना पात्र चुने भी आप देख सकते हैं।')),
        h('div', { class: 'row gw-cta' }, h('button', { class: 'btn gw-primary', id: 'sso-anon', type: 'button', onclick: () => ctx.goAny(home) }, sess ? L(ctx, 'Continue in my workspace', 'अपने कार्यक्षेत्र में जारी रखें') : L(ctx, 'Look around without signing in', 'बिना साइन-इन के देखें')),
          sess ? h('button', { class: 'btn gw-ghost', id: 'sso-exit', type: 'button', onclick: () => ctx.exitPersona() }, L(ctx, 'Exit session', 'सत्र समाप्त करें')) : null))),
    h('section', { class: 'sso-sec', 'aria-labelledby': 'sso-a' }, h('div', { class: 'sso-sh' }, h('h2', { id: 'sso-a' }, L(ctx, 'Demonstration session: choose an officer seat', 'प्रदर्शन सत्र: अधिकारी सीट चुनें')), badge(L(ctx, 'Implemented in this demo', 'इस प्रदर्शन में लागू'), 'ok')),
      h('p', { class: 'hint' }, L(ctx, 'No credential is asked for. Choosing a seat is the whole sign-in, and it is remembered in this browser only.', 'कोई क्रेडेंशियल नहीं माँगा जाता। सीट चुनना ही पूरा साइन-इन है और यह केवल इस ब्राउज़र में याद रहता है।')),
      h('ul', { class: 'pcs ocs', id: 'sso-cards' }, T.PERSONAS.map(p => seatCard(ctx, p))),
      h('div', { class: 'row sso-act' }, !sess && URV.sso.last() ? h('button', { class: 'btn sec', id: 'sso-restore', type: 'button', onclick: () => ctx.restorePersona() }, L(ctx, 'Restore last persona', 'पिछला पात्र बहाल करें')) : null,
        h('button', { class: 'btn sec', id: 'sso-reset', type: 'button', onclick: () => ctx.confirmReset() }, L(ctx, 'Reset the scenario', 'परिदृश्य रीसेट करें'))),
      h('p', { class: 'hint' }, L(ctx, 'What is real here: a seat choice kept in this browser, the jurisdiction applied to what the seat can see and change, and the engine’s permission table, which refuses any action the role may not take. What is not: authentication, server-side access control, or any official identity.', 'यहाँ क्या वास्तविक है: इस ब्राउज़र में रखी सीट की पसंद, सीट के देखने और बदलने पर लागू अधिकार-क्षेत्र, और इंजन की अनुमति-तालिका जो भूमिका के लिए वर्जित कार्रवाई को रोकती है। क्या नहीं है: प्रमाणीकरण, सर्वर-स्तर का अधिकार नियंत्रण या कोई आधिकारिक पहचान।'))),
    h('section', { class: 'sso-sec prop', 'aria-labelledby': 'sso-b' }, h('div', { class: 'sso-sh' }, h('h2', { id: 'sso-b' }, L(ctx, 'Proposed production flow', 'प्रस्तावित उत्पादन प्रक्रिया')), badge(L(ctx, 'Proposed, not implemented', 'प्रस्तावित, लागू नहीं'), 'warn')),
      h('ol', { class: 'flow', id: 'sso-flow' }, T.PROPOSED_FLOW.map(s => h('li', { 'data-step': s.n }, h('span', { class: 'fl-n' }, s.n), h('div', {}, h('strong', {}, ctx.lang === 'hi' ? s.hi : s.en), h('small', {}, ctx.lang === 'hi' ? s.note[1] : s.note[0]))))),
      h('p', { class: 'hint' }, L(ctx, 'Any real integration needs the State IT department’s approval and its own security review. Nothing here claims that approval exists.', 'किसी भी वास्तविक एकीकरण के लिए राज्य आईटी विभाग की स्वीकृति और अपनी सुरक्षा-समीक्षा चाहिए। यहाँ ऐसी स्वीकृति होने का कोई दावा नहीं है।'))));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
