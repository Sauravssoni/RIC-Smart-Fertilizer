/* Last-mile distribution vocabulary (EN, HI): dealer allocation, dealer dispatch and receipt, shelf, farmer booking and collection. */
(function (g) {
'use strict';
const D = {
  'nav.access': ['RajSSO sandbox', 'राजसएसओ सैंडबॉक्स'], 'nav.live': ['Live operations replay', 'लाइव संचालन रीप्ले'],
  'role.warehouse': ['Warehouse manager', 'गोदाम प्रबंधक'], 'role.dealer': ['Fertilizer dealer', 'उर्वरक विक्रेता'],
  'act.allocate_dealer': ['Authorise dealer allocation', 'विक्रेता को आवंटन स्वीकृत करें'], 'act.dispatch_dealer': ['Dispatch to dealer', 'विक्रेता को भेजें'],
  'act.close_allocation': ['Close allocation (release the rest)', 'आवंटन बंद करें (शेष मात्रा मुक्त)'], 'act.receive_dealer': ['Record dealer receipt', 'विक्रेता के यहाँ प्राप्ति दर्ज करें'],
  'act.reconcile_shelf': ['Record shelf count', 'दुकान की गिनती दर्ज करें'], 'act.book': ['Book bags', 'बोरियाँ बुक करें'], 'act.collect': ['I collected it', 'मैंने खाद ले ली'], 'act.cancel_booking': ['Cancel booking', 'बुकिंग रद्द करें'],
  'task.DEALER_DISPATCH': ['Dispatch authorised stock to the dealer', 'स्वीकृत स्टॉक विक्रेता को भेजें'], 'task.DEALER_RECEIPT': ['Check and record the delivery', 'आई खेप जाँचकर प्राप्ति दर्ज करें'],
  'reason.ALLOC_UNKNOWN': ['Unknown allocation', 'अज्ञात आवंटन'], 'reason.DTRANSIT_UNKNOWN': ['Unknown dealer delivery', 'अज्ञात विक्रेता खेप'], 'reason.BOOKING_UNKNOWN': ['Unknown booking', 'अज्ञात बुकिंग'],
  'reason.OVER_ALLOCATION': ['More than the warehouse can release for this grade', 'गोदाम इस ग्रेड में इतना नहीं दे सकता'], 'reason.NO_STOCK': ['No releasable stock', 'देने योग्य स्टॉक नहीं है'],
  'reason.BAD_QTY': ['Quantity is not valid', 'मात्रा सही नहीं है'], 'reason.OUT_OF_DISTRICT': ['The dealer is in another district', 'विक्रेता दूसरे जिले का है'],
  'reason.DUPLICATE_BOOKING': ['You already have an open booking for this grade', 'इस ग्रेड की आपकी बुकिंग पहले से खुली है'], 'reason.INSUFFICIENT_SHELF': ['Not enough stock on the dealer shelf', 'विक्रेता की दुकान में पर्याप्त स्टॉक नहीं'],
  'reason.BELOW_BOOKINGS': ['The count is lower than stock already booked', 'गिनती बुक किए जा चुके स्टॉक से कम है'],
  'alloc.status.AUTHORISED': ['Authorised', 'स्वीकृत'], 'alloc.status.PARTIAL': ['Partly sent', 'आंशिक रूप से भेजा'], 'alloc.status.DISPATCHED': ['Fully sent', 'पूरा भेजा गया'], 'alloc.status.CLOSED_SHORT': ['Closed short', 'कम मात्रा पर बंद'], 'alloc.status.CANCELLED': ['Cancelled', 'रद्द'],
  'dt.status.IN_TRANSIT': ['On the way', 'रास्ते में'], 'dt.status.RECEIVED': ['Received in full', 'पूरी प्राप्त'], 'dt.status.PARTIAL_RECEIVED': ['Received in part', 'आंशिक प्राप्त'], 'dt.status.REJECTED': ['Rejected, returned', 'अस्वीकृत, लौटाई गई'],
  'bk.status.BOOKED': ['Booked', 'बुक'], 'bk.status.COLLECTED': ['Collected', 'ले ली गई'], 'bk.status.CANCELLED': ['Cancelled', 'रद्द'],
};
if (g.URV && g.URV.i18n) g.URV.i18n.add(D);
const api = { D };
g.URV = g.URV || {}; g.URV.i18nLm = api;
if (typeof module !== 'undefined' && module.exports) { module.exports = api; try { require('./i18n.js').add(D); } catch (e) { /* ignore */ } }
})(typeof globalThis !== 'undefined' ? globalThis : this);
