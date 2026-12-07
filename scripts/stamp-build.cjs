#!/usr/bin/env node
/* Writes dashboard/build.json and dashboard/test-report.json so the static app can show its own provenance.
 * Commit comes from Vercel (VERCEL_GIT_COMMIT_SHA) or git. Never contains secrets. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.resolve(__dirname, '..'), dash = path.join(root, 'dashboard');
const git = a => { try { return cp.execFileSync('git', a, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } };
const commit = process.env.VERCEL_GIT_COMMIT_SHA || git(['rev-parse', 'HEAD']) || 'unknown';
const branch = process.env.VERCEL_GIT_COMMIT_REF || git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown';
const env = process.env.VERCEL_ENV || (process.env.VERCEL ? 'vercel' : 'local');
fs.writeFileSync(path.join(dash, 'build.json'), JSON.stringify({ commit, branch, env, builtAt: new Date().toISOString(), note: 'Stamped at build time; not a signature.' }, null, 1) + '\n');
const rep = path.join(root, 'evidence', 'test-report.json');
fs.writeFileSync(path.join(dash, 'test-report.json'), fs.existsSync(rep) ? fs.readFileSync(rep) : JSON.stringify({ present: false }) + '\n');
console.log('stamped', commit.slice(0, 12), branch, env);
