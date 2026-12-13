'use strict';
const http=require('node:http'),path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),store=require('./store.cjs');
const {spawnSync}=require('node:child_process');
function productSolve(request){const p=spawnSync(process.env.FARMGRAPH_PYTHON||'python3',[path.join(__dirname,'product_plan.py')],{input:JSON.stringify(request),encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024});if(p.error)throw Error('Product solver unavailable or timed out');if(p.status!==0){let msg='Product scenario rejected';try{msg=JSON.parse(p.stderr.trim()).error||msg}catch{}throw Error(msg)}return JSON.parse(p.stdout)}
function server({filename,token}){
 if(typeof token!=='string'||token.length<24)throw Error('Local API token must contain at least 24 characters');
 const db=store.open(filename),snapshot=store.ingest(db);
 const respond=(res,status,value)=>{const body=JSON.stringify(value);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body)};
 const authorize=req=>{const s=Buffer.from(req.headers.authorization||''),t=Buffer.from('Bearer '+token);return s.length===t.length&&crypto.timingSafeEqual(s,t)};
 const body=async req=>{let size=0,parts=[];for await(const b of req){size+=b.length;if(size>65536)throw Error('Request too large');parts.push(b)}return JSON.parse(Buffer.concat(parts).toString('utf8'))};
 const api=http.createServer(async(req,res)=>{
  if(!authorize(req))return respond(res,401,{error:'Unauthorized'});
  try{
   const u=new URL(req.url,'http://localhost'),p=u.pathname,method=req.method;
   if(method==='GET'&&p==='/health')return respond(res,200,{status:'ok',snapshot,scope:'LOCAL_RESEARCH_ONLY',counts:store.count(db,snapshot),auditValid:store.verifyAudit(db)});
   if(method==='GET'&&p==='/v1/sources')return respond(res,200,db.prepare('SELECT id,metadata FROM sources WHERE snapshot=? ORDER BY id').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})));
   if(method==='GET'&&p==='/v1/districts')return respond(res,200,db.prepare('SELECT id,name,metadata FROM districts WHERE snapshot=? ORDER BY name').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})));
   if(method==='GET'&&p==='/v1/registry')return respond(res,200,{basis:'REGISTRY_ONLY_NO_GEOGRAPHIC_CROSSWALK',rows:db.prepare('SELECT id,name FROM registry WHERE snapshot=? ORDER BY name').all(snapshot)});
   if(method==='GET'&&p==='/v1/points'){const b=u.searchParams.get('bbox');if(!b)throw Error('bbox required');return respond(res,200,store.bbox(db,snapshot,b.split(',').map(Number),Number(u.searchParams.get('limit')||500)))}
   if(method==='GET'&&p.startsWith('/v1/points/')){const value=store.point(db,snapshot,decodeURIComponent(p.slice(11)));return respond(res,value?200:404,value||{error:'Not found'})}
   if(method==='GET'&&p.startsWith('/v1/clusters/')){const value=store.cluster(db,snapshot,decodeURIComponent(p.slice(13)));return respond(res,value?200:404,value||{error:'Not found'})}
   if(method==='GET'&&p==='/v1/clusters'){return respond(res,200,db.prepare('SELECT id,district_id,metadata FROM clusters WHERE snapshot=? ORDER BY id').all(snapshot).map(r=>({...r,metadata:JSON.parse(r.metadata)})))}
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
if(require.main===module){const filename=process.env.FARMGRAPH_DB||path.join(__dirname,'data','farmgraph.sqlite');fs.mkdirSync(path.dirname(filename),{recursive:true});const {api,snapshot}=server({filename,token:process.env.FARMGRAPH_API_TOKEN});api.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('FarmGraph local research API '+snapshot+' at '+api.address().port))}
module.exports={server};
