/* Navigation labels for the evaluator-experience views (EN, HI). View text itself uses inline English/Hindi pairs. */
(function (g) {
'use strict';
const D = {
  'nav.home': ['Overview', 'अवलोकन'], 'nav.story': ['90-second tour', '90 सेकंड की यात्रा'], 'nav.twin': ['Farm digital twin', 'खेत का डिजिटल ट्विन'],
  'nav.rails': ['Existing systems', 'मौजूदा प्रणालियाँ'],
  'nav.activity': ['Automation & activity', 'स्वचालन एवं गतिविधि'],
  'fa.voice.shared': ['Speaking uses the same RAJ-NUTRI assistant as the rest of this site: you agree first, your voice becomes text you can correct, and nothing is sent until you press Ask. The text is an unverified machine transcript.', 'बोलकर पूछना इस साइट के अन्य भागों जैसा ही राज-न्यूट्री सहायक उपयोग करता है: पहले आप सहमति देते हैं, आपकी आवाज़ ऐसे पाठ में बदलती है जिसे आप सुधार सकते हैं, और "पूछें" दबाने तक कुछ नहीं भेजा जाता। यह पाठ असत्यापित मशीन लिप्यंतरण है।'],
  'fa.voice.open': ['Ask by voice (RAJ-NUTRI)', 'बोलकर पूछें (राज-न्यूट्री)'],
};
if (g.URV && g.URV.i18n) g.URV.i18n.add(D);
const api = { D };
g.URV = g.URV || {}; g.URV.i18nEv = api;
if (typeof module !== 'undefined' && module.exports) { module.exports = api; try { require('./i18n.js').add(D); } catch (e) { /* ignore */ } }
})(typeof globalThis !== 'undefined' ? globalThis : this);
