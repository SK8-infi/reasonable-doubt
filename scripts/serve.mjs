// Serves this folder on localhost while working on the page: node scripts/serve.mjs, then open
// http://localhost:4173/web/
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml'
};
http.createServer(async (q, a) => {
  const at = path.resolve(root, `.${decodeURIComponent(new URL(q.url, 'http://x').pathname)}`);
  const file = at.startsWith(root)
    ? await fs.stat(at).then((s) => (s.isDirectory() ? path.join(at, 'index.html') : at), () => null)
    : null;
  if (q.url === '/') {
    a.writeHead(302, { location: '/web/' }).end();
    return;
  }
  const body = file && await fs.readFile(file).catch(() => null);
  a.writeHead(body ? 200 : 404, {
    'content-type': TYPES[path.extname(file ?? '')] ?? 'application/octet-stream',
    'cache-control': 'no-store'
  }).end(body ?? 'Not found');
}).listen(+process.argv[2] || 4173, '127.0.0.1');
