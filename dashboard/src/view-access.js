/* Proposed RajSSO integration sandbox: fictional browser-local personas, no real authentication. */
(function(g){
'use strict';
const key='urvara.demo.persona.v1';
const roles=[
['state','state','work','ST','State agriculture administrator','राज्य कृषि प्रशासक','Forecasts, approvals, reserves','पूर्वानुमान, स्वीकृति, सुरक्षित भंडार'],
['district','district','work','DI','District agriculture officer','जिला कृषि अधिकारी','Local evidence and recommendations','स्थानीय साक्ष्य और अनुशंसा'],
['warehouse','dealer','work','WH','Warehouse manager','गोदाम प्रबंधक','Dispatch and warehouse receipt','प्रेषण और गोदाम प्राप्ति'],
['dealer','dealer','stock','DL','Dealer / logistics preview','विक्रेता / रसद पूर्वावलोकन','Shared logistics permissions; separate dealer receipt is proposed','साझा रसद अनुमतियाँ; विक्रेता की अलग प्राप्ति प्रस्तावित'],
['quality','qc','work','QC','Quality control officer','गुणवत्ता नियंत्रण अधिकारी','Quality holds and review','गुणवत्ता रोक और समीक्षा'],
['research','research','work','AG','Agronomist / research officer','कृषि वैज्ञानिक / अनुसंधान अधिकारी','Read-only soil and research evidence','मृदा और अनुसंधान के साक्ष्य'],
['farmer','farmer','farmer','FR','Farmer service preview','किसान सेवा पूर्वावलोकन','Synthetic availability and enquiries','काल्पनिक उपलब्धता और पूछताछ'],
['evaluator','all','command','EV','Independent evaluator','स्वतंत्र मूल्यांकनकर्ता','Inspect data and optional scripted demonstrations','डेटा देखें और वैकल्पिक अनुकरित प्रदर्शन']
].map(([id,role,route,mark,en,hi,de,dh])=>Object.freeze({id,role,route,mark,en,hi,de,dh}));
Object.freeze(roles);
const get=id=>roles.find(p=>p.id===id)||null,load=(s,r)=>{try{const p=get(s&&s.getItem(key));return p&&p.role===r?p:null}catch(e){return null}},save=(s,id)=>{const p=get(id);if(!p)return null;try{s&&s.setItem(key,p.id)}catch(e){}return p},clear=s=>{try{s&&s.removeItem(key)}catch(e){}};
const A={roles,get,load,save,clear};if(typeof module!=='undefined'&&module.exports)module.exports=A;if(!g.URV)return;g.URV.access=A;
const {h}=g.URV.ui,V=g.URV.views=g.URV.views||{};
V.access=ctx=>{const L=(a,b)=>ctx.lang==='hi'?b:a,st=ctx.state(),active=ctx.persona,E=g.URV.engine;
return h('div',{class:'acx',id:'access-sandbox'},
h('section',{class:'acx-hero'},h('small',{},'SYNTHEON · RAJ-URVARA AI'),h('h1',{},L('RajSSO integration sandbox','राज एसएसओ: प्रस्तावित एकीकरण')),h('p',{},L('Choose a fictional role to enter the operational simulation.','कार्यशील सिमुलेशन में एक काल्पनिक भूमिका चुनें।')),h('p',{class:'acx-note'},L('Demonstration only. Not the official RajSSO portal. No credentials collected. No government connection. Local role preview, not authentication.','केवल प्रदर्शन। आधिकारिक राज एसएसओ पोर्टल नहीं। कोई पासवर्ड या पहचान नहीं ली जाती। सरकारी प्रणाली से जुड़ा नहीं। स्थानीय भूमिका का पूर्वावलोकन, वास्तविक प्रमाणीकरण नहीं।'))),
active?h('div',{class:'acx-current'},h('strong',{},L('Fictional session: ','काल्पनिक सत्र: ')+L(active.en,active.hi)),h('button',{class:'btn sec',id:'access-leave',onclick:()=>ctx.leavePersona()},L('Exit demo session','डेमो सत्र समाप्त करें'))):null,
h('div',{class:'acx-grid'},roles.map(p=>h('button',{type:'button',class:'acx-card','data-persona':p.id,'aria-pressed':String(!!active&&active.id===p.id),onclick:()=>ctx.enterPersona(p.id)},h('span',{class:'acx-mark'},p.mark),h('strong',{},L(p.en,p.hi)),h('span',{class:'acx-desc'},L(p.de,p.dh)),h('small',{},L('Open tasks: ','खुले कार्य: ')+Object.values(st.tasks).filter(x=>x.status==='OPEN'&&x.ownerRole===p.role).length+' · '+L('Engine actions: ','कार्रवाइयाँ: ')+Object.values(E.ACTIONS).filter(x=>x.roles.includes(p.role)).length),h('b',{},L('Enter workspace →','कार्यस्थल खोलें →'))))),
h('section',{class:'acx-hero'},h('h2',{},L('Proposed production identity flow','प्रस्तावित वास्तविक पहचान प्रक्रिया')),h('p',{},L('Authorized RajSSO federation → server-verified identity → departmental role and jurisdiction → server-enforced permissions and audit. Not connected in this demonstration.','अधिकृत राज एसएसओ एकीकरण → सर्वर पर पहचान की पुष्टि → विभागीय भूमिका एवं क्षेत्र → सर्वर पर अनुमति और लेखा-जोखा। इस प्रदर्शन में जुड़ा नहीं है।')),h('button',{class:'btn sec',onclick:()=>ctx.goAny('home')},L('Public overview','सार्वजनिक परिचय'))));};
})(typeof globalThis!=='undefined'?globalThis:this);
