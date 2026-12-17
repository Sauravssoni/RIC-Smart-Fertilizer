'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'../../dashboard/src'),hash=x=>crypto.createHash('sha256').update(x).digest('hex'),J=JSON.stringify;
function validate(d,points,{count,windows,groupCoverage}){
 if(!d||d.records.length!==count||Object.keys(d.windows).length!==windows||new Set(d.records.map(r=>r.id+'|'+r.window)).size!==count)throw Error('Satellite record identity mismatch');
 const unique=new Set(),groups=new Set();let valid=0;
 for(const r of d.records){const p=points.get(r.id);if(!p||!p.clusterId||p.districtId!==r.districtId||p.lon!==r.lon||p.lat!==r.lat||!Object.hasOwn(d.windows,r.window)||(r.clusterId&&r.clusterId!==p.clusterId))throw Error('Satellite point mismatch');unique.add(r.id);groups.add(p.clusterId);if(r.ndvi===null){if(!Array.isArray(r.errors)||!r.errors.length)throw Error('Missing reason required');continue}
 const [start,end]=d.windows[r.window].split('/');if(!r.datetime||r.datetime.slice(0,10)<start||r.datetime.slice(0,10)>end||![4,5].includes(r.scl)||!r.item||!r.sclAsset||r.sclAsset.includes('?')||!Array.isArray(r.sclResolutionMeters)||r.sclResolutionMeters.some(v=>Math.abs(v-20)>.01))throw Error('Invalid scene evidence');
 const values=[r.red,r.nir].map(a=>{if(!a||a.scale!==.0001||![0,-.1].includes(a.offset)||!Number.isFinite(a.raw)||a.raw<=0||!a.url||a.url.includes('?')||!Array.isArray(a.resolutionMeters)||a.resolutionMeters.some(v=>Math.abs(v-10)>.01))throw Error('Invalid spectral metadata');const v=a.raw*a.scale+a.offset;if(v<0||v>1.5)throw Error('Reflectance range');return v});
 const [red,nir]=values;if(red+nir<=0||!Number.isFinite(r.ndvi)||Math.abs(r.ndvi-(nir-red)/(nir+red))>1e-6)throw Error('NDVI calculation mismatch');valid++;
 }
 if(valid!==d.valid||unique.size!==count/windows||(groupCoverage&&groups.size!==unique.size)||valid/count<.7)throw Error('Satellite coverage mismatch');
 return {slots:count,valid,missing:count-valid,points:unique.size,groups:groups.size};
}
function init(db,base){
 db.exec(`CREATE TABLE IF NOT EXISTS satellite_releases(id TEXT PRIMARY KEY,base TEXT NOT NULL,manifest TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(base) REFERENCES snapshots(id));
 CREATE TABLE IF NOT EXISTS satellite_observations(release_id TEXT NOT NULL,base TEXT NOT NULL,point_id TEXT NOT NULL,study TEXT NOT NULL,period TEXT NOT NULL,ndvi REAL,acquired TEXT,scene TEXT,metadata TEXT NOT NULL,PRIMARY KEY(release_id,point_id,study,period),FOREIGN KEY(release_id) REFERENCES satellite_releases(id),FOREIGN KEY(base,point_id) REFERENCES points(snapshot,id));
 CREATE INDEX IF NOT EXISTS satellite_by_study ON satellite_observations(release_id,study,period);`);
 const inputs=[['pilot','farmgraph-sentinel-pilot.json',24,false]];if(fs.existsSync(path.join(src,'farmgraph-sentinel-groups.json')))inputs.push(['groups','farmgraph-sentinel-groups.json',290,true]);
 const data=inputs.map(([study,file,count,groupCoverage])=>{const bytes=fs.readFileSync(path.join(src,file));return {study,file,count,groupCoverage,bytes,d:JSON.parse(bytes)}});
 const world=JSON.parse(fs.readFileSync(path.join(src,'farmgraph-worldcover2021.json'))),points=new Map(world.records.map(r=>[r.id,r]));
 const manifest={base,schema:hash(fs.readFileSync(__filename)),files:Object.fromEntries(data.map(x=>[x.file,hash(x.bytes)])),coverage:Object.fromEntries(data.map(x=>[x.study,validate(x.d,points,{count:x.count,windows:2,groupCoverage:x.groupCoverage})]))};const release=hash(J(manifest));
 if(db.prepare('SELECT id FROM satellite_releases WHERE id=?').get(release))return release;
 db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO satellite_releases VALUES(?,?,?,?)').run(release,base,J(manifest),new Date().toISOString());const add=db.prepare('INSERT INTO satellite_observations VALUES(?,?,?,?,?,?,?,?,?)');for(const x of data)for(const r of x.d.records)add.run(release,base,r.id,x.study,r.window,r.ndvi,r.datetime||null,r.item||null,J(r));db.exec('COMMIT');return release}catch(e){db.exec('ROLLBACK');throw e}
}
function release(db,id){const r=db.prepare('SELECT manifest FROM satellite_releases WHERE id=?').get(id);return {id,...JSON.parse(r.manifest),scope:'REFERENCE_POINT_OBSERVATIONS_NOT_FARM_OR_GROUP_CONDITION'}}
function observations(db,id,pointId){if(typeof pointId!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(pointId))throw Error('Invalid point ID');return db.prepare('SELECT study,period,ndvi,acquired,scene,metadata FROM satellite_observations WHERE release_id=? AND point_id=? ORDER BY study,period').all(id,pointId).map(r=>({...r,metadata:JSON.parse(r.metadata)}))}
function coverage(db,id,study){if(!['pilot','groups'].includes(study))throw Error('Unknown study');const rows=db.prepare('SELECT o.period,o.ndvi,p.district_id,p.cluster_id FROM satellite_observations o JOIN points p ON p.snapshot=o.base AND p.id=o.point_id WHERE o.release_id=? AND o.study=? ORDER BY o.period,p.district_id,p.cluster_id').all(id,study);const out=new Map();for(const r of rows){const key=r.period+'|'+r.district_id,x=out.get(key)||{period:r.period,district:r.district_id,requested:0,valid:0,groups:new Set(),values:[]};x.requested++;x.groups.add(r.cluster_id);if(r.ndvi!==null){x.valid++;x.values.push(r.ndvi)}out.set(key,x)}return {study,scope:'SAMPLE_COVERAGE_NOT_DISTRICT_CONDITION',rows:[...out.values()].map(({groups,values,...r})=>{values.sort((a,b)=>a-b);const n=values.length;return {...r,groups:groups.size,missing:r.requested-r.valid,medianSampleNDVI:n?(values[Math.floor((n-1)/2)]+values[Math.ceil((n-1)/2)])/2:null}}),limitations:'Nonrandom locations and varying acquisition dates; sample medians do not represent district or group-wide vegetation condition.'}}
module.exports={init,release,observations,coverage,validate};
