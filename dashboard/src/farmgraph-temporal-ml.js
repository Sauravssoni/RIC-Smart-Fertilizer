/* Four-year historical annual nutrient model. Fixed ridge penalty 10, rolling-origin evaluation. */
(function(g){'use strict';
function temporal(history,districts){
 const norm=x=>x.toLowerCase().replace(/[^a-z]/g,"").replace(/^sriganganagar$/,"ganganagar");
 const sum=x=>x.N+x.P+x.K;
 const series=[...history.map(y=>({year:y.year,rows:y.rows.map(r=>({name:r.name,value:r.publishedTotal})),official:y.official[3],delta:y.delta[3],url:y.url})),{year:"2022-23",rows:districts.map(r=>({name:r.name,value:sum(r.kharif)+sum(r.rabi)})),official:1839050,delta:0,url:"https://rajas.rajasthan.gov.in/PDF/11222024122534PMAgriculturalStatistics.pdf"}].sort((a,b)=>a.year.localeCompare(b.year));
 const ids=districts.map(r=>norm(r.name)),maps=series.map(s=>new Map(s.rows.map(r=>[norm(r.name),r.value])));
 if(series.length!==4||maps.some(m=>m.size!==33||ids.some(id=>!Number.isFinite(m.get(id))||m.get(id)<=0)))throw Error("history coverage");
 for(const s of series){s.delta=s.rows.reduce((a,r)=>a+r.value,0)-s.official;}
 const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
 // log-change ridge regression with lag log-level, fixed shrinkage to avoid chasing noise.
 function fit(pairs){const x=pairs.map(p=>Math.log(p.lag)),y=pairs.map(p=>Math.log(p.next/p.lag)),xm=mean(x),ym=mean(y),sd=Math.sqrt(mean(x.map(v=>(v-xm)**2)))||1,z=x.map(v=>(v-xm)/sd);const w=z.reduce((s,v,i)=>s+v*(y[i]-ym),0)/(z.reduce((s,v)=>s+v*v,0)+10);return lag=>lag*Math.exp(ym+w*(Math.log(lag)-xm)/sd);}
 const folds=[];
 for(let t=2;t<series.length;t++){const pairs=[];for(let k=1;k<t;k++)for(const id of ids)pairs.push({lag:maps[k-1].get(id),next:maps[k].get(id)});const predict=fit(pairs),rows=districts.map(r=>{const id=norm(r.name),lag=maps[t-1].get(id);return {id:r.id,name:r.name,actual:maps[t].get(id),persistence:lag,ridge:predict(lag)};});const score=key=>({mae:mean(rows.map(r=>Math.abs(r[key]-r.actual))),wape:100*rows.reduce((s,r)=>s+Math.abs(r[key]-r.actual),0)/rows.reduce((s,r)=>s+r.actual,0)});folds.push({testYear:series[t].year,trainingThrough:series[t-1].year,trainingPairs:pairs.length,rows,ridge:score("ridge"),persistence:score("persistence")});}
 const rows=folds.flatMap(f=>f.rows),score=key=>({mae:mean(rows.map(r=>Math.abs(r[key]-r.actual))),wape:100*rows.reduce((s,r)=>s+Math.abs(r[key]-r.actual),0)/rows.reduce((s,r)=>s+r.actual,0)});
 return {series,folds,pooled:{ridge:score("ridge"),persistence:score("persistence")},method:"Rolling-origin one-year-ahead historical evaluation, published annual nutrient tonnes. Only earlier years' nutrient totals are model inputs. No future target-year covariates. Publication lag not replayed; operational forecast not validated."};
}
g.FarmGraphTemporal={temporal};if(typeof module!=='undefined'&&module.exports)module.exports={temporal};
})(globalThis);
