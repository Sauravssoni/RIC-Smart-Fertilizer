/* Scenario-only max-flow over historical shared boundaries. No road, dealer, stock or dispatch facts. */
(function(g){'use strict';
const sum=a=>a.reduce((s,x)=>s+x,0),keys=['N','P','K'],eps=1e-7;
function plan(rows,neighbors,o={}){
const {season='annual',supplyPct=90,reservePct=5,shockPct=0,disruptionPct=70,disruptedId=null,linkPct=25}=o;
if(!['annual','kharif','rabi'].includes(season)||![[supplyPct,0,150],[reservePct,0,50],[shockPct,-50,100],[disruptionPct,0,100],[linkPct,0,100]].every(([v,l,h])=>Number.isFinite(v)&&v>=l&&v<=h))throw Error('Invalid scenario');
if(disruptedId!==null&&!rows.some(r=>r.id===disruptedId))throw Error('Unknown district');
const ids=rows.map(r=>r.id).sort(),lookup=new Map(rows.map(r=>[r.id,r])),result={kind:'HYPOTHETICAL_ADJACENCY_MAX_FLOW',method:'Maximize fulfilled nutrient volume with bounded directed neighbor transfers. Shortest-hop augmenting paths; no fairness guarantee, road distances or transport feasibility. Local scenario stock is proportional to historical consumption before selected disruption. Disrupted volume is removed from supply, not reassigned.',options:{season,supplyPct,reservePct,shockPct,disruptionPct,disruptedId,linkPct},nutrients:{},districts:ids.map(id=>({id,name:lookup.get(id).name,need:0,stock:0,fulfilled:0,unmet:0,ending:0,inbound:0,outbound:0})),flows:[]};
for(const k of keys){
const base=id=>{const r=lookup.get(id);return season==='annual'?r.kharif[k]+r.rabi[k]:r[season][k]},n=ids.length,S=n,T=n+1,graph=Array.from({length:n+2},()=>[]),index=new Map(ids.map((id,i)=>[id,i]));
function edge(a,b,cap){const f={to:b,rev:graph[b].length,cap,initial:cap},r={to:a,rev:graph[a].length,cap:0,initial:0};graph[a].push(f);graph[b].push(r);return f}
const sources=[],sinks=[],links=[],needs=[],stocks=[];let totalSupply=0,reserved=0,removed=0;
for(const [i,id] of ids.entries()){const nominal=base(id)*supplyPct/100,actual=nominal*(id===disruptedId?1-disruptionPct/100:1),reserve=actual*reservePct/100,stock=actual-reserve,need=base(id)*(1+shockPct/100);totalSupply+=actual;reserved+=reserve;removed+=nominal-actual;stocks.push(stock);needs.push(need);sources.push(edge(S,i,stock));sinks.push(edge(i,T,need))}
for(const [i,id] of ids.entries())for(const other of [...new Set(neighbors[id]||[])].sort()){if(!index.has(other)||other===id)throw Error('Invalid neighbor');const j=index.get(other),cap=Math.min(base(id),base(other))*linkPct/100;links.push({i,j,cap,e:edge(i,j,cap)})}
let maxFlow=0;while(true){const prev=Array(n+2).fill(null),q=[S];prev[S]=[-1,-1];for(let h=0;h<q.length&&!prev[T];h++){const v=q[h];for(let i=0;i<graph[v].length;i++){const e=graph[v][i];if(e.cap>eps&&!prev[e.to]){prev[e.to]=[v,i];q.push(e.to);if(e.to===T)break}}}if(!prev[T])break;let d=Infinity;for(let v=T;v!==S;){const [u,i]=prev[v];d=Math.min(d,graph[u][i].cap);v=u}for(let v=T;v!==S;){const [u,i]=prev[v],e=graph[u][i];e.cap-=d;graph[v][e.rev].cap+=d;v=u}maxFlow+=d}
const inbound=Array(n).fill(0),outbound=Array(n).fill(0);for(const l of links){const f=l.e.initial-l.e.cap;if(f< -eps||f>l.cap+eps)throw Error('Link capacity');if(f>eps){outbound[l.i]+=f;inbound[l.j]+=f;result.flows.push({nutrient:k,from:ids[l.i],to:ids[l.j],tonnes:f,capacity:l.cap,basis:'HISTORICAL_BOUNDARY_ADJACENCY'})}}
const fulfillment=sinks.map(e=>e.initial-e.cap),unused=sources.map(e=>e.cap),local=sum(stocks.map((s,i)=>Math.min(s,needs[i]))),totalDemand=sum(needs);
for(let i=0;i<n;i++){if(Math.abs(stocks[i]+inbound[i]-outbound[i]-fulfillment[i]-unused[i])>1e-5||fulfillment[i]<-eps||fulfillment[i]>needs[i]+eps)throw Error('District conservation');const r=result.districts[i];r.need+=needs[i];r.stock+=stocks[i];r.fulfilled+=fulfillment[i];r.unmet+=needs[i]-fulfillment[i];r.ending+=unused[i];r.inbound+=inbound[i];r.outbound+=outbound[i]}
if(Math.abs(totalSupply-reserved-maxFlow-sum(unused))>1e-5||Math.abs(sum(fulfillment)-maxFlow)>1e-5||maxFlow+eps<local)throw Error('State conservation');
result.nutrients[k]={demand:totalDemand,supply:totalSupply,reserved,removed,localOnly:local,fulfilled:maxFlow,unmet:Math.max(0,totalDemand-maxFlow),ending:sum(unused),networkGain:maxFlow-local};
}
result.totals=Object.fromEntries(['demand','supply','reserved','removed','localOnly','fulfilled','unmet','ending','networkGain'].map(k=>[k,sum(keys.map(n=>result.nutrients[n][k]))]));return result
}
const api={plan};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.URVARANetworkPlan=api;
})(globalThis);
