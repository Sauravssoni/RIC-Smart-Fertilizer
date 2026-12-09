/* RajSSO Integration Sandbox: a LOCAL demonstration of the PROPOSED Rajasthan single sign-on access flow.
 * This is NOT Rajasthan's official SSO portal and performs no authentication: no credential of any kind is requested, stored or sent,
 * and no server is involved. A "session" is a role choice remembered in this browser. The engine's own permission table is what
 * decides which actions a role may take; that table is demonstration logic, not production access control. */
(function (g) {
'use strict';
const KEY = 'urvara.sso.v1', LAST = 'urvara.sso.last';
/* Fictional personas. role = the engine/workspace role the persona maps to; home = the workspace it opens. */
const PERSONAS = [
  { role: 'state', id: 'DEMO-STATE', en: 'State Agriculture Administrator', hi: 'राज्य कृषि प्रशासक', home: 'work', tag: ['State', 'राज्य'],
    scope: ['State-wide map, forecast risk, intervention priorities, approvals and protected reserves.', 'पूरे राज्य का नक्शा, पूर्वानुमान जोखिम, प्राथमिकताएँ, स्वीकृतियाँ और सुरक्षित भंडार।'] },
  { role: 'district', id: 'DEMO-DISTRICT', en: 'District Agriculture Officer', hi: 'जिला कृषि अधिकारी', home: 'work', tag: ['District', 'जिला'],
    scope: ['Block coverage, local dealers, shortages, recommendations, dealer allocation and soil-evidence exceptions.', 'खंड कवरेज, स्थानीय विक्रेता, कमी, अनुशंसाएँ, विक्रेता आवंटन और मृदा-प्रमाण अपवाद।'] },
  { role: 'warehouse', id: 'DEMO-WAREHOUSE', en: 'Warehouse Manager', hi: 'गोदाम प्रबंधक', home: 'work', tag: ['Warehouse', 'गोदाम'],
    scope: ['Stock by lot, incoming and outgoing movements, approved dispatches, quality holds and reconciliation.', 'लॉट के अनुसार स्टॉक, आवक-जावक, स्वीकृत प्रेषण, गुणवत्ता रोक और मिलान।'] },
  { role: 'dealer', id: 'DEMO-DEALER', en: 'Fertilizer Dealer', hi: 'उर्वरक विक्रेता', home: 'work', tag: ['Dealer', 'विक्रेता'],
    scope: ['Shelf stock, authorised deliveries, receipt, farmer bookings and shelf count.', 'दुकान का स्टॉक, स्वीकृत खेप, प्राप्ति, किसान बुकिंग और गिनती।'] },
  { role: 'qc', id: 'DEMO-QC', en: 'Quality Control Officer', hi: 'गुणवत्ता नियंत्रण अधिकारी', home: 'work', tag: ['Quality', 'गुणवत्ता'],
    scope: ['Inspection queue, flagged lots, laboratory evidence, hold and release decisions, audit history.', 'निरीक्षण कतार, चिह्नित लॉट, प्रयोगशाला प्रमाण, रोक और जारी करने के निर्णय, ऑडिट इतिहास।'] },
  { role: 'research', id: 'DEMO-AGRONOMIST', en: 'Agronomist / Research Officer', hi: 'कृषि वैज्ञानिक / अनुसंधान अधिकारी', home: 'work', tag: ['Research', 'अनुसंधान'],
    scope: ['Soil evidence, crop nutrient requirements, rule references and calculations with their uncertainty. Read only.', 'मृदा प्रमाण, फसल पोषक आवश्यकता, नियम संदर्भ और अनिश्चितता सहित गणना। केवल देखना।'] },
  { role: 'farmer', id: 'DEMO-FARMER', en: 'Farmer', hi: 'किसान', home: 'farmer', tag: ['Farmer', 'किसान'],
    scope: ['Hindi-first service: availability, booking, delivery status, collection and grounded help.', 'हिंदी-प्रथम सेवा: उपलब्धता, बुकिंग, खेप की स्थिति, खाद लेना और जानकारी-आधारित सहायता।'] },
  { role: 'all', id: 'DEMO-EVALUATOR', en: 'Independent Evaluator (read only)', hi: 'स्वतंत्र मूल्यांकनकर्ता (केवल देखना)', home: 'command', tag: ['Evaluator', 'मूल्यांकन'],
    scope: ['Read-only overview of every workspace. An isolated operational demonstration is optional.', 'हर कार्यक्षेत्र का केवल-देखने वाला अवलोकन। अलग सुरक्षित संचालन प्रदर्शन वैकल्पिक है।'] },
];
const byRole = role => PERSONAS.find(p => p.role === role) || null;

/** The proposed production flow, shown separately from the demonstration session. Every step is PROPOSED, none is implemented. */
const PROPOSED_FLOW = [
  { n: 1, en: 'Official sign-in at the State single sign-on', hi: 'राज्य के एकल साइन-ऑन पर आधिकारिक लॉगिन', note: ['Credentials are entered only on the State portal, never here.', 'लॉगिन विवरण केवल राज्य पोर्टल पर भरे जाते हैं, यहाँ कभी नहीं।'] },
  { n: 2, en: 'Signed identity assertion returned to URVARA', hi: 'हस्ताक्षरित पहचान-दावा URVARA को लौटाया जाता है', note: ['Subject, department and posting only. The format is for the State IT department to decide.', 'केवल व्यक्ति, विभाग और पदस्थापन। प्रारूप राज्य आईटी विभाग तय करेगा।'] },
  { n: 3, en: 'URVARA verifies the signature and maps role and district', hi: 'URVARA हस्ताक्षर जाँचकर भूमिका और जिला तय करती है', note: ['Authorisation is decided from an approved role register, not from the browser.', 'अधिकार स्वीकृत भूमिका-पंजी से तय होते हैं, ब्राउज़र से नहीं।'] },
  { n: 4, en: 'Every action is checked on the server and written to the audit trail', hi: 'हर कार्रवाई सर्वर पर जाँची जाती है और ऑडिट में दर्ज होती है', note: ['Needs a production server. This sandbox has none.', 'इसके लिए उत्पादन सर्वर चाहिए। इस सैंडबॉक्स में नहीं है।'] },
];

function create(storage) {
  const read = k => { try { return storage ? storage.getItem(k) : null; } catch (e) { return null; } };
  const write = (k, v) => { try { if (storage) { if (v == null) storage.removeItem(k); else storage.setItem(k, v); } return true; } catch (e) { return false; } };
  const get = () => { try { const o = JSON.parse(read(KEY) || 'null'); return o && o.v === 1 && byRole(o.role) ? o : null; } catch (e) { return null; } };
  const api = {
    get, last: () => { const r = read(LAST); return byRole(r) ? r : null; },
    start(role, now) { const p = byRole(role); if (!p) throw new Error('UNKNOWN_PERSONA'); const prev = get(); write(KEY, JSON.stringify({ v: 1, role, since: prev ? prev.since : (now || Date.now()), simulated: true })); write(LAST, role); return p; },
    /** Ending the session never deletes the shared simulation; it only forgets who is "signed in". */
    exit() { const had = get(); write(KEY, null); return had; },
    restore() { const r = api.last(); return r ? api.start(r) : null; },
    clearAll() { write(KEY, null); write(LAST, null); },
    follow(role) { if (get() && byRole(role)) api.start(role); },
  };
  return api;
}
const api = { KEY, LAST, PERSONAS, PROPOSED_FLOW, byRole, create };
g.URV = g.URV || {}; g.URV.ssoData = api;
g.URV.sso = create((function () { try { return g.localStorage; } catch (e) { return null; } })());
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
