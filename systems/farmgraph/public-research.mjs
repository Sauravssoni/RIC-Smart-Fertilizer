import {summarize} from './evidence-assistant.mjs';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
const root=path.join(process.cwd(),'dashboard','src');
const files=['farmgraph-worldcover2021.json','farmgraph-chirps3.json','farmgraph-modis-ndvi.json'];
const bytes=files.map(n=>fs.readFileSync(path.join(root,n)));
const [world,rain,ndvi]=bytes.map(b=>JSON.parse(b));
const digest=x=>crypto.createHash('sha256').update(x).digest('hex');
const manifest=Object.fromEntries(files.map((n,i)=>[n,digest(bytes[i])]));
const release=digest(JSON.stringify(manifest));
const ids=new Map(world.records.map((r,i)=>[r.id,i]));
const groups=new Map(world.clusters.map(c=>[c.id,c]));
if(ids.size!==3084||groups.size!==145||[rain,ndvi].some(d=>d.pointIds.length!==3084||d.pointIds.some((id,i)=>world.records[i].id!==id)||d.periods.some(p=>p.values.length!==3084||p.values.filter(v=>v!==null).length!==p.valid)))throw Error('Public source mismatch');
const datasets={rainfall:rain,ndvi};
const scope='PUBLIC_HISTORICAL_RESEARCH_NOT_OPERATIONAL';
const safe=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x);
const reply=(res,status,body)=>{res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control',status===200?'public, max-age=60, s-maxage=300':'no-store');res.end(JSON.stringify(body))};
export default function handler(req,res){
 if(req.method!=='GET'){res.setHeader('Allow','GET');return reply(res,405,{error:'Read-only public research API'})}
 const u=new URL(req.url,'https://public.invalid'),kind=u.searchParams.get('kind')||'release',id=u.searchParams.get('id'),metric=u.searchParams.get('metric')||'rainfall';
 if(!Object.hasOwn(datasets,metric))return reply(res,400,{error:'Unsupported metric'});
 const d=datasets[metric],base={release,scope,metric,dataset:d.dataset,method:d.method,sourceDocs:d.sourceDocs};
 if(kind==='release')return reply(res,200,{release,scope,manifest,points:ids.size,groups:groups.size,datasets:Object.fromEntries(Object.entries(datasets).map(([k,v])=>[k,{dataset:v.dataset,periods:v.periods.map(p=>({period:p.period,valid:p.valid})),failed:v.failed}]))});
 if(kind==='summary'){const district=u.searchParams.get('district')||'all',period=u.searchParams.get('period'),compare=u.searchParams.get('compare'),lang=u.searchParams.get('lang')||'hi';const known=new Set([...d.periods.map(x=>x.period),...Object.keys(d.failed||{})]);if(!safe(district)||!known.has(period)||(compare&&!known.has(compare))||!['hi','en'].includes(lang))return reply(res,400,{error:'Unsupported district, period or language'});try{return reply(res,200,{release,scope,...summarize({world,dataset:d,metric,district,period,compare,lang})})}catch{return reply(res,400,{error:'Unknown district'})}}
 if(!safe(id))return reply(res,400,{error:'Valid public reference ID required'});
 if(kind==='point'){const i=ids.get(id);if(i===undefined)return reply(res,404,{error:'Unknown reference point'});return reply(res,200,{...base,point:world.records[i],series:d.periods.map(p=>({period:p.period,value:p.values[i],source:p.source||p.sources})),failed:d.failed,group:d.clusters.find(c=>c.id===world.records[i].clusterId)||null})}
 if(kind==='cluster'){if(!groups.has(id))return reply(res,404,{error:'Unknown planning group'});return reply(res,200,{...base,group:groups.get(id),series:d.clusters.find(c=>c.id===id)?.[metric]||{},failed:d.failed})}
 return reply(res,400,{error:'Unsupported query'});
}
