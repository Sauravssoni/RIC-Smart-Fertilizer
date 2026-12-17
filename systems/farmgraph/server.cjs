'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),store=require('./store.cjs');
const {spawnSync}=require('node:child_process');
function productSolve(request){const p=spawnSync(process.env.FARMGRAPH_PYTHON||'python3',[path.join(__dirname,'product_plan.py')],{input:JSON.stringify(request),encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});if(p.error)throw Error('Product solver unavailable or timed out');if(p.status!==0){let msg='Product scenario rejected';try{msg=JSON.parse(p.stderr.trim()).error||msg}catch{}throw Error(msg)}return JSON.parse(p.stdout)}
const ops=require('./operations.cjs'),inventory=require('./inventory.cjs'),research=require('./research-series.cjs'),satellite=require('./satellite-store.cjs'),spectral=require('./spectral-store.cjs'),labels=require('./crop-labels.cjs'),training=require('./training-cohort.cjs'),phenology=require('./phenology-store.cjs');
function server({filename,token,operatorToken,reviewerToken}){
 if(typeof token!=='string'||token.length<24)throw Error('Local API token must contain at least 24 characters');
 if(operatorToken!==undefined&&(typeof operatorToken!=='string'||operatorToken.length<24||operatorToken===token))throw Error('Distinct operator token required');
 if(reviewerToken!==undefined&&(typeof reviewerToken!=='string'||reviewerToken.length<24||reviewerToken===token||reviewerToken===operatorToken))throw Error('Distinct reviewer token required');
 const db=store.open(filename),snapshot=store.ingest(db);ops.init(db);inventory.init(db);labels.init(db);const release=research.init(db,snapshot),satelliteRelease=satellite.init(db,snapshot),spectralRelease=spectral.init(db,snapshot),phenologyRelease=phenology.init(db,snapshot);db.exec('PRAGMA busy_timeout=5000');
 const respond=(res,status,value)=>{const body=JSON.stringify(value);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body)};
 const matches=(req,secret)=>{if(!secret)return false;const s=Buffer.from(req.headers.authorization||''),t=Buffer.from('Bearer '+secret);return s.length===t.length&&crypto.timingSafeEqual(s,t)};
 const body=async req=>{let size=0,parts=[];for await(const b of req){size+=b.length;if(size>65536)throw Error('Request too large');parts.push(b)}return JSON.parse(Buffer.concat(parts).toString('utf8'))};
 const api=http.createServer(async(req,res)=>{
  if(req.method==='GET'&&['/workbench','/workbench.js','/review','/review.js'].includes(req.url)){const script=req.url.endsWith('.js');res.writeHead(200,{'Content-Type':script?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});return res.end(fs.readFileSync(path.join(__dirname,req.url.startsWith('/review')?(script?'review.js':'review.html'):(script?'workbench.js':'workbench.html'))))}
  const isOperator=matches(req,operatorToken),isReviewer=matches(req,reviewerToken);if(!isOperator&&!isReviewer&&!matches(req,token))return respond(res,401,{error:'Unauthorized'});
  try{
   const u=new URL(req.url,'http://localhost'),p=u.pathname,method=req.method;
   if(p.startsWith('/v1/review/')){
    if(!isReviewer)return respond(res,403,{error:'Reviewer role required'});
    if(method==='GET'&&p==='/v1/review/crop-labels')return respond(res,200,labels.list(db));
    if(method==='GET'&&p==='/v1/review/training-cohort')return respond(res,200,training.cohort(db,{asOf:u.searchParams.get('asOf'),limit:Number(u.searchParams.get('limit')||500)}));
    if(method==='GET'&&p==='/v1/review/readiness')return respond(res,200,labels.readiness(db));
    if(method==='POST'&&p.startsWith('/v1/review/crop-labels/')){if(!String(req.headers['content-type']||'').startsWith('application/json'))return respond(res,415,{error:'JSON required'});const a=labels.review(db,req.headers['idempotency-key'],decodeURIComponent(p.slice('/v1/review/crop-labels/'.length)),await body(req));return respond(res,a.reused?200:201,a)}
    return respond(res,404,{error:'Not found'});
   }
   if(isReviewer)return respond(res,403,{error:'Reviewer scope only'});
   if(p.startsWith('/v1/ops/')){
    if(!isOperator)return respond(res,403,{error:'Operator role required'});
    if(method==='POST'){
      if(!String(req.headers['content-type']||'').startsWith('application/json'))return respond(res,415,{error:'JSON required'});
      const b=await body(req),key=req.headers['idempotency-key'];
      if(p==='/v1/ops/parcels/import'||p==='/v1/ops/observations/import'){const a=ops.importBatch(db,key,b,p.includes('/parcels/')?'PARCEL_BOUNDARIES':'PARCEL_OBSERVATIONS');return respond(res,a.reused?200:201,a)}
      if(p==='/v1/ops/inventory/import'){const a=inventory.importSnapshot(db,key,b);return respond(res,a.reused?200:201,a)}
      if(p==='/v1/ops/inventory/plan'){const a=inventory.plan(db,snapshot,key,b.inventoryId);return respond(res,a.reused?200:202,a)}
      if(p==='/v1/ops/crop-labels'){const a=labels.submit(db,key,b);return respond(res,a.reused?200:201,a)}
      if(p==='/v1/ops/jobs'){const a=ops.enqueue(db,snapshot,key,b);return respond(res,a.reused?200:202,a)}
    }
    if(method==='GET'&&p==='/v1/ops/crop-labels')return respond(res,200,labels.list(db));
    if(method==='GET'&&p==='/v1/ops/inventory')return respond(res,200,inventory.list(db));
    if(method==='GET'&&p==='/v1/ops/parcels'){const b=u.searchParams.get('bbox');if(!b)throw Error('bbox required');return respond(res,200,ops.parcels(db,u.searchParams.get('source'),b.split(',').map(Number),Number(u.searchParams.get('limit')||100)))}
    if(method==='GET'&&p==='/v1/ops/observations')return respond(res,200,ops.observations(db,u.searchParams.get('source'),u.searchParams.get('parcel'),Number(u.searchParams.get('limit')||100)));
    if(method==='GET'&&p.startsWith('/v1/ops/jobs/')){const j=ops.job(db,decodeURIComponent(p.slice(13)));return respond(res,j?200:404,j||{error:'Not found'})}
    if(method==='GET'&&p==='/v1/ops/audit')return respond(res,200,{valid:ops.verifyEvents(db),events:db.prepare('SELECT * FROM ops_events ORDER BY seq DESC LIMIT 200').all()});
    return respond(res,404,{error:'Not found'});
   }
   if(method==='GET'&&p==='/health')return respond(res,200,{status:'ok',snapshot,scope:'LOCAL_RESEARCH_ONLY',counts:store.count(db,snapshot),auditValid:store.verifyAudit(db)});
   if(method==='GET'&&p==='/v1/sources')return respond(res,200,db.prepare('SELECT id,metadata FROM sources WHERE snapshot=? ORDER BY id').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})));
   if(method==='GET'&&p==='/v1/districts')return respond(res,200,db.prepare('SELECT id,name,metadata FROM districts WHERE snapshot=? ORDER BY name').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})));
   if(method==='GET'&&p==='/v1/registry')return respond(res,200,{basis:'REGISTRY_ONLY_NO_GEOGRAPHIC_CROSSWALK',rows:db.prepare('SELECT id,name FROM registry WHERE snapshot=? ORDER BY name').all(snapshot)});
   if(method==='GET'&&p==='/v1/points'){const b=u.searchParams.get('bbox');if(!b)throw Error('bbox required');return respond(res,200,store.bbox(db,snapshot,b.split(',').map(Number),Number(u.searchParams.get('limit')||500)))}
   if(method==='GET'&&p.startsWith('/v1/points/')){const value=store.point(db,snapshot,decodeURIComponent(p.slice(11)));return respond(res,value?200:404,value||{error:'Not found'})}
   if(method==='GET'&&p.startsWith('/v1/clusters/')){const value=store.cluster(db,snapshot,decodeURIComponent(p.slice(13)));return respond(res,value?200:404,value||{error:'Not found'})}
   if(method==='GET'&&p==='/v1/clusters'){return respond(res,200,db.prepare('SELECT id,district_id,metadata FROM clusters WHERE snapshot=? ORDER BY id').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})))}
   if(method==='GET'&&p==='/v1/research/phenology')return respond(res,200,phenology.release(db,phenologyRelease));
   if(method==='GET'&&p==='/v1/research/phenology/point')return respond(res,200,phenology.point(db,phenologyRelease,u.searchParams.get('id')));
   if(method==='GET'&&p==='/v1/research/spectral')return respond(res,200,spectral.release(db,spectralRelease));
   if(method==='GET'&&p==='/v1/research/spectral/point')return respond(res,200,spectral.point(db,spectralRelease,u.searchParams.get('id')));
   if(method==='GET'&&p==='/v1/research/spectral/summary')return respond(res,200,spectral.summary(db,spectralRelease,{period:u.searchParams.get('period'),metric:u.searchParams.get('metric')||'ndvi',district:u.searchParams.get('district')||'all',cluster:u.searchParams.get('cluster')||'all'}));
   if(method==='GET'&&p==='/v1/research/satellite')return respond(res,200,satellite.release(db,satelliteRelease));
   if(method==='GET'&&p==='/v1/research/satellite/coverage')return respond(res,200,satellite.coverage(db,satelliteRelease,u.searchParams.get('study')||'pilot'));
   if(method==='GET'&&p==='/v1/research/satellite/point')return respond(res,200,satellite.observations(db,satelliteRelease,u.searchParams.get('id')));
   if(method==='GET'&&p==='/v1/research/release')return respond(res,200,{release,base:snapshot,counts:research.counts(db,release)});
   if(method==='GET'&&p==='/v1/research/point'){const id=u.searchParams.get('id');return respond(res,200,research.point(db,release,id))}
   if(method==='GET'&&p==='/v1/research/cluster'){const id=u.searchParams.get('id');return respond(res,200,research.cluster(db,release,id))}
   if(method==='GET'&&p==='/v1/models/expanded-nutrient-v2')return respond(res,200,research.model(db,release));
   if(method==='GET'&&p==='/v1/models/rolling-nutrient-v1'){const r=db.prepare('SELECT report FROM model_reports WHERE snapshot=? AND model_id=?').get(snapshot,'rolling-nutrient-v1');return respond(res,200,JSON.parse(r.report))}
   if(method==='GET'&&p==='/v1/history'){const id=u.searchParams.get('district');return respond(res,200,db.prepare('SELECT district_id,year,n,p,k,total,source_url FROM annual_nutrients WHERE snapshot=? AND district_id=? ORDER BY year').all(snapshot,id))}
   if(method==='POST'&&p==='/v1/scenarios'){if(!String(req.headers['content-type']||'').startsWith('application/json'))return respond(res,415,{error:'JSON required'});const b=await body(req);const a=store.scenario(db,snapshot,req.headers['idempotency-key'],b);return respond(res,a.reused?200:201,a)}
   if(method==='POST'&&p==='/v1/product-scenarios'){if(!String(req.headers['content-type']||'').startsWith('application/json'))return respond(res,415,{error:'JSON required'});const b=await body(req);const a=store.productScenario(db,snapshot,req.headers['idempotency-key'],b,productSolve);return respond(res,a.reused?200:201,a)}
   if(method==='GET'&&p.startsWith('/v1/scenarios/')){const r=db.prepare('SELECT * FROM scenarios WHERE id=?').get(decodeURIComponent(p.slice(14)));return respond(res,r?200:404,r?{...r,parameters:JSON.parse(r.parameters),result:JSON.parse(r.result)}:{error:'Not found'})}
   if(method==='GET'&&p==='/v1/audit')return respond(res,200,{valid:store.verifyAudit(db),events:db.prepare('SELECT * FROM audit_events ORDER BY seq').all()});
   return respond(res,404,{error:'Not found'});
  }catch(e){const message=String(e.message||'Invalid request');return respond(res,message==='Idempotency conflict'?409:400,{error:message})}
 });
 api.on('close',()=>db.close());return {api,db,snapshot};
}
if(require.main===module){const filename=process.env.FARMGRAPH_DB||path.join(__dirname,'data','farmgraph.sqlite');fs.mkdirSync(path.dirname(filename),{recursive:true});const {api,snapshot}=server({filename,token:process.env.FARMGRAPH_API_TOKEN,operatorToken:process.env.FARMGRAPH_OPERATOR_TOKEN,reviewerToken:process.env.FARMGRAPH_REVIEWER_TOKEN});api.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('FarmGraph local research API '+snapshot+' at '+api.address().port))}
module.exports={server};
