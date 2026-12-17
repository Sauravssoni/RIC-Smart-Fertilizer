import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.join(process.cwd(),'dashboard','src'),name='farmgraph-spectral-compact.json';
const bytes=fs.readFileSync(path.join(root,name)),projection=JSON.parse(bytes),hash=projection.sourceHash,projectionHash=crypto.createHash('sha256').update(bytes).digest('hex'),metricNames=['ndvi','gndvi','ndre','ndmi'];
const world=JSON.parse(fs.readFileSync(path.join(root,'farmgraph-worldcover2021.json'))),w=new Map(world.records.filter(r=>r.clusterId).map(r=>[r.id,r]));
const periods=['2026-winter','2026-monsoon'],ids=new Set(projection.ids),districts=new Set([...w.values()].map(r=>r.districtId)),clusters=new Set([...w.values()].map(r=>r.clusterId));
if(projection.schema!=='spectral-compact-v1'||!/^[a-f0-9]{64}$/.test(hash)||ids.size!==1933||w.size!==1933||projection.ids.length!==1933||projection.ids.some(id=>!w.has(id))||clusters.size!==145||districts.size!==33||projection.periods.length!==2||new Set(projection.periods.map(p=>p.period)).size!==2)throw Error('Incomplete public spectral release');
const records=[];for(const p of projection.periods){if(!periods.includes(p.period)||p.rows.length!==1933)throw Error('Period coverage');for(let i=0;i<p.rows.length;i++){const row=p.rows[i];if(row.length!==7)throw Error('Invalid row');const [ndvi,gndvi,ndre,ndmi,datetime,scene,scl]=row,point=w.get(projection.ids[i]);if([ndvi,gndvi,ndre,ndmi].some(v=>v!==null&&(!Number.isFinite(v)||Math.abs(v)>1))||ndvi!==null&&(!datetime||!Number.isInteger(scene)||!projection.scenes[scene]||![4,5].includes(scl))||ndvi===null&&row.some(v=>v!==null))throw Error('Invalid spectral record');records.push({id:point.id,districtId:point.districtId,clusterId:point.clusterId,lon:point.lon,lat:point.lat,window:p.period,ndvi,features:{gndvi,ndre,ndmi},datetime,item:scene===null?null:projection.scenes[scene],scl})}}
const d={records,coverage:projection.coverage};const get=(r,m)=>m==='ndvi'?r.ndvi:r.features?.[m]??null;
for(const p of periods){const rs=records.filter(r=>r.window===p);for(const m of metricNames)if(rs.filter(r=>get(r,m)!==null).length!==d.coverage[p][m])throw Error('Invalid spectral metric count')}
const scope='PUBLIC_REFERENCE_POINT_SPECTRAL_EVIDENCE_NOT_CROP_OR_PARCEL';
function stats(rs,m){const v=rs.map(r=>get(r,m)).filter(Number.isFinite).sort((a,b)=>a-b),n=v.length;return {requested:rs.length,valid:n,missing:rs.length-n,median:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,min:n?v[0]:null,max:n?v.at(-1):null}}
export function spectralQuery(q){
 const kind=q.get('kind'),metric=q.get('metric')||'ndvi',period=q.get('period')||'2026-monsoon',district=q.get('district')||'all',cluster=q.get('cluster')||'all',id=q.get('id');
 if(!metricNames.includes(metric)||!periods.includes(period)||district!=='all'&&!districts.has(district)||cluster!=='all'&&!clusters.has(cluster))return {status:400,body:{error:'Invalid spectral filters'}};
 const base={scope,sourceHash:hash,projectionHash,metric,period,district,cluster,method:'Nearest native 10 m and 20 m Sentinel-2 pixels, same-scene indices; non-area-weighted reference observations; no crop classification.'};
 if(kind==='spectral-release')return {status:200,body:{...base,points:ids.size,groups:clusters.size,coverage:d.coverage,source:name,rawEvidence:'https://github.com/Sauravssoni/RIC-Smart-Fertilizer/blob/rd/farmgraph-v1-public-data/dashboard/src/farmgraph-sentinel-cropland.json'}};
 if(kind==='spectral-point'){if(!ids.has(id))return {status:404,body:{error:'Unknown cropland reference ID'}};return {status:200,body:{...base,records:d.records.filter(r=>r.id===id)}}}
 const selected=d.records.filter(r=>(district==='all'||r.districtId===district)&&(cluster==='all'||r.clusterId===cluster)),rs=selected.filter(r=>r.window===period);
 if(kind==='spectral-summary')return {status:200,body:{...base,...stats(rs,metric)}};
 if(kind==='spectral-map')return {status:200,body:{...base,...stats(rs,metric),records:rs.map(r=>({id:r.id,districtId:r.districtId,clusterId:r.clusterId,lon:r.lon,lat:r.lat,value:get(r,metric),acquired:r.datetime||null}))}};
 if(kind==='spectral-compare'){const a=selected.filter(r=>r.window==='2026-winter'),b=new Map(selected.filter(r=>r.window==='2026-monsoon').map(r=>[r.id,r])),v=a.filter(r=>Number.isFinite(get(r,metric))&&b.has(r.id)&&Number.isFinite(get(b.get(r.id),metric))).map(r=>get(b.get(r.id),metric)-get(r,metric)).sort((x,y)=>x-y),n=v.length;return {status:200,body:{...base,paired:n,requested:a.length,medianDifference:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,interpretation:'Descriptive matched-point difference; acquisition dates vary, not a controlled crop or seasonal trend inference.'}}}
 return {status:400,body:{error:'Unsupported spectral query'}};
}
