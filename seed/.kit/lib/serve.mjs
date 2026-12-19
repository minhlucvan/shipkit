// `kit serve DIR PORT`: a folder over http, so a prototype opens in a browser like a product. No dependencies.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

export function serve(dir, port) {
  const base = path.resolve(dir);
  return http
    .createServer((req, res) => {
      let p = path.join(base, decodeURIComponent(new URL(req.url, 'http://x').pathname));
      if (!p.startsWith(base)) return res.writeHead(403).end('forbidden');
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      if (!fs.existsSync(p)) return res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }).end(fs.readFileSync(p));
    })
    .listen(port);
}
