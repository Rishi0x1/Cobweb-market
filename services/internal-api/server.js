// Two fake internal services for the ssrf-avatar challenge, in one small process:
//
// - The "Cobweb Stock Service" (port 4100): an internal API with an admin
//   area and no login at all, because "only our own servers can reach it".
//   That assumption is what SSRF breaks.
// - The "image CDN" (port 4101): serves sample avatars. It's the one host
//   the secure version of the avatar import is allowed to fetch from.
//
// In Docker both sit only on the private lab network and publish no ports.
// Uses only Node's built-in http module, so it needs no npm install.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = process.env.HOST || '127.0.0.1';
const API_PORT = Number(process.env.API_PORT) || 4100;
const CDN_PORT = Number(process.env.CDN_PORT) || 4101;

// The flag lives in the app's database. The app sends it here before each
// avatar import (see src/lab-services.js), so it's never written in any file,
// and a reseed's new flag arrives automatically. Until then, there's no flag.
let flag = null;

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body, null, 2));
}

const api = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://internal');

  // Used by the app to hand over the flag. POST only: an SSRF through the
  // avatar import can only make GET requests, so players can't change it.
  if (req.method === 'POST' && url.pathname === '/lab/flag') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1000) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        if (typeof data.flag === 'string' && /^COBWEB\{[0-9a-f]{32}\}$/.test(data.flag)) {
          flag = data.flag;
          return sendJson(res, 204, {});
        }
      } catch {
        // Fall through to the 400 below.
      }
      sendJson(res, 400, { error: 'expected {"flag": "COBWEB{...}"}' });
    });
    return;
  }

  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'method not allowed' });
  }

  // Real internal services are often this chatty: they assume only friendly
  // colleagues will ever read their responses.
  switch (url.pathname) {
    case '/':
      return sendJson(res, 200, {
        service: 'Cobweb Stock Service',
        environment: 'internal',
        endpoints: ['/health', '/stock', '/admin'],
      });
    case '/health':
      return sendJson(res, 200, { status: 'ok' });
    case '/stock':
      return sendJson(res, 200, {
        items: [
          { sku: 'SILK-001', name: "Spider's Silk", inStock: 42 },
          { sku: 'WEB-104', name: 'Orb Weaver Lamp', inStock: 7 },
        ],
      });
    case '/admin':
      return sendJson(res, 200, {
        note: 'Staff only. No login needed: this service is not reachable from the internet.',
        endpoints: ['/admin/flag', '/admin/config'],
      });
    case '/admin/config':
      return sendJson(res, 200, {
        // Obviously fake, so it never looks like a real provider's key.
        paymentsApiKey: 'FAKE-cobweb-payments-key-0000-not-real',
        debug: true,
      });
    case '/admin/flag':
      return sendJson(res, 200, {
        flag: flag || 'No flag yet: import an avatar in the shop once, so the shop sends it here.',
      });
    default:
      return sendJson(res, 404, { error: 'not found' });
  }
});

// Only serves files from public/avatars. path.basename() keeps just the file
// name, so a request for /avatars/../../server.js can't leave that folder.
const AVATARS_DIR = path.join(__dirname, 'public', 'avatars');

const cdn = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://cdn');
  const match = /^\/avatars\/([a-z0-9-]+\.png)$/.exec(url.pathname);
  if (req.method !== 'GET' || !match) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('not found');
  }
  fs.readFile(path.join(AVATARS_DIR, path.basename(match[1])), (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('not found');
    }
    res.writeHead(200, { 'Content-Type': 'image/png' });
    res.end(data);
  });
});

api.listen(API_PORT, HOST, () => {
  console.log(`[lab] stock service listening on http://${HOST}:${API_PORT}`);
});
cdn.listen(CDN_PORT, HOST, () => {
  console.log(`[lab] image CDN listening on http://${HOST}:${CDN_PORT}`);
});
