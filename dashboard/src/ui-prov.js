/* Provenance classification used across the product: one consistent, concise label with an expandable explanation.
 * Six classes only. A label never upgrades the status of anything: PROPOSED and SYNTH stay visibly not-live. */
(function (g) {
'use strict';
const KINDS = {
  PUBLIC: { cls: 'prov-public', en: 'Public reference', hi: 'सार्वजनिक संदर्भ', xe: 'Publicly accessible information with a named source, publication date, unit and scope.', xh: 'सार्वजनिक रूप से उपलब्ध जानकारी, जिसका स्रोत, प्रकाशन तिथि, इकाई और दायरा स्पष्ट है।' },
  SYNTH: { cls: 'prov-synth', en: 'Synthetic simulation', hi: 'काल्पनिक सिमुलेशन', xe: 'Fictional operational records used to demonstrate the system. Never official stock, farmer records or government transactions.', xh: 'प्रणाली दिखाने के लिए बनाए गए काल्पनिक संचालन रिकॉर्ड। ये आधिकारिक स्टॉक, किसान रिकॉर्ड या सरकारी लेन-देन नहीं हैं।' },
  IMPL: { cls: 'prov-impl', en: 'Functionally implemented', hi: 'कार्यात्मक रूप से लागू', xe: 'Software behaviour that genuinely executes in this application and has automated tests.', xh: 'ऐसा सॉफ़्टवेयर व्यवहार जो इस एप्लिकेशन में वास्तव में चलता है और जिसके स्वचालित परीक्षण हैं।' },
  LIVE: { cls: 'prov-live', en: 'Live service', hi: 'जीवंत सेवा', xe: 'An external service that genuinely responds, within its verified scope (for example the Syntheon Oracle speech service).', xh: 'ऐसी बाहरी सेवा जो वास्तव में उत्तर देती है, अपने सत्यापित दायरे में (जैसे सिंथियॉन ओरेकल वाक् सेवा)।' },
  PROPOSED: { cls: 'prov-prop', en: 'Proposed integration', hi: 'प्रस्तावित एकीकरण', xe: 'Needs written authorisation and access from the data-owning department. Not connected and not claimed as live.', xh: 'डेटा स्वामी विभाग की लिखित अनुमति और पहुँच आवश्यक है। जुड़ा हुआ नहीं है और जीवंत होने का दावा नहीं है।' },
  PLANNED: { cls: 'prov-plan', en: 'Planned / research', hi: 'योजनाबद्ध / अनुसंधान', xe: 'Future development and scientific validation. Not implemented and not verified.', xh: 'भविष्य का विकास और वैज्ञानिक सत्यापन। लागू या सत्यापित नहीं है।' },
};
const ORDER = ['PUBLIC', 'SYNTH', 'IMPL', 'LIVE', 'PROPOSED', 'PLANNED'];

function chip(ctx, kind, note) {
  const h = g.URV.ui.h, k = KINDS[kind], hi = ctx.lang === 'hi';
  if (!k) return null;
  return h('span', { class: 'prov ' + k.cls, 'data-prov': kind, title: hi ? k.xh : k.xe }, hi ? k.hi : k.en, note ? h('span', { class: 'prov-note' }, ' · ' + note) : null);
}
function legend(ctx) {
  const h = g.URV.ui.h, hi = ctx.lang === 'hi';
  return h('details', { class: 'prov-legend', id: 'prov-legend' }, h('summary', {}, hi ? 'स्रोत लेबल का अर्थ' : 'What the source labels mean'),
    h('dl', {}, ORDER.flatMap(k => [h('dt', {}, chip(ctx, k)), h('dd', {}, hi ? KINDS[k].xh : KINDS[k].xe)])));
}
const api = { KINDS, ORDER, chip, legend };
g.URV = g.URV || {}; g.URV.prov = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
