'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),expanded=require('./expanded-model.cjs'),models=require('./models.cjs'),older=require('./history-2019.json');
const src=path.resolve(__dirname,'../../dashboard/src'),history=require(path.join(src,'farmgraph-nutrient-history.js')),districts=require(path.join(src,'farmgraph-public-data.js')).D.districts;
const J=JSON.stringify,H=b=>crypto.createHash('sha256').update(b).digest('hex');
function init(db,base){
 db.exec(`CREATE TABLE IF NOT EXISTS research_releases(id TEXT PRIMARY KEY, base TEXT NOT NULL, manifest TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY(base) REFERENCES snapshots(id));
 CREATE TABLE IF NOT EXISTS research_periods(release_id TEXT NOT NULL,metric TEXT NOT NULL,period TEXT NOT NULL,unit TEXT NOT NULL,metadata TEXT NOT NULL,PRIMARY KEY(release_id,metric,period),FOREIGN KEY(release_id) REFERENCES research_releases(id));
 CREATE TABLE IF NOT EXISTS research_series(release_id TEXT NOT NULL,base TEXT NOT NULL,point_id TEXT NOT NULL,metric TEXT NOT NULL,period TEXT NOT NULL,value REAL,PRIMARY KEY(release_id,point_id,metric,period),FOREIGN KEY(release_id,metric,period) REFERENCES research_periods(release_id,metric,period),FOREIGN KEY(base,point_id) REFERENCES points(snapshot,id));
 CREATE INDEX IF NOT EXISTS research_series_metric ON research_series(release_id,metric,period);
 CREATE TABLE IF NOT EXISTS research_group_series(release_id TEXT NOT NULL,base TEXT NOT NULL,cluster_id TEXT NOT NULL,metric TEXT NOT NULL,period TEXT NOT NULL,median REAL,n INTEGER NOT NULL,unit TEXT NOT NULL,PRIMARY KEY(release_id,cluster_id,metric,period),FOREIGN KEY(release_id) REFERENCES research_releases(id),FOREIGN KEY(base,cluster_id) REFERENCES clusters(snapshot,id));
 CREATE TABLE IF NOT EXISTS research_history(release_id TEXT NOT NULL,base TEXT NOT NULL,district_id TEXT NOT NULL,year TEXT NOT NULL,n REAL NOT NULL,p REAL NOT NULL,k REAL NOT NULL,total REAL NOT NULL,source TEXT NOT NULL,PRIMARY KEY(release_id,district_id,year),FOREIGN KEY(release_id) REFERENCES research_releases(id),FOREIGN KEY(base,district_id) REFERENCES districts(snapshot,id));
 CREATE TABLE IF NOT EXISTS research_model(release_id TEXT PRIMARY KEY,report TEXT NOT NULL,FOREIGN KEY(release_id) REFERENCES research_releases(id));`);
 const inputs=['farmgraph-chirps3.json','farmgraph-modis-ndvi.json'].map(n=>[n,fs.readFileSync(path.join(src,n))]);const manifest={base,files:Object.fromEntries(inputs.map(([n,b])=>[n,H(b)])),model:H(fs.readFileSync(path.join(__dirname,'expanded-model.cjs'))),history:H(fs.readFileSync(path.join(__dirname,'history-2019.json'))),schema:H(fs.readFileSync(__filename))};const release=H(J(manifest));
 if(db.prepare('SELECT id FROM research_releases WHERE id=?').get(release))return release;
 const rain=JSON.parse(inputs[0][1]),ndvi=JSON.parse(inputs[1][1]),ids=new Set(db.prepare('SELECT id FROM points WHERE snapshot=?').all(base).map(x=>x.id));
 if(ids.size!==3084||rain.pointIds.length!==3084||rain.pointIds.some((id,i)=>id!==ndvi.pointIds[i]||!ids.has(id))||new Set(rain.pointIds).size!==3084||rain.periods.length!==12||ndvi.periods.length!==3)throw Error('Time-series identity or coverage mismatch');
 const datasets=[['rainfall',rain,'mm/month',0,3000],['ndvi',ndvi,'index',-.2,1]];
 db.exec('BEGIN IMMEDIATE');try{
 db.prepare('INSERT INTO research_releases VALUES(?,?,?,?)').run(release,base,J(manifest),new Date().toISOString());
 const period=db.prepare('INSERT INTO research_periods VALUES(?,?,?,?,?)'),point=db.prepare('INSERT INTO research_series VALUES(?,?,?,?,?,?)'),group=db.prepare('INSERT INTO research_group_series VALUES(?,?,?,?,?,?,?,?)');
 for(const [metric,d,unit,min,max] of datasets){for(const p of d.periods){if(p.values.length!==3084||p.values.filter(v=>v!==null).length!==p.valid||p.values.some(v=>v!==null&&(!Number.isFinite(v)||v<min||v>max)))throw Error('Invalid values');period.run(release,metric,p.period,unit,J({...p,values:undefined,dataset:d.dataset,method:d.method,failed:d.failed}));for(let i=0;i<d.pointIds.length;i++)point.run(release,base,d.pointIds[i],metric,p.period,p.values[i])}
 for(const c of d.clusters)for(const [label,v] of Object.entries(c[metric]))group.run(release,base,c.id,metric,label,metric==='rainfall'?v.medianMm:v.medianNDVI,v.n,metric==='rainfall'?'mm/window':'index')}
 const annual=db.prepare('INSERT INTO research_history VALUES(?,?,?,?,?,?,?,?,?)');for(const y of models.panel([older,...history],districts))for(const r of y.rows)annual.run(release,base,r.id,y.year,r.N,r.P,r.K,r.total,y.url);
 db.prepare('INSERT INTO research_model VALUES(?,?)').run(release,J(expanded.report()));db.exec('COMMIT');return release;
 }catch(e){db.exec('ROLLBACK');throw e}
}
function counts(db,r){return Object.fromEntries(['research_periods','research_series','research_group_series','research_history','research_model'].map(t=>[t,db.prepare('SELECT count(*) AS n FROM '+t+' WHERE release_id=?').get(r).n]))}
function point(db,r,id){return db.prepare('SELECT s.metric,s.period,s.value,p.unit,p.metadata FROM research_series s JOIN research_periods p USING(release_id,metric,period) WHERE s.release_id=? AND s.point_id=? ORDER BY metric,period').all(r,id).map(x=>({...x,metadata:JSON.parse(x.metadata)}))}
function cluster(db,r,id){return db.prepare('SELECT metric,period,median,n,unit FROM research_group_series WHERE release_id=? AND cluster_id=? ORDER BY metric,period').all(r,id)}
function model(db,r){return JSON.parse(db.prepare('SELECT report FROM research_model WHERE release_id=?').get(r).report)}
module.exports={init,counts,point,cluster,model};
