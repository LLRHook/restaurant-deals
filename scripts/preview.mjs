import { createHash } from 'node:crypto';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(rootDir, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export function createPreviewServer(directory = distDir) {
  const cache = new Map();
  return createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(reqUrl.pathname);
    if (pathname === '/') pathname = '/index.html';

    const safePath = normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
    let filePath = resolve(directory, '.' + safePath);

    if (!filePath.startsWith(directory)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = resolve(filePath, 'index.html');
    }

    if (!existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const ext = extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const info = statSync(filePath);
    const version = [info.size, info.mtimeMs, info.ctimeMs].join('-');
    let entry = cache.get(filePath);
    if (!entry || entry.version !== version) {
      const identity = readFileSync(filePath);
      const hash = createHash('sha256').update(identity).digest('hex');
      entry = { version, identity, etag: 'W/"' + hash + '"' };
      if (cache.size >= 32) cache.clear();
      cache.set(filePath, entry);
    }
    const immutable = /^\/assets\/ledger-[a-f0-9]{16}\.(?:css|js|svg)$/.test(pathname);
    const headers = {
      'Content-Type': contentType, 'Vary': 'Accept-Encoding',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'ETag': entry.etag
    };
    if (req.headers['if-none-match'] === entry.etag) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    const accepted = (req.headers['accept-encoding'] || '').toLowerCase().split(',')
      .map(token => token.trim().split(/\s*;\s*q=/))
      .filter(([name, q = '1']) => ['br', 'gzip'].includes(name) && Number(q) > 0)
      .sort((a, b) => Number(b[1] || '1') - Number(a[1] || '1'));
    let body = entry.identity;
    const format = accepted[0]?.[0];
    if (format && body.length >= 1024 && !['.png', '.ico'].includes(ext)) {
      entry[format] ??= format === 'br'
        ? brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } })
        : gzipSync(body);
      body = entry[format];
      headers['Content-Encoding'] = format;
    }
    res.writeHead(200, { ...headers, 'Content-Length': body.length });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

const isDirectRun =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  if (!existsSync(resolve(distDir, 'index.html'))) {
    console.error('dist/index.html not found. Run "npm run build" first.');
    process.exit(1);
  }

  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 4173);
  const server = createPreviewServer(distDir);

  server.listen(port, host, () => {
    console.log(`Previewing dist/ at http://${host}:${port} (Ctrl+C to stop)`);
  });
}
