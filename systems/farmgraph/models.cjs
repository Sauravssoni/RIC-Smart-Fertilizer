'use strict';
/* Fixed, exploratory per-nutrient rolling-origin evaluation. No future covariates or tuning on test folds. */
const norm=x=>x.toLowerCase().replace(/[^a-z]/g,'').replace(/^sriganganagar$/,'ganganagar');
const sum=a=>a.reduce((s,x)=>s+x,0),mean=a=>sum(a)/a.length,median=a=>{const b=[...a].sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2};
const keys=['N','P','K','total'];
function panel(history,rows){
 const districts=new Map(rows.map(r=>[norm(r.name),r.id]));
 const years=[...history.map(y=>({year:y.year,url:y.url,rows:y.rows.map(r=>({id:districts.get(norm(r.name)),N:r.N,P:r.P,K:r.K,total:r.publishedTotal}))})),{year:'2022-23',url:'https://rajas.rajasthan.gov.in/PDF/11222024122534PMAgriculturalStatistics.pdf',rows:rows.map(r=>{const N=r.kharif.N+r.rabi.N,P=r.kharif.P+r.rabi.P,K=r.kharif.K+r.rabi.K;return {id:r.id,N,P,K,total:N+P+K}})}].sort((a,b)=>a.year.localeCompare(b.year));
 if(years.length<4||years.some(y=>y.rows.length!==33||new Set(y.rows.map(r=>r.id)).size!==33||y.rows.some(r=>!r.id||keys.some(k=>!Number.isFinite(r[k])||r[k]<0))))throw Error('Invalid panel');
 return years;
}
function evaluate(history,rows){
 const years=panel(history,rows),ids=rows.map(r=>r.id),names=new Map(rows.map(r=>[r.id,r.name])),maps=years.map(y=>new Map(y.rows.map(r=>[r.id,r])));
 const result={method:'Fixed penalty 10 log1p change ridge with lag log-level. Historical rolling origin; state, median and district previous-growth baselines. Previous held-out residuals calibrate the following exploratory interval; no exchangeability or prospective coverage claim. No publication lag replay. Total is independently modeled, not the sum of N/P/K predictions.',units:'tonnes of reported nutrients, not fertilizer products',years:years.map(y=>({year:y.year,url:y.url})),targets:{}};
 for(const key of keys){
 const value=(t,id)=>maps[t].get(id)[key],log=x=>Math.log1p(x),delta=(t,id)=>log(value(t,id))-log(value(t-1,id));
 const folds=[];let cal=null;
 for(let t=2;t<years.length;t++){
  const pairs=[];for(let j=1;j<t;j++)for(const id of ids)pairs.push({x:log(value(j-1,id)),y:delta(j,id)});
  const xm=mean(pairs.map(p=>p.x)),ym=mean(pairs.map(p=>p.y)),sd=Math.sqrt(mean(pairs.map(p=>(p.x-xm)**2)))||1;
  const w=sum(pairs.map(p=>(p.x-xm)/sd*(p.y-ym)))/(sum(pairs.map(p=>((p.x-xm)/sd)**2))+10);
  const med=median(ids.map(id=>delta(t-1,id))),stateDelta=Math.log1p(sum(ids.map(id=>value(t-1,id))))-Math.log1p(sum(ids.map(id=>value(t-2,id))));
  const back=ids.map(id=>{const lag=value(t-1,id),actual=value(t,id),project=d=>Math.max(0,Math.expm1(log(lag)+d)),ridge=project(ym+w*(log(lag)-xm)/sd),r={id,name:names.get(id),actual,lag,ridge,persistence:lag,stateGrowth:project(stateDelta),medianGrowth:project(med),districtGrowth:project(delta(t-1,id))};if(cal!==null){r.lower=Math.max(0,Math.expm1(log(ridge)-cal));r.upper=Math.expm1(log(ridge)+cal)}return r});
  const metrics=score(back);
  const interval=cal===null?null:{target:0.9,calibrationYear:years[t-1].year,calibrationN:33,observedCoverage:back.filter(r=>r.actual>=r.lower&&r.actual<=r.upper).length/33,meanWidth:mean(back.map(r=>r.upper-r.lower)),logRadius:cal};
  folds.push({testYear:years[t].year,trainThrough:years[t-1].year,trainingPairs:pairs.length,metrics,interval,rows:back});
  const residual=back.map(r=>Math.abs(log(r.actual)-log(r.ridge))).sort((a,b)=>a-b);cal=residual[Math.min(residual.length-1,Math.ceil((residual.length+1)*.9)-1)];
 }
 result.targets[key]={folds,pooled:score(folds.flatMap(f=>f.rows))};
 }
 return result;
}
function score(rows){const den=sum(rows.map(r=>r.actual));return Object.fromEntries(['ridge','persistence','stateGrowth','medianGrowth','districtGrowth'].map(k=>[k,{mae:mean(rows.map(r=>Math.abs(r[k]-r.actual))),wape:den?100*sum(rows.map(r=>Math.abs(r[k]-r.actual)))/den:null,bias:mean(rows.map(r=>r[k]-r.actual))}]))}
module.exports={panel,evaluate};
