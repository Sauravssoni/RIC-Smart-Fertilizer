/* FarmGraph V2: deterministic ridge regression, historical reconstruction only. Fixed penalty 4; training-fold normalization. No target features. */
(function(g){'use strict';
function experiment(rows){
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const features=r=>[r.irrigatedHa/r.netHa,r.grossHa/r.netHa,r.rainNormalMm,r.rain2022Mm/r.rainNormalMm];
 const target=(r,season)=>1000*(season==="annual"?["kharif","rabi"]: [season]).reduce((s,k)=>s+Object.values(r[k]).reduce((a,b)=>a+b,0),0)/r.grossHa;
 function solve(A,b){A=A.map((r,i)=>[...r,b[i]]);for(let j=0;j<b.length;j++){let k=j;for(let i=j+1;i<b.length;i++)if(Math.abs(A[i][j])>Math.abs(A[k][j]))k=i;[A[j],A[k]]=[A[k],A[j]];const p=A[j][j];if(Math.abs(p)<1e-10)throw Error("singular");A[j]=A[j].map(x=>x/p);for(let i=0;i<b.length;i++)if(i!==j){const f=A[i][j];A[i]=A[i].map((x,k)=>x-f*A[j][k]);}}return A.map(r=>r[b.length]);}
 function fit(train,season){const x=train.map(features),y=train.map(r=>target(r,season)),mu=x[0].map((_,j)=>mean(x.map(r=>r[j]))),sd=mu.map((m,j)=>Math.sqrt(mean(x.map(r=>(r[j]-m)**2)))||1),ym=mean(y),z=x.map(r=>r.map((v,j)=>(v-mu[j])/sd[j])),A=mu.map((_,i)=>mu.map((_,j)=>z.reduce((s,r)=>s+r[i]*r[j],0)+(i===j?4:0))),b=mu.map((_,i)=>z.reduce((s,r,j)=>s+r[i]*(y[j]-ym),0)),w=solve(A,b);return {predict:r=>Math.max(0,ym+features(r).reduce((s,x,j)=>s+(x-mu[j])/sd[j]*w[j],0)),baseline:ym,weights:w};}
 const block=r=>(r.lat>=26.5?"N":"S")+(r.lon>=74?"E":"W");
 function run(season,spatial){const results=rows.map(r=>{const train=rows.filter(q=>spatial?block(q)!==block(r):q.id!==r.id),m=fit(train,season),actual=target(r,season);return {id:r.id,actual,pred:m.predict(r),baseline:m.baseline,train:train.length,block:block(r)};});const score=k=>({mae:mean(results.map(r=>Math.abs(r[k]-r.actual))),rmse:Math.sqrt(mean(results.map(r=>(r[k]-r.actual)**2)))});return {results,ridge:score("pred"),baseline:score("baseline")};}
 return Object.fromEntries(["annual","kharif","rabi"].map(k=>[k,{loo:run(k,false),spatial:run(k,true)}]));
}
g.FarmGraphML={experiment};if(typeof module!=='undefined'&&module.exports)module.exports={experiment};
})(globalThis);
