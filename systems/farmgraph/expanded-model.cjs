'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),models=require('./models.cjs');
const src=path.resolve(__dirname,'../../dashboard/src'),history=require(path.join(src,'farmgraph-nutrient-history.js')),data=require(path.join(src,'farmgraph-public-data.js')),older=require('./history-2019.json');
function report(){const sums=['N','P','K','publishedTotal'].map(k=>older.rows.reduce((a,r)=>a+r[k],0));assert.deepEqual(sums,older.sums);assert.deepEqual(sums.map((v,i)=>v-older.official[i]),older.delta);
const x=models.evaluate([older,...history],data.D.districts),methods=['persistence','ridge','stateGrowth','medianGrowth','districtGrowth'];
x.sourceDiscrepancies=[{year:older.year,source:older.url,official:older.official,districtSums:older.sums,delta:older.delta,note:older.sourceNote}];
for(const [key,target] of Object.entries(x.targets)){
 const rows=[];const decisions=[];for(let i=0;i<target.folds.length;i++){
  const fold=target.folds[i],prior=target.folds.slice(0,i).flatMap(f=>f.rows),score=m=>prior.reduce((s,r)=>s+Math.abs(r[m]-r.actual),0);
  const chosen=prior.length?[...methods].sort((a,b)=>score(a)-score(b)||methods.indexOf(a)-methods.indexOf(b))[0]:'persistence';
  decisions.push({testYear:fold.testYear,chosen,selectionYears:target.folds.slice(0,i).map(f=>f.testYear),n:prior.length});
  for(const r of fold.rows)rows.push({year:fold.testYear,id:r.id,actual:r.actual,chosen,adaptive:r[chosen]});
 }
 const den=rows.reduce((s,r)=>s+r.actual,0),err=rows.reduce((s,r)=>s+Math.abs(r.actual-r.adaptive),0);target.adaptive={decisions,rows,wape:den?100*err/den:null,mae:err/rows.length,policy:'Choose lowest pooled prior-fold absolute error; first fold uses persistence. No current test outcomes enter selection. Exploratory, not prospective authorization.'};
 target.releaseGate={operational:false,reason:key==='K'?'High historical uncertainty; do not use in operational allocation':'Retrospective dataset; publication lag and operational demand not validated'};
}return x}
if(require.main===module){const x=report(),out=path.join(__dirname,'evidence');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'expanded-model-report.json'),JSON.stringify(x,null,2));for(const [k,v] of Object.entries(x.targets)){assert.deepEqual(v.folds.map(f=>f.trainingPairs),[33,66,99]);assert.deepEqual(v.adaptive.decisions.map(d=>d.n),[0,33,66]);console.log(k,JSON.stringify({pooled:v.pooled,adaptive:v.adaptive.wape,decisions:v.adaptive.decisions}))}console.log('PASS: five historical years, 165 district-years, 99 out-of-time predictions per target; source discrepancy retained')}
module.exports={report};
