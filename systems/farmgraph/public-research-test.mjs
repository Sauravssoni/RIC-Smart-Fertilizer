import assert from 'node:assert/strict';
import fs from 'node:fs';
import handler from './public-research.mjs';
const rain=JSON.parse(fs.readFileSync('dashboard/src/farmgraph-chirps3.json')),ndvi=JSON.parse(fs.readFileSync('dashboard/src/farmgraph-modis-ndvi.json')),world=JSON.parse(fs.readFileSync('dashboard/src/farmgraph-worldcover2021.json'));
function get(url,method='GET'){let result;const res={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v},end(s){result=JSON.parse(s)}};handler({url,method},res);return {...res,result}}
const r=get('/api/research');assert.equal(r.statusCode,200);assert.equal(r.result.points,3084);assert.equal(r.result.groups,145);assert.equal(r.result.datasets.rainfall.periods.length,12);assert.equal(r.result.datasets.ndvi.periods.length,3);assert.equal(Object.keys(r.result.datasets.ndvi.failed).length,3);
const id=world.records[50].id,p=get('/api/research?kind=point&id='+id);assert.equal(p.statusCode,200);assert.deepEqual(p.result.series.map(x=>x.value),rain.periods.map(x=>x.values[50]));assert.equal(p.result.release,r.result.release);
const n=get('/api/research?kind=point&metric=ndvi&id='+id);assert.deepEqual(n.result.series.map(x=>x.value),ndvi.periods.map(x=>x.values[50]));
const c=world.clusters[0].id;assert.deepEqual(get('/api/research?kind=cluster&id='+c).result.series,rain.clusters[0].rainfall);assert.equal(get('/api/research?kind=point&id=unknown').statusCode,404);assert.equal(get('/api/research?kind=point&id=../../private').statusCode,400);assert.equal(get('/api/research?kind=inventory').statusCode,400);assert.equal(get('/api/research','POST').statusCode,405);
console.log('PASS public read-only API: exact source values, coverage, provenance, unknown/invalid IDs, write rejection');
