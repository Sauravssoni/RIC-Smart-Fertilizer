'use strict';
const path=require('node:path'),store=require('./store.cjs'),ops=require('./operations.cjs');
const filename=process.env.FARMGRAPH_DB||path.join(__dirname,'data','farmgraph.sqlite');
const db=store.open(filename);db.exec('PRAGMA busy_timeout=5000');ops.init(db);
let stopped=false;process.on('SIGTERM',()=>{stopped=true});process.on('SIGINT',()=>{stopped=true});
async function main(){try{do{const r=ops.runOne(db);if(r)console.log(JSON.stringify({id:r.id,status:r.status,attempts:r.attempts}));if(process.argv.includes('--once'))break;if(!r&&!stopped)await new Promise(r=>setTimeout(r,1000))}while(!stopped)}finally{db.close()}}
main().catch(e=>{console.error(e.message);process.exitCode=1});
