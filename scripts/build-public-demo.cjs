#!/usr/bin/env node
/* Publish only the synthetic demo and required public assets. Never copy the repository root. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'dist');
cp.execFileSync(process.execPath,[path.join(__dirname,'stamp-build.cjs')],{cwd:root,stdio:'inherit'});
if(fs.existsSync(out))fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
function copy(rel){const source=path.join(root,rel),dest=path.join(out,rel);const st=fs.lstatSync(source);if(st.isSymbolicLink())throw Error('Refusing symlink: '+rel);if(st.isDirectory()){fs.mkdirSync(dest,{recursive:true});for(const name of fs.readdirSync(source)){if(name.startsWith('.')||name==='node_modules')continue;copy(path.join(rel,name));}}else if(st.isFile()){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(source,dest);}}
for(const rel of ['index.html','favicon.svg','dashboard/index.html','dashboard/app.css','dashboard/src','dashboard/assets','dashboard/vendor','dashboard/legacy','dashboard/jury.html','dashboard/slic.html','dashboard/pilot-research.html','dashboard/app-core.js','dashboard/app.js','dashboard/styles.css','dashboard/build.json','data/public_kharif_2026.json','contracts/integration_status.json'])copy(rel);
const report=JSON.parse(fs.readFileSync(path.join(root,'dashboard/test-report.json'),'utf8'));
const summary=report.present===false?{present:false}:{commit:report.commit,generatedAt:report.generatedAt,scopeNote:report.scopeNote,suites:(report.suites||[]).map(({name,scope,total,passed,failed})=>({name,scope,total,passed,failed})),notVerified:report.notVerified||[],totals:report.totals};
fs.writeFileSync(path.join(out,'dashboard/test-report.json'),JSON.stringify(summary,null,2)+'\n');
for(const forbidden of ['docs','evidence','tests','scripts','services','.git','.github'])if(fs.existsSync(path.join(out,forbidden)))throw Error('Unexpected public path: '+forbidden);
console.log('Public demo allowlist built successfully.');
