'use strict';
(()=>{const $=id=>document.getElementById(id);let token='',epoch=0;const output=x=>{$('output').textContent=JSON.stringify(x,null,2)};const status=x=>{$('status').textContent=x};
async function call(path,opts={}){if(!token)throw Error('Connect using a local token first');const generation=epoch;const r=await fetch(path,{...opts,credentials:'omit',cache:'no-store',headers:{Authorization:'Bearer '+token,...opts.headers}});const data=await r.json();if(generation!==epoch)throw Error('Session cleared');if(!r.ok)throw Error(data.error||'HTTP '+r.status);return data}
function bind(id,fn){$(id).onclick=async()=>{const g=epoch;$(id).disabled=true;try{await fn();if(g===epoch||id==='connect')status('Request completed')}catch(e){if(g===epoch||id==='connect')status(e.message)}finally{$(id).disabled=false}}}
bind('connect',async()=>{token=$('token').value;epoch++;$('token').value='';const r=await call('/health');$('counts').replaceChildren();for(const k of ['districts','points','clusters','annual_nutrients']){const el=document.createElement('div');el.className='stat';const b=document.createElement('b');b.textContent=String(r.counts[k]);const l=document.createElement('small');l.textContent=k.replaceAll('_',' ');el.append(b,l);$('counts').append(el)}output(r)});
$('disconnect').onclick=()=>{epoch++;token='';for(const id of ['token','payload','entity','jobid','idem'])$(id).value='';$('counts').replaceChildren();$('output').textContent='Session cleared';status('Disconnected')};
bind('points',async()=>output(await call('/v1/points?bbox='+encodeURIComponent($('bbox').value)+'&limit=30')));
bind('point',async()=>output(await call('/v1/points/'+encodeURIComponent($('entity').value))));
bind('cluster',async()=>output(await call('/v1/clusters/'+encodeURIComponent($('entity').value))));
bind('model',async()=>output(await call('/v1/models/rolling-nutrient-v1')));
bind('expanded',async()=>output(await call('/v1/models/expanded-nutrient-v2')));
bind('pointseries',async()=>output(await call('/v1/research/point?id='+encodeURIComponent($('entity').value))));
bind('groupseries',async()=>output(await call('/v1/research/cluster?id='+encodeURIComponent($('entity').value))));
bind('stocks',async()=>output(await call('/v1/ops/inventory')));
bind('submit',async()=>{const r=await call('/v1/ops/'+$('operation').value,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':$('idem').value},body:JSON.stringify(JSON.parse($('payload').value))});if(['jobs','inventory/plan'].includes($('operation').value))$('jobid').value=r.id;output(r)});
bind('job',async()=>output(await call('/v1/ops/jobs/'+encodeURIComponent($('jobid').value))));
})();
