#!/usr/bin/env node
/* Local development server: serves ./dashboard at /dashboard/ (like the public site) and mounts the two /api/voice handlers.
 * Usage: node scripts/dev-server.cjs [port]   (never used in production; Vercel serves api/ itself) */
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), port = +process.argv[2] || 8766;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json' };
const api = { '/api/voice/transcribe': require('../api/voice/transcribe.js'), '/api/voice/capabilities': require('../api/voice/capabilities.js') };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
  if (api[p]) return api[p](req, res);
  let f = path.normalize(path.join(root, p === '/' ? 'index.html' : p.endsWith('/') ? p + 'index.html' : p));
  if (!f.startsWith(root) || /\/(docs|tests|scripts|services|evidence|\.git|api)\//.test(f.replace(root, '') + '/')) { res.statusCode = 404; return res.end('not found'); }
  fs.readFile(f, (e, b) => { if (e) { res.statusCode = 404; return res.end('not found'); } res.setHeader('Content-Type', MIME[path.extname(f)] || 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store'); res.end(b); });
}).listen(port, () => console.log('dev server http://localhost:' + port + '/dashboard/'));
