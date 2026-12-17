// A tiny static server for the production build (apps/web/dist) with single-page-app fallback, for the headless-browser
// checks. No proxy: /api/* answers 404 at once, so the app behaves as it does with no server. (`vite preview` was not used:
// its dev proxy to a missing backend stalled other requests by seconds and distorted the open-time numbers.)
//   node scripts/browser/serve.mjs [port=4173]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../../apps/web/dist'), port = Number(process.argv[2] ?? 4173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff' };
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'); if (url.pathname.startsWith('/api/')) { res.writeHead(404).end('{}'); return; }
  let file = path.join(root, decodeURIComponent(url.pathname)); if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`serving ${root} on http://127.0.0.1:${port}`));
