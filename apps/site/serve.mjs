// Local preview of dist/ (clean URLs like the live site): node serve.mjs [port]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = Number(process.argv[2] ?? 4321);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };

http
  .createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = path.join(dist, url);
    if (!file.startsWith(dist)) file = path.join(dist, '404.html');
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    const found = fs.existsSync(file);
    const send = found ? file : path.join(dist, '404.html');
    res.writeHead(found ? 200 : 404, { 'Content-Type': types[path.extname(send)] ?? 'application/octet-stream' });
    fs.createReadStream(send).pipe(res);
  })
  .listen(port, () => console.log(`site preview: http://localhost:${port}`));
