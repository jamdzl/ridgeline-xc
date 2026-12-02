// Local stand-in for Cloudflare Pages: serves public/, runs src/api.js at /api with an in-memory KV,
// and applies the CSP from public/_headers so problems show up before deploying.
//   node tools/dev-server.mjs            -> http://localhost:8788   (crew key: dev-crew-key)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onRequest } from '../src/api.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const csp = (fs.readFileSync(path.join(root, '_headers'), 'utf8').match(/Content-Security-Policy: (.*)/) || [])[1];
const kv = new Map(),
  env = {
    CREW_KEY: process.env.CREW_KEY || 'dev-crew-key',
    XC: {
      get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
      put: async (k, v) => {
        kv.set(k, v);
      },
    },
  };
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
const port = +(process.env.PORT || 8788);
http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/api') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const r = await onRequest({
        request: new Request('http://localhost' + req.url, {
          method: req.method,
          headers: req.headers,
          body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
        }),
        env,
      });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let f = path.join(root, decodeURIComponent(u.pathname));
    if (!f.startsWith(root)) {
      res.writeHead(403);
      return res.end();
    }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, {
      'content-type': types[path.extname(f)] || 'application/octet-stream',
      ...(csp ? { 'content-security-policy': csp } : {}),
    });
    fs.createReadStream(f).pipe(res);
  })
  .listen(port, () =>
    console.log('Ridgeline XC dev server: http://localhost:' + port + '  (crew key: ' + env.CREW_KEY + ')'),
  );
