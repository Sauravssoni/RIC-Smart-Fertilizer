/* Existing-infrastructure registry for the integration-intelligence workspace.
 * One entry per source rail in adapters.js (SOURCES). Descriptions are our understanding from public material and must be confirmed
 * with each owning department; nothing here claims a live connection. Every sample payload is SYNTHETIC and is built to pass the
 * same validator (adapters.validate) that the simulation engine uses, so the "representative envelope" is a real pipeline run. */
(function (g) {
'use strict';
const firstLot = (s, E) => { try { const l = E.lotsAt(s, E.whOf('JAI'), 'DAP')[0]; return l ? l.id : null; } catch (e) { return null; } };

const RAILS = [
  { id: 'IFMS_DBT', kind: 'SALES_VELOCITY', n: ['iFMS / DBT fertilizer infrastructure', 'iFMS / डीबीटी उर्वरक अवसंरचना'],
    does: ['The department\'s existing process for recording fertilizer sales and stock movement.', 'उर्वरक बिक्री और स्टॉक संचलन दर्ज करने की विभाग की मौजूदा प्रक्रिया।'],
    needs: ['Sales velocity, stock counts and transit status by district, grade and node.', 'जिला, ग्रेड और नोड के अनुसार बिक्री की गति, स्टॉक गणना और परिवहन स्थिति।'],
    derives: ['Short-term demand shifts, stock-versus-ledger mismatches and late-truck exceptions.', 'अल्पकालिक माँग परिवर्तन, स्टॉक-बही अंतर और विलंबित ट्रक अपवाद।'],
    auth: ['Written data-sharing approval and a read-only service credential from the owning department.', 'स्वामी विभाग से लिखित डेटा-साझाकरण अनुमोदन और केवल-पढ़ने योग्य सेवा क्रेडेंशियल।'],
    down: [['command', ['District demand bands and cover days', 'जिला माँग सीमाएँ और कवर दिन']], ['stock', ['Inventory and reconciliation', 'स्टॉक और मिलान']], ['inbox', ['Count-reconcile tasks', 'गणना-मिलान कार्य']]],
    sample: () => ({ districtId: 'JAI', grade: 'DAP', changePct: 22, unit: 'pct' }) },
  { id: 'FFS', kind: 'BOOKINGS', n: ['Fertilizer Facilitation System', 'उर्वरक सुविधा प्रणाली'],
    does: ['The existing channel through which fertilizer bookings and fulfilment are handled.', 'वह मौजूदा माध्यम जिससे उर्वरक बुकिंग और आपूर्ति सँभाली जाती है।'],
    needs: ['Booked quantity by district and grade, in tonnes.', 'जिला और ग्रेड के अनुसार बुक की गई मात्रा, टन में।'],
    derives: ['A booking-led demand signal that arrives ahead of sales.', 'बिक्री से पहले आने वाला बुकिंग-आधारित माँग संकेत।'],
    auth: ['Approval from the system owner for an aggregated, read-only bookings feed.', 'समेकित, केवल-पढ़ने योग्य बुकिंग फ़ीड के लिए प्रणाली स्वामी का अनुमोदन।'],
    down: [['command', ['Demand uncertainty bands', 'माँग अनिश्चितता सीमाएँ']], ['stock', ['Allocation need per district', 'जिलेवार आवंटन आवश्यकता']]],
    sample: () => ({ districtId: 'JAI', grade: 'DAP', qty: 120, unit: 't' }) },
  { id: 'SHC_STCR', kind: 'SOIL_RECORD', n: ['Soil Health Card and approved STCR rules', 'मृदा स्वास्थ्य कार्ड एवं स्वीकृत एसटीसीआर नियम'],
    does: ['Soil test records and the approved soil-test-based crop-requirement rules that guide balanced fertilizer use.', 'मृदा परीक्षण रिकॉर्ड और स्वीकृत मृदा-परीक्षण-आधारित फसल-आवश्यकता नियम, जो संतुलित उर्वरक उपयोग का मार्गदर्शन करते हैं।'],
    needs: ['Soil sample records per farm (sample id, date) and the approved rule table with its version and date.', 'प्रति खेत मृदा नमूना रिकॉर्ड (नमूना क्रमांक, तिथि) और संस्करण व तिथि सहित स्वीकृत नियम तालिका।'],
    derives: ['Soil freshness status, nutrient requirement within the approved rule, and re-test tasks when evidence is stale.', 'मृदा ताज़गी की स्थिति, स्वीकृत नियम के भीतर पोषक आवश्यकता, और साक्ष्य पुराना होने पर पुनः-परीक्षण कार्य।'],
    auth: ['Soil-record access under farmer consent, and the approved rule table in writing from the competent authority. This MVP holds a placeholder rule, not an approved one.', 'किसान की सहमति से मृदा-रिकॉर्ड पहुँच, और सक्षम प्राधिकारी से लिखित स्वीकृत नियम तालिका। इस MVP में स्वीकृत नहीं, केवल प्लेसहोल्डर नियम है।'],
    down: [['models', ['NutrientTwin calculation', 'न्यूट्रिएंटट्विन गणना']], ['graph', ['Soil and rule nodes in FarmGraph', 'फार्मग्राफ में मृदा और नियम नोड']], ['inbox', ['Soil re-test tasks', 'मृदा पुनः-परीक्षण कार्य']]],
    sample: () => ({ caseId: 'CASE-JAI-001', sampleId: 'SYN-SHC-0001' }) },
  { id: 'AGRISTACK_DCS', kind: 'CROP_SOWN_AREA', n: ['AgriStack and Digital Crop Survey', 'एग्रीस्टैक एवं डिजिटल फसल सर्वेक्षण'],
    does: ['Farmer and land registry references and the seasonal survey of what is sown where.', 'किसान और भूमि रजिस्ट्री संदर्भ तथा मौसमी सर्वेक्षण कि कहाँ क्या बोया गया है।'],
    needs: ['Sown area by crop and district first (aggregated); farm-level references only with consent.', 'पहले फसल और जिले के अनुसार बोया गया क्षेत्र (समेकित); खेत-स्तर संदर्भ केवल सहमति से।'],
    derives: ['Farm-level demand add-on from newly sown hectares, and crop context for each farm node.', 'नए बोए हेक्टेयर से खेत-स्तर माँग-वृद्धि और हर खेत नोड के लिए फसल संदर्भ।'],
    auth: ['Data-protection-compliant access, aggregated first; farm-level data only with documented consent.', 'डेटा-संरक्षण अनुपालन वाली पहुँच, पहले समेकित; खेत-स्तर डेटा केवल प्रलेखित सहमति से।'],
    down: [['graph', ['Plot and crop nodes', 'प्लॉट और फसल नोड']], ['command', ['District demand', 'जिला माँग']]],
    sample: () => ({ districtId: 'JAI', crop: 'wheat', newHectares: 400, unit: 'ha' }) },
  { id: 'RAJDHARAA_LGD', kind: 'GEO_REF', n: ['RajDharaa and LGD', 'राजधारा एवं एलजीडी'],
    does: ['The official geographic and administrative reference: districts, blocks, villages and their codes.', 'आधिकारिक भौगोलिक और प्रशासनिक संदर्भ: जिले, ब्लॉक, गाँव और उनके कोड।'],
    needs: ['Canonical codes and names, and official boundaries from the owning source.', 'मानक कोड और नाम, तथा स्वामी स्रोत से आधिकारिक सीमाएँ।'],
    derives: ['Consistent joins across all other sources. In this MVP the reference is validated only; the map uses approximate public coordinates, not official boundaries.', 'अन्य सभी स्रोतों में एकसमान जुड़ाव। इस MVP में संदर्भ केवल सत्यापित होता है; नक्शा अनुमानित सार्वजनिक निर्देशांक उपयोग करता है, आधिकारिक सीमाएँ नहीं।'],
    auth: ['The reference extract or service from the owner; boundaries must come from the official source only.', 'स्वामी से संदर्भ-फ़ाइल या सेवा; सीमाएँ केवल आधिकारिक स्रोत से ही ली जाएँगी।'],
    down: [['graph', ['Geography spine of FarmGraph', 'फार्मग्राफ की भौगोलिक रीढ़']], ['map', ['Map layers', 'नक्शा परतें']]],
    sample: () => ({ districtId: 'JAI', name: 'Jaipur' }) },
  { id: 'IMD_DES', kind: 'RAINFALL_FORECAST', n: ['IMD and agricultural statistics', 'आईएमडी एवं कृषि सांख्यिकी'],
    does: ['Weather outlooks and agricultural statistics published by national and state agencies.', 'राष्ट्रीय और राज्य एजेंसियों द्वारा प्रकाशित मौसम पूर्वानुमान और कृषि सांख्यिकी।'],
    needs: ['District rainfall outlook and crop-area statistics, each with source, publication date, unit and scope.', 'जिला वर्षा पूर्वानुमान और फसल-क्षेत्र सांख्यिकी, हर एक स्रोत, प्रकाशन तिथि, इकाई और दायरे के साथ।'],
    derives: ['A weather-adjusted shift of the district demand band.', 'जिला माँग सीमा का मौसम-आधारित समायोजन।'],
    auth: ['Some series are public. Public data is used only once its source, date, unit and scope are verified; restricted series need written approval. This MVP embeds none of it.', 'कुछ श्रृंखलाएँ सार्वजनिक हैं। सार्वजनिक डेटा तभी उपयोग होगा जब स्रोत, तिथि, इकाई और दायरा सत्यापित हो; प्रतिबंधित श्रृंखलाओं के लिए लिखित अनुमोदन चाहिए। इस MVP में इनमें से कुछ भी सम्मिलित नहीं है।'],
    down: [['command', ['Forecast bands', 'पूर्वानुमान सीमाएँ']], ['graph', ['Weather node', 'मौसम नोड']], ['models', ['DemandCast inputs', 'डिमांडकास्ट इनपुट']]],
    sample: () => ({ districtId: 'JAI', rainfallDevPct: -20, unit: 'pct' }) },
  { id: 'RAJAGRIQC', kind: 'LOT_RESULT', n: ['RajAgriQC and authorised laboratory evidence', 'राजएग्रीक्यूसी एवं अधिकृत प्रयोगशाला साक्ष्य'],
    does: ['Quality sampling and authorised laboratory results for fertilizer lots.', 'उर्वरक लॉट के लिए गुणवत्ता नमूनाकरण और अधिकृत प्रयोगशाला परिणाम।'],
    needs: ['Lot id, sample reference, pass/fail result and date.', 'लॉट क्रमांक, नमूना संदर्भ, उत्तीर्ण/अनुत्तीर्ण परिणाम और तिथि।'],
    derives: ['Lot flags, route exceptions and exclusion of flagged lots from allocation. Clearing a lot stays a human decision.', 'लॉट चिह्न, मार्ग अपवाद और चिह्नित लॉट को आवंटन से बाहर रखना। लॉट मंज़ूर करना मानव निर्णय ही रहता है।'],
    auth: ['A lab-result feed the quality authority has approved; clearance authority is not delegated to software.', 'गुणवत्ता प्राधिकारी द्वारा स्वीकृत प्रयोगशाला-परिणाम फ़ीड; मंज़ूरी का अधिकार सॉफ़्टवेयर को नहीं दिया जाता।'],
    down: [['inbox', ['Quality review tasks', 'गुणवत्ता समीक्षा कार्य']], ['stock', ['Held lots', 'रोके गए लॉट']], ['work', ['Quality officer workspace', 'गुणवत्ता अधिकारी कार्यस्थल']]],
    sample: (s, E) => ({ lotId: firstLot(s, E) || 'LOT-DAP-JAI-A', result: 'PASS', sampleRef: 'SYN-QC-0001' }) },
  { id: 'SEWA_SSO', kind: 'SERVICE_REQUEST', n: ['Raj Sewa Dwaar and SSO', 'राज सेवा द्वार एवं एसएसओ'],
    does: ['The citizen service gateway and single sign-on.', 'नागरिक सेवा प्रवेश-द्वार और एकल साइन-ऑन।'],
    needs: ['Aggregated service-request counts by district and category; real identity and roles through SSO.', 'जिला और श्रेणी के अनुसार समेकित सेवा-अनुरोध संख्या; एसएसओ के माध्यम से वास्तविक पहचान और भूमिकाएँ।'],
    derives: ['Farmer-service demand signals such as availability, soil-report and receipt queries.', 'किसान-सेवा माँग संकेत, जैसे उपलब्धता, मृदा-रिपोर्ट और प्राप्ति संबंधी प्रश्न।'],
    auth: ['SSO onboarding and a service-request feed. Today\'s role preview is not authentication; real role-based access would replace it.', 'एसएसओ ऑनबोर्डिंग और सेवा-अनुरोध फ़ीड। आज का भूमिका पूर्वावलोकन प्रमाणीकरण नहीं है; वास्तविक भूमिका-आधारित पहुँच इसे बदलेगी।'],
    down: [['farmer', ['Farmer view and assistant', 'किसान दृश्य और सहायक']], ['command', ['Service-demand signals', 'सेवा-माँग संकेत']]],
    sample: () => ({ districtId: 'JAI', category: 'AVAILABILITY', count: 40 }) },
];
const byId = id => RAILS.find(r => r.id === id) || null;
/* A deliberately defective copy of a rail's sample, used to show how validation quarantines bad records. */
function defective(rail, payload) {
  const p = Object.assign({}, payload);
  if ('unit' in p) p.unit = 'bags-of-unknown-size'; else { const k = Object.keys(p)[0]; delete p[k]; }
  return p;
}
const api = { RAILS, byId, defective };
g.URV = g.URV || {}; g.URV.railsData = api;
if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
