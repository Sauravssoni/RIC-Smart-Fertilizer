'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const src=path.resolve(__dirname,'../../dashboard/src'),filename=path.join(src,'farmgraph-sentinel-cropland.json'),hash=x=>crypto.createHash('sha256').update(x).digest('hex'),J=JSON.stringify;
const metricNames=['ndvi','gndvi','ndre','ndmi'],periods=['2026-winter','2026-monsoon'];
const close=(a,b)=>a===null&&b===null||Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-6;
function refl(a,res){if(!a||a.scale!==.0001||![0,-.1].includes(a.offset)||!Number.isFinite(a.raw)||a.raw<=0||typeof a.url!=='string'||!a.url.startsWith('https://')||a.url.includes('?')||a.resolutionMeters?.length!==2||a.resolutionMeters.some(x=>Math.abs(x-res)>.01))throw Error('Invalid spectral band');const v=a.raw*a.scale+a.offset;if(v<0||v>1.5)throw Error('Invalid reflectance');return v}
function validate(d,w){
 const points=new Map(w.records.filter(p=>p.clusterId).map(p=>[p.id,p]));
 if(points.size!==1933||d.records?.length!==3866||Object.keys(d.shardHashes||{}).length!==12||Object.values(d.shardHashes).some(h=>!/^[a-f0-9]{64}$/.test(h)))throw Error('Incomplete spectral evidence');
 const seen=new Set(),coverage=Object.fromEntries(periods.map(p=>[p,{requested:0,ndvi:0,missing:0,gndvi:0,ndre:0,ndmi:0}]));
 const ratio=(a,b)=>b===null||a+b<=0?null:(a-b)/(a+b);
 for(const r of d.records){const p=points.get(r.id),c=coverage[r.window],key=r.id+'|'+r.window;if(!p||!c||seen.has(key)||['clusterId','districtId','lon','lat'].some(k=>p[k]!==r[k]))throw Error('Spectral identity mismatch');seen.add(key);c.requested++;
 if(r.ndvi===null){if(!r.errors?.length)throw Error('Missing reason');c.missing++;continue}
 const dates=r.window==='2026-winter'?['2026-02-01','2026-02-28']:['2026-09-01','2026-09-30'],day=r.datetime?.slice(0,10);if(!day||day<dates[0]||day>dates[1]||![4,5].includes(r.scl)||!r.item||!r.sclAsset?.startsWith('https://')||r.sclAsset.includes('?')||r.sclResolutionMeters?.length!==2||r.sclResolutionMeters.some(v=>Math.abs(v-20)>.01))throw Error('Scene quality failure');
 const red=refl(r.red,10),nir=refl(r.nir,10);if(!close(r.ndvi,ratio(nir,red)))throw Error('NDVI arithmetic mismatch');c.ndvi++;
 const extras={};for(const [k,res] of [['blue',10],['green',10],['rededge1',20],['swir16',20]]){const a=r.extras?.[k];extras[k]=a===null?null:refl(a,res);if(a!==null&&!close(a.reflectance,extras[k]))throw Error('Extra band mismatch')}
 for(const [k,b] of [['gndvi','green'],['ndre','rededge1'],['ndmi','swir16']]){const v=r.features?.[k];if(!close(v,ratio(nir,extras[b])))throw Error('Index arithmetic mismatch');if(v!==null)c[k]++}
 }
 for(const p of periods){const c=coverage[p];if(c.requested!==1933||c.ndvi<.7*c.requested||Object.keys(c).some(k=>c[k]!==d.coverage?.[p]?.[k]))throw Error('Coverage mismatch')}
 return coverage;
}
function init(db,base){
 db.exec(`CREATE TABLE IF NOT EXISTS spectral_releases(id TEXT PRIMARY KEY,base TEXT NOT NULL,manifest TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(base) REFERENCES snapshots(id));
 CREATE TABLE IF NOT EXISTS spectral_observations(release_id TEXT NOT NULL,base TEXT NOT NULL,point_id TEXT NOT NULL,period TEXT NOT NULL,ndvi REAL,gndvi REAL,ndre REAL,ndmi REAL,acquired TEXT,scene TEXT,metadata TEXT NOT NULL,PRIMARY KEY(release_id,point_id,period),FOREIGN KEY(release_id) REFERENCES spectral_releases(id),FOREIGN KEY(base,point_id) REFERENCES points(snapshot,id));
 CREATE INDEX IF NOT EXISTS spectral_period_idx ON spectral_observations(release_id,period);`);
 if(!fs.existsSync(filename))return null;
 const bytes=fs.readFileSync(filename),d=JSON.parse(bytes),w=JSON.parse(fs.readFileSync(path.join(src,'farmgraph-worldcover2021.json'))),coverage=validate(d,w),manifest={base,sourceHash:hash(bytes),schema:hash(fs.readFileSync(__filename)),coverage,points:1933,slots:3866,scope:'REFERENCE_POINT_SPECTRAL_OBSERVATIONS_NOT_FARMS_OR_CROP_CLASSES'},id=hash(J(manifest));
 if(db.prepare('SELECT id FROM spectral_releases WHERE id=?').get(id))return id;
 db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO spectral_releases VALUES(?,?,?,?)').run(id,base,J(manifest),new Date().toISOString());const add=db.prepare('INSERT INTO spectral_observations VALUES(?,?,?,?,?,?,?,?,?,?,?)');for(const r of d.records)add.run(id,base,r.id,r.window,r.ndvi,r.features?.gndvi??null,r.features?.ndre??null,r.features?.ndmi??null,r.datetime||null,r.item||null,J(r));db.exec('COMMIT');return id}catch(e){db.exec('ROLLBACK');throw e}
}
function release(db,id){if(!id)return {status:'NOT_PUBLISHED',scope:'No verified full cropland release available'};return {id,...JSON.parse(db.prepare('SELECT manifest FROM spectral_releases WHERE id=?').get(id).manifest)}}
function point(db,id,p){if(!id)return [];if(typeof p!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(p))throw Error('Invalid point ID');return db.prepare('SELECT point_id,period,ndvi,gndvi,ndre,ndmi,acquired,scene,metadata FROM spectral_observations WHERE release_id=? AND point_id=? ORDER BY period').all(id,p).map(r=>({...r,metadata:JSON.parse(r.metadata)}))}
function summary(db,id,{period,metric='ndvi',district='all',cluster='all'}){
 if(!id)return {status:'NOT_PUBLISHED',rows:[]};
 if(!periods.includes(period)||!metricNames.includes(metric)||![district,cluster].every(x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,128}$/.test(x)))throw Error('Invalid spectral filter');
 const rows=db.prepare('SELECT o.'+metric+' AS value,p.district_id,p.cluster_id FROM spectral_observations o JOIN points p ON p.snapshot=o.base AND p.id=o.point_id WHERE o.release_id=? AND o.period=? AND (?=\'all\' OR p.district_id=?) AND (?=\'all\' OR p.cluster_id=?) ORDER BY value').all(id,period,district,district,cluster,cluster),v=rows.filter(r=>r.value!==null).map(r=>r.value),n=v.length;
 return {period,metric,district,cluster,requested:rows.length,valid:n,missing:rows.length-n,median:n?(v[Math.floor((n-1)/2)]+v[Math.ceil((n-1)/2)])/2:null,min:n?v[0]:null,max:n?v.at(-1):null,scope:'SAMPLE_STATISTICS_NOT_AREA_WEIGHTED_OR_CROP_CLASSIFICATION'};
}
module.exports={init,release,point,summary,validate};
