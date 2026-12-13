'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const models=require('./models.cjs'),src=path.resolve(__dirname,'../../dashboard/src');
const read=name=>JSON.parse(fs.readFileSync(path.join(src,name),'utf8'));
const data=require(path.join(src,'farmgraph-public-data.js')),geometry=require(path.join(src,'farmgraph-public-geometry.js')),network=require(path.join(src,'farmgraph-public-network.js')),history=require(path.join(src,'farmgraph-nutrient-history.js')),planner=require(path.join(src,'urvara-network-plan.js'));
const json=JSON.stringify,parse=JSON.parse,hash=x=>crypto.createHash('sha256').update(x).digest('hex'),now=()=>new Date().toISOString();
const schema=`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS snapshots(id TEXT PRIMARY KEY, created_at TEXT NOT NULL, manifest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources(snapshot TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, PRIMARY KEY(snapshot,id), FOREIGN KEY(snapshot) REFERENCES snapshots(id));
CREATE TABLE IF NOT EXISTS districts(snapshot TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,metadata TEXT NOT NULL,geometry TEXT NOT NULL, PRIMARY KEY(snapshot,id), FOREIGN KEY(snapshot) REFERENCES snapshots(id));
CREATE TABLE IF NOT EXISTS registry(snapshot TEXT NOT NULL,id TEXT NOT NULL,name TEXT NOT NULL,metadata TEXT NOT NULL, PRIMARY KEY(snapshot,id), FOREIGN KEY(snapshot) REFERENCES snapshots(id));
CREATE TABLE IF NOT EXISTS clusters(snapshot TEXT NOT NULL,id TEXT NOT NULL,district_id TEXT NOT NULL,metadata TEXT NOT NULL, PRIMARY KEY(snapshot,id),FOREIGN KEY(snapshot,district_id) REFERENCES districts(snapshot,id));
CREATE TABLE IF NOT EXISTS points(snapshot TEXT NOT NULL,id TEXT NOT NULL,district_id TEXT NOT NULL,cluster_id TEXT,lon REAL NOT NULL,lat REAL NOT NULL,landcover TEXT NOT NULL,soil TEXT NOT NULL,texture_ok INTEGER CHECK(texture_ok IN(0,1) OR texture_ok IS NULL),PRIMARY KEY(snapshot,id),FOREIGN KEY(snapshot,district_id) REFERENCES districts(snapshot,id),FOREIGN KEY(snapshot,cluster_id) REFERENCES clusters(snapshot,id));
CREATE INDEX IF NOT EXISTS point_bbox ON points(snapshot,lat,lon);
CREATE INDEX IF NOT EXISTS point_cluster ON points(snapshot,cluster_id);
CREATE INDEX IF NOT EXISTS point_district ON points(snapshot,district_id);
CREATE TABLE IF NOT EXISTS annual_nutrients(snapshot TEXT NOT NULL,district_id TEXT NOT NULL,year TEXT NOT NULL,n REAL NOT NULL,p REAL NOT NULL,k REAL NOT NULL,total REAL NOT NULL,source_url TEXT NOT NULL,PRIMARY KEY(snapshot,district_id,year),FOREIGN KEY(snapshot,district_id) REFERENCES districts(snapshot,id));
CREATE TABLE IF NOT EXISTS adjacency(snapshot TEXT NOT NULL,from_id TEXT NOT NULL,to_id TEXT NOT NULL,PRIMARY KEY(snapshot,from_id,to_id),FOREIGN KEY(snapshot,from_id) REFERENCES districts(snapshot,id),FOREIGN KEY(snapshot,to_id) REFERENCES districts(snapshot,id));
CREATE TABLE IF NOT EXISTS model_reports(snapshot TEXT NOT NULL,model_id TEXT NOT NULL,report TEXT NOT NULL,PRIMARY KEY(snapshot,model_id),FOREIGN KEY(snapshot) REFERENCES snapshots(id));
CREATE TABLE IF NOT EXISTS scenarios(id TEXT PRIMARY KEY,snapshot TEXT NOT NULL,idempotency_key TEXT NOT NULL UNIQUE,request_hash TEXT NOT NULL,parameters TEXT NOT NULL,result TEXT NOT NULL,created_at TEXT NOT NULL,FOREIGN KEY(snapshot) REFERENCES snapshots(id));
CREATE TABLE IF NOT EXISTS audit_events(seq INTEGER PRIMARY KEY AUTOINCREMENT,scenario_id TEXT NOT NULL,kind TEXT NOT NULL,at TEXT NOT NULL,payload TEXT NOT NULL,previous_hash TEXT NOT NULL,event_hash TEXT NOT NULL UNIQUE,FOREIGN KEY(scenario_id) REFERENCES scenarios(id));
`;
function open(filename){
 const db=new DatabaseSync(filename);db.exec(schema);return db;
}
function ingest(db){
 const names=['farmgraph-public-data.js','farmgraph-public-geometry.js','farmgraph-public-network.js','farmgraph-nutrient-history.js','farmgraph-worldcover2021.json','farmgraph-soil-ph30s.json','farmgraph-soil-enriched30s.json','urvara-network-plan.js'];
 const manifest=Object.fromEntries(names.map(n=>[n,hash(fs.readFileSync(path.join(src,n)))]));for(const n of ['models.cjs','product_plan.py','store.cjs'])manifest[n]=hash(fs.readFileSync(path.join(__dirname,n)));const snapshot=hash(json(manifest));
 if(db.prepare('SELECT id FROM snapshots WHERE id=?').get(snapshot))return snapshot;
 const sat=read('farmgraph-worldcover2021.json'),soil=read('farmgraph-soil-enriched30s.json'),ph=read('farmgraph-soil-ph30s.json'),rows=data.D.districts,net=network.build(),soilBy=new Map(soil.records.map(r=>[r.id,r])),soilClusters=new Map(soil.clusters.map(r=>[r.id,r]));
 if(!data.validate()||rows.length!==33||sat.records.length!==3084||soilBy.size!==3084||sat.clusters.length!==145||soilClusters.size!==145||ph.records.length!==3084||sat.records.some(r=>!soilBy.has(r.id)))throw Error('Source coverage mismatch');
 const phBy=new Map(ph.records.map(r=>[r.id,r.phh2o]));if(soil.records.some(r=>r.soil.phh2o!==phBy.get(r.id)))throw Error('pH source mismatch');
 db.exec('BEGIN IMMEDIATE');try{
 db.prepare('INSERT INTO snapshots VALUES(?,?,?)').run(snapshot,now(),json(manifest));
 const source=db.prepare('INSERT INTO sources VALUES(?,?,?)');for(const [id,value] of Object.entries({DES:data.D.sources.des,geometry:geometry.source,registry:data.D.sources.registry,soilCard:network.shc,worldcover:{...sat,records:undefined,clusters:undefined},soil:{...soil,records:undefined,clusters:undefined},pH:{...ph,records:undefined,clusters:undefined}}))source.run(snapshot,id,json(value));
 const district=db.prepare('INSERT INTO districts VALUES(?,?,?,?,?)');for(const r of rows){const feature=geometry.geo.features.find(f=>f.properties.name===r.name);if(!feature)throw Error('Geometry mismatch');district.run(snapshot,r.id,r.name,json(r),json(feature))}
 const reg=db.prepare('INSERT INTO registry VALUES(?,?,?,?)');for(const r of network.registry)reg.run(snapshot,'RGAVP:'+r.rgavpId,r.name,json(r));
 const cl=db.prepare('INSERT INTO clusters VALUES(?,?,?,?)');for(const c of sat.clusters)cl.run(snapshot,c.id,c.districtId,json({...c,soil:soilClusters.get(c.id).soil,kind:'MODELED_PLANNING_GROUP'}));
 const point=db.prepare('INSERT INTO points VALUES(?,?,?,?,?,?,?,?,?)');for(const r of sat.records){const s=soilBy.get(r.id);point.run(snapshot,r.id,r.districtId,r.clusterId||null,r.lon,r.lat,json(r),json(s.soil),s.textureClosureOK===null?null:Number(s.textureClosureOK))}
 const annual=db.prepare('INSERT INTO annual_nutrients VALUES(?,?,?,?,?,?,?,?)');for(const y of models.panel(history,rows))for(const r of y.rows)annual.run(snapshot,r.id,y.year,r.N,r.P,r.K,r.total,y.url);
 const edge=db.prepare('INSERT INTO adjacency VALUES(?,?,?)');for(const [a,ns] of Object.entries(net.neighbors))for(const b of ns)edge.run(snapshot,a,b);
 db.prepare('INSERT INTO model_reports VALUES(?,?,?)').run(snapshot,'rolling-nutrient-v1',json(models.evaluate(history,rows)));
 db.exec('COMMIT');return snapshot;
 }catch(e){db.exec('ROLLBACK');throw e}
}
function count(db,snapshot){return Object.fromEntries(['sources','districts','registry','clusters','points','annual_nutrients','adjacency','model_reports'].map(t=>[t,db.prepare('SELECT count(*) AS n FROM '+t+' WHERE snapshot=?').get(snapshot).n]))}
function point(db,s,id){const r=db.prepare('SELECT * FROM points WHERE snapshot=? AND id=?').get(s,id);if(!r)return null;return {...r,landcover:parse(r.landcover),soil:parse(r.soil),kind:'REFERENCE_POINT_NOT_PARCEL'};}
function cluster(db,s,id){const r=db.prepare('SELECT * FROM clusters WHERE snapshot=? AND id=?').get(s,id);if(!r)return null;return {...r,metadata:parse(r.metadata),points:db.prepare('SELECT id,lon,lat,texture_ok FROM points WHERE snapshot=? AND cluster_id=? ORDER BY id').all(s,id)}}
function bbox(db,s,b,limit=500){if(!Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||b[0]>=b[2]||b[1]>=b[3]||b[0]<-180||b[2]>180||b[1]<-90||b[3]>90||!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid bounding box or limit');const rows=db.prepare('SELECT id,district_id,cluster_id,lon,lat,texture_ok FROM points WHERE snapshot=? AND lon BETWEEN ? AND ? AND lat BETWEEN ? AND ? ORDER BY id LIMIT ?').all(s,b[0],b[2],b[1],b[3],limit+1);return {rows:rows.slice(0,limit),truncated:rows.length>limit}}
function audit(db,id,kind,payload){const last=db.prepare('SELECT event_hash FROM audit_events ORDER BY seq DESC LIMIT 1').get(),prev=last?.event_hash||'GENESIS',at=now(),body=json(payload),digest=hash(json([id,kind,at,body,prev]));db.prepare('INSERT INTO audit_events(scenario_id,kind,at,payload,previous_hash,event_hash) VALUES(?,?,?,?,?,?)').run(id,kind,at,body,prev,digest)}
function verifyAudit(db){let prev='GENESIS';const seen=new Set();for(const e of db.prepare('SELECT * FROM audit_events ORDER BY seq').all()){if(e.previous_hash!==prev||hash(json([e.scenario_id,e.kind,e.at,e.payload,prev]))!==e.event_hash||seen.has(e.scenario_id))return false;const r=db.prepare('SELECT * FROM scenarios WHERE id=?').get(e.scenario_id);if(!r)return false;let payload;try{payload=parse(e.payload)}catch{return false}if(payload.snapshot!==r.snapshot||payload.requestHash!==r.request_hash||payload.resultHash!==hash(r.result)||payload.dispatch!==false)return false;const computed=hash(json(e.kind==='PRODUCT_SIMULATION_CREATED'?[r.snapshot,'PRODUCT_KG',parse(r.parameters)]:[r.snapshot,parse(r.parameters)]));if(computed!==r.request_hash)return false;seen.add(e.scenario_id);prev=e.event_hash}return seen.size===db.prepare('SELECT count(*) AS n FROM scenarios').get().n}
function scenario(db,s,key,options){
 if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,128}$/.test(key)||!options||Array.isArray(options)||typeof options!=='object')throw Error('Invalid request');
 const allowed=['season','supplyPct','reservePct','shockPct','disruptionPct','disruptedId','linkPct'];if(Object.keys(options).some(k=>!allowed.includes(k)))throw Error('Unknown scenario option');
 const normalized=Object.fromEntries(Object.keys(options).sort().map(k=>[k,options[k]])),requestHash=hash(json([s,normalized]));
 const old=db.prepare('SELECT * FROM scenarios WHERE idempotency_key=?').get(key);if(old){if(old.request_hash!==requestHash)throw Error('Idempotency conflict');return {...old,result:parse(old.result),reused:true}}
 const rows=db.prepare('SELECT metadata FROM districts WHERE snapshot=? ORDER BY id').all(s).map(r=>parse(r.metadata)),neighbors=Object.fromEntries(rows.map(r=>[r.id,[]]));for(const e of db.prepare('SELECT from_id,to_id FROM adjacency WHERE snapshot=?').all(s))neighbors[e.from_id].push(e.to_id);
 const result=planner.plan(rows,neighbors,normalized),id=crypto.randomUUID(),at=now();
 db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO scenarios VALUES(?,?,?,?,?,?,?)').run(id,s,key,requestHash,json(normalized),json(result),at);audit(db,id,'SIMULATION_CREATED',{snapshot:s,requestHash,resultHash:hash(json(result)),dispatch:false});db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 return {id,snapshot:s,created_at:at,result,reused:false}
}
function productScenario(db,s,key,request,calculate){
 if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,128}$/.test(key)||!request||typeof request!=='object'||Array.isArray(request))throw Error('Invalid request');
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const normalized=canonical(request),requestHash=hash(json([s,'PRODUCT_KG',normalized]));
 const old=db.prepare('SELECT * FROM scenarios WHERE idempotency_key=?').get(key);if(old){if(old.request_hash!==requestHash)throw Error('Idempotency conflict');return {...old,result:parse(old.result),reused:true}}
 const result=calculate(normalized);if(result.kind!=='PRODUCT_DISTRIBUTION_SCENARIO'||result.dispatchAuthorized!==false)throw Error('Invalid solver result');
 const id=crypto.randomUUID(),at=now();
 db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO scenarios VALUES(?,?,?,?,?,?,?)').run(id,s,key,requestHash,json(normalized),json(result),at);audit(db,id,'PRODUCT_SIMULATION_CREATED',{snapshot:s,requestHash,resultHash:hash(json(result)),dispatch:false});db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
 return {id,snapshot:s,created_at:at,result,reused:false}
}
module.exports={open,ingest,count,point,cluster,bbox,scenario,productScenario,verifyAudit,hash};
