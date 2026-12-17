'use strict';
/* Candidate survey design only; no farmer/parcel identities, crop labels or field access implied. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'../../dashboard/src'),file=path.join(src,'farmgraph-sentinel-groups.json');
function plan(budget=60){
 if(!Number.isInteger(budget)||budget<35||budget>145)throw Error('Survey budget 35–145 candidate reference locations required');
 const bytes=fs.readFileSync(file),d=JSON.parse(bytes),by=new Map();
 for(const r of d.records){const p=by.get(r.id)||{id:r.id,districtId:r.districtId,clusterId:r.clusterId,lon:r.lon,lat:r.lat,observations:{}};p.observations[r.window]=r.ndvi;by.set(r.id,p)}
 const all=[...by.values()].sort((a,b)=>a.id.localeCompare(b.id)),complete=all.filter(p=>Object.values(p.observations).length===2&&Object.values(p.observations).every(Number.isFinite)),missing=all.filter(p=>!complete.includes(p));
 assert.equal(all.length,145);assert.equal(complete.length,143);assert.equal(missing.length,2);
 const keys=['2026-winter','2026-monsoon'],vector=p=>[...keys.map(k=>p.observations[k]),p.observations[keys[1]]-p.observations[keys[0]],p.lon,p.lat],features=complete.map(vector),mean=keys=>keys.reduce((a,b)=>a+b,0)/keys.length;
 const center=features[0].map((_,i)=>mean(features.map(v=>v[i]))),sd=center.map((m,i)=>Math.sqrt(mean(features.map(v=>(v[i]-m)**2)))||1),standard=p=>vector(p).map((v,i)=>(v-center[i])/sd[i]);
 const vv=new Map(complete.map(p=>[p.id,standard(p)])),dist=(a,b)=>Math.sqrt(vv.get(a.id).reduce((s,v,i)=>s+(v-vv.get(b.id)[i])**2*(i<3?1:.5),0)),selected=[],seen=new Set();
 const choose=(p,reason)=>{if(seen.has(p.id))return;selected.push({...p,reason,cropLabel:null,fieldAccessVerified:false,scope:'CANDIDATE_REFERENCE_LOCATION_NOT_FARM'});seen.add(p.id)};
 for(const p of missing)choose(p,'QUALITY_GAP_REVISIT');
 const districts=[...new Set(all.map(p=>p.districtId))].sort();
 for(const district of districts){const rows=complete.filter(p=>p.districtId===district);if(!rows.length)continue;const score=p=>vv.get(p.id).reduce((s,v)=>s+v*v,0);rows.sort((a,b)=>score(a)-score(b)||a.id.localeCompare(b.id));choose(rows[0],'DISTRICT_COVERAGE')}
 while(selected.length<budget){const base=complete.filter(p=>seen.has(p.id)),remaining=complete.filter(p=>!seen.has(p.id));if(!remaining.length)break;const score=p=>Math.min(...base.map(q=>dist(p,q)));remaining.sort((a,b)=>score(b)-score(a)||a.id.localeCompare(b.id));choose(remaining[0],'SPECTRAL_GEOGRAPHIC_DIVERSITY')}
 const counts=Object.fromEntries([...new Set(selected.map(p=>p.reason))].map(k=>[k,selected.filter(p=>p.reason===k).length]));
 return {kind:'FIELD_VALIDATION_CANDIDATE_PLAN',sourceHash:crypto.createHash('sha256').update(bytes).digest('hex'),budget,selected:selected.length,districts:new Set(selected.map(p=>p.districtId)).size,groups:new Set(selected.map(p=>p.clusterId)).size,counts,method:'Prioritize rejected samples, ensure district coverage using central standardized spectral/geographic features, then greedy maximin diversity. Nonrandom, not representative sampling. No crop label or access implied. Confirm permission, visit timing, actual parcel and crop with authorized ground survey; collect independent spatial and temporal validation labels.',records:selected};
}
if(require.main===module){const d=plan(Number(process.argv[2]||60));assert.equal(d.selected,d.budget);assert.equal(d.districts,33);assert.equal(d.groups,d.selected);assert.equal(d.counts.QUALITY_GAP_REVISIT,2);assert.ok(d.records.every(r=>r.cropLabel===null&&!r.fieldAccessVerified));assert.deepEqual(d,plan(d.budget));const out=path.join(__dirname,'evidence');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'field-validation-candidates.json'),JSON.stringify(d,null,2));console.log('PASS deterministic field validation design',JSON.stringify({selected:d.selected,districts:d.districts,groups:d.groups,counts:d.counts}))}
module.exports={plan};
