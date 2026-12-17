'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{server}=require('./server.cjs'),sat=require('./satellite-store.cjs');
const src=path.resolve(__dirname,'../../dashboard/src'),world=JSON.parse(fs.readFileSync(path.join(src,'farmgraph-worldcover2021.json'))),points=new Map(world.records.map(r=>[r.id,r])),pilot=JSON.parse(fs.readFileSync(path.join(src,'farmgraph-sentinel-pilot.json')));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'farmgraph-satellite-')),token='local-satellite-test-not-a-secret';
(async()=>{const s=server({filename:path.join(dir,'db.sqlite'),token});await new Promise(r=>s.api.listen(0,'127.0.0.1',r));try{
 const base='http://127.0.0.1:'+s.api.address().port,get=async q=>{const r=await fetch(base+q,{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,200);return r.json()};
 const m=await get('/v1/research/satellite');assert.equal(m.coverage.pilot.valid,24);assert.equal(m.coverage.pilot.points,12);assert.equal(sat.init(s.db,s.snapshot),m.id);
 const id=pilot.records[0].id,obs=await get('/v1/research/satellite/point?id='+encodeURIComponent(id));assert.deepEqual(obs.filter(r=>r.study==='pilot').map(r=>r.metadata),pilot.records.filter(r=>r.id===id).sort((a,b)=>a.window.localeCompare(b.window)));
 assert.equal((await fetch(base+'/v1/research/satellite')).status,401);assert.equal(s.db.prepare('PRAGMA foreign_key_check').all().length,0);
 const tampered=structuredClone(pilot);tampered.records[0].ndvi+=.1;assert.throws(()=>sat.validate(tampered,points,{count:24,windows:2,groupCoverage:false}),/NDVI calculation/);
 if(m.coverage.groups){assert.equal(m.coverage.groups.slots,290);assert.equal(m.coverage.groups.groups,145);assert.equal(m.coverage.groups.valid+m.coverage.groups.missing,290);assert.equal(s.db.prepare("SELECT count(*) AS n FROM satellite_observations WHERE release_id=? AND study='groups'").get(m.id).n,290)}
 const out=path.join(__dirname,'evidence');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'satellite-verification.json'),JSON.stringify({...m,status:'PASS'},null,2));console.log('PASS satellite immutable release, source arithmetic, authenticated query and tamper rejection',JSON.stringify(m.coverage));
 }finally{await new Promise(r=>s.api.close(r));fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
