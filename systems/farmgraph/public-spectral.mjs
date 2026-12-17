import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root=path.join(process.cwd(),'dashboard','src'),name='farmgraph-sentinel-cropland.json';
const bytes=fs.readFileSync(path.join(root,name)),d=JSON.parse(bytes),hash=crypto.createHash('sha256').update(bytes).digest('hex'),metricNames=['ndvi','gndvi','ndre','ndmi'];
const periods=['2026-winter','2026-monsoon'],ids=new Set(d.records.map(r=>r.id)),districts=new Set(d.records.map(r=>r.districtId)),clusters=new Set(d.records.map(r=>r.clusterId));
const get=(r,m)=>m==='ndvi'?r.ndvi:r.features?.[m]??null;
if(d.records.length!==3866||ids.size!==1933||clusters.size!==145||districts.size!==33||new Set(d.records.map(r=>r.id+'|'+r.window)).size!==3866)throw Error('Incomplete public spectral release');
for(const p of periods){const rs=d.records.filter(r=>r.window===p);if(rs.length!==1933)throw Error('Period coverage');for(const m of metricNames){if(rs.some(r=>get(r,m)!==null&&(!Number.isFinite(get(r,m))||Math.abs(get(r,m))>1))||rs.filter(r=>get(r,m)!==null).length!==d.coverage[p][m])throw Error('Invalid spectral metric')}}
const scope='PUBLIC_REFERENCE_POINT_SPECTRAL_EVIDENCE_NOT_CROP_OR_PARCEL';
function stats(rs,m){const v=rs.map(r=>get(r,m)).filter(Number.isFinite).sort((a,b)=>a-b),n=v.length;return {requested:rs.length,valid:n,missing:rs.length-n,median:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,min:n?v[0]:null,max:n?v.at(-1):null}}
export function spectralQuery(q){
 const kind=q.get('kind'),metric=q.get('metric')||'ndvi',period=q.get('period')||'2026-monsoon',district=q.get('district')||'all',cluster=q.get('cluster')||'all',id=q.get('id');
 if(!metricNames.includes(metric)||!periods.includes(period)||district!=='all'&&!districts.has(district)||cluster!=='all'&&!clusters.has(cluster))return {status:400,body:{error:'Invalid spectral filters'}};
 const base={scope,sourceHash:hash,metric,period,district,cluster,method:'Nearest native 10 m and 20 m Sentinel-2 pixels, same-scene indices; non-area-weighted reference observations; no crop classification.'};
 if(kind==='spectral-release')return {status:200,body:{...base,points:ids.size,groups:clusters.size,coverage:d.coverage,source:name}};
 if(kind==='spectral-point'){if(!ids.has(id))return {status:404,body:{error:'Unknown cropland reference ID'}};return {status:200,body:{...base,records:d.records.filter(r=>r.id===id)}}}
 const selected=d.records.filter(r=>(district==='all'||r.districtId===district)&&(cluster==='all'||r.clusterId===cluster)),rs=selected.filter(r=>r.window===period);
 if(kind==='spectral-summary')return {status:200,body:{...base,...stats(rs,metric)}};
 if(kind==='spectral-map')return {status:200,body:{...base,...stats(rs,metric),records:rs.map(r=>({id:r.id,districtId:r.districtId,clusterId:r.clusterId,lon:r.lon,lat:r.lat,value:get(r,metric),acquired:r.datetime||null}))}};
 if(kind==='spectral-compare'){const a=selected.filter(r=>r.window==='2026-winter'),b=new Map(selected.filter(r=>r.window==='2026-monsoon').map(r=>[r.id,r])),v=a.filter(r=>Number.isFinite(get(r,metric))&&b.has(r.id)&&Number.isFinite(get(b.get(r.id),metric))).map(r=>get(b.get(r.id),metric)-get(r,metric)).sort((x,y)=>x-y),n=v.length;return {status:200,body:{...base,paired:n,requested:a.length,medianDifference:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,interpretation:'Descriptive matched-point difference; acquisition dates vary, not a controlled crop or seasonal trend inference.'}}}
 return {status:400,body:{error:'Unsupported spectral query'}};
}
