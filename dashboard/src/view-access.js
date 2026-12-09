/* RajSSO Integration Sandbox: choose a fictional demonstration persona and open that role's workspace.
 * Branded as a Syntheon demonstration of a PROPOSED flow. It is not the official portal, asks for no identifier or secret, and sends nothing anywhere. */
(function (g) {
'use strict';
const URV = g.URV, V = URV.views = URV.views || {}, U = URV.ui, { h, badge } = U, T = URV.ssoData;
const L = (ctx, en, hi) => (ctx.lang === 'hi' ? hi : en);

function personaCard(ctx, p) {
  const hi = ctx.lang === 'hi', cur = ctx.role === p.role, sess = ctx.persona, can = Object.keys(URV.engine.ACTIONS).filter(a => URV.engine.ACTIONS[a].roles.includes(p.role));
  return h('li', { class: 'pc' + (cur && sess ? ' on' : '') + (p.role === 'all' ? ' ro' : ''), 'data-persona': p.role },
    h('div', { class: 'pc-h' }, h('span', { class: 'pc-tag' }, hi ? p.tag[1] : p.tag[0]), cur && sess ? badge(L(ctx, 'Current', 'वर्तमान'), 'ok') : null),
    h('h3', {}, hi ? p.hi : p.en), h('p', { class: 'hint' }, hi ? p.scope[1] : p.scope[0]),
    h('p', { class: 'pc-can' }, h('strong', {}, L(ctx, 'May act: ', 'कर सकता है: ')), can.length ? can.map(a => ctx.t('act.' + a)).join(' · ') : L(ctx, 'nothing (read only)', 'कुछ नहीं (केवल देखना)')),
    h('button', { class: 'btn', id: 'sso-' + p.role, type: 'button', onclick: () => ctx.startPersona(p.role) }, L(ctx, 'Continue as this persona', 'इस पात्र के रूप में आगे बढ़ें')),
    p.role === 'all' ? h('button', { class: 'btn sec', id: 'sso-demo', type: 'button', onclick: () => (URV.live ? URV.live.openDemo(ctx) : ctx.goAny('live')) }, L(ctx, 'Open the isolated operational demonstration', 'अलग सुरक्षित संचालन प्रदर्शन खोलें')) : null);
}

V.access = function (ctx) {
  const sess = ctx.persona, cur = T.byRole(ctx.role);
  return h('div', { class: 'sso' },
    h('header', { class: 'sso-h' }, h('p', { class: 'sso-k' }, L(ctx, 'Syntheon demonstration', 'सिंथियॉन प्रदर्शन')),
      h('h2', { id: 'sso-title', class: 'sso-t' }, h('span', { lang: 'en' }, 'RajSSO Integration Sandbox'), ' — ', h('span', { lang: 'hi' }, 'राजस्थान एकल साइन-ऑन का प्रस्तावित प्रदर्शन')),
      h('p', { class: 'sso-warn', id: 'sso-warn', role: 'note' }, h('strong', {}, L(ctx, 'This is not Rajasthan’s official single sign-on portal. ', 'यह राजस्थान का आधिकारिक एकल साइन-ऑन पोर्टल नहीं है। ')),
        L(ctx, 'It asks for no SSO ID, password, OTP or Aadhaar number, uses no government logo, and sends nothing to any server. Pick a fictional persona to see how the proposed access flow would open each role’s workspace.', 'इसमें कोई SSO आईडी, पासवर्ड, ओटीपी या आधार संख्या नहीं माँगी जाती, कोई सरकारी प्रतीक नहीं है और कुछ भी किसी सर्वर को नहीं भेजा जाता। काल्पनिक पात्र चुनकर देखें कि प्रस्तावित प्रवेश-प्रक्रिया हर भूमिका का कार्यक्षेत्र कैसे खोलेगी।')),
      h('p', { class: 'sso-st', id: 'sso-status' }, sess ? [badge(L(ctx, 'Simulated session', 'सिमुलेटेड सत्र'), 'warn'), ' ', L(ctx, 'Working as ', 'कार्यरत: '), h('strong', {}, ctx.lang === 'hi' ? cur.hi : cur.en)] : L(ctx, 'No persona selected. The public link stays open to everyone: you can look around without choosing one.', 'कोई पात्र नहीं चुना। सार्वजनिक लिंक सभी के लिए खुला रहता है: बिना पात्र चुने भी आप देख सकते हैं।'))),
    h('section', { class: 'sso-sec', 'aria-labelledby': 'sso-a' }, h('div', { class: 'sso-sh' }, h('h2', { id: 'sso-a' }, L(ctx, 'Demonstration session', 'प्रदर्शन सत्र')), badge(L(ctx, 'Implemented in this demo', 'इस प्रदर्शन में लागू'), 'ok')),
      h('ul', { class: 'pcs', id: 'sso-cards' }, T.PERSONAS.map(p => personaCard(ctx, p))),
      h('div', { class: 'row sso-act' }, sess ? h('button', { class: 'btn sec', id: 'sso-exit', type: 'button', onclick: () => ctx.exitPersona() }, L(ctx, 'Exit session', 'सत्र समाप्त करें')) : null,
        !sess && ctx.restorable ? null : null, !sess && URV.sso.last() ? h('button', { class: 'btn sec', id: 'sso-restore', type: 'button', onclick: () => ctx.restorePersona() }, L(ctx, 'Restore last persona', 'पिछला पात्र बहाल करें')) : null,
        h('button', { class: 'btn sec', id: 'sso-reset', type: 'button', onclick: () => ctx.confirmReset() }, L(ctx, 'Reset the scenario', 'परिदृश्य रीसेट करें'))),
      h('p', { class: 'hint' }, L(ctx, 'What is real here: a role choice kept in this browser, and the engine’s permission table, which refuses any action the role may not take. What is not: authentication, server-side access control, or any official identity.', 'यहाँ क्या वास्तविक है: इस ब्राउज़र में रखी भूमिका की पसंद, और इंजन की अनुमति-तालिका जो भूमिका के लिए वर्जित कार्रवाई को रोकती है। क्या नहीं है: प्रमाणीकरण, सर्वर-स्तर का अधिकार नियंत्रण या कोई आधिकारिक पहचान।'))),
    h('section', { class: 'sso-sec prop', 'aria-labelledby': 'sso-b' }, h('div', { class: 'sso-sh' }, h('h2', { id: 'sso-b' }, L(ctx, 'Proposed production flow', 'प्रस्तावित उत्पादन प्रक्रिया')), badge(L(ctx, 'Proposed, not implemented', 'प्रस्तावित, लागू नहीं'), 'warn')),
      h('ol', { class: 'flow', id: 'sso-flow' }, T.PROPOSED_FLOW.map(s => h('li', { 'data-step': s.n }, h('span', { class: 'fl-n' }, s.n), h('div', {}, h('strong', {}, ctx.lang === 'hi' ? s.hi : s.en), h('small', {}, ctx.lang === 'hi' ? s.note[1] : s.note[0]))))),
      h('p', { class: 'hint' }, L(ctx, 'Any real integration needs the State IT department’s approval and its own security review. Nothing here claims that approval exists.', 'किसी भी वास्तविक एकीकरण के लिए राज्य आईटी विभाग की स्वीकृति और अपनी सुरक्षा-समीक्षा चाहिए। यहाँ ऐसी स्वीकृति होने का कोई दावा नहीं है।'))));
};
})(typeof globalThis !== 'undefined' ? globalThis : this);
