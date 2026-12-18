// Copied into start.mjs. The staging step appends a call with the exact
// file inventory, so this single file needs only the Node standard library.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const host = '127.0.0.1';
const port = 41783;
export const origin = 'http://' + host + ':' + port;
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

export function serve(inventory) {
  // Detect an incomplete copy before opening the port. HTTP requests can
  // only select one of these buffers. No request path ever reaches the disk.
  const files = new Map();
  for (const [name, expected] of Object.entries(inventory)) {
    const file = new URL('./site/' + name, import.meta.url);
    let bytes;
    try { bytes = readFileSync(file); } catch { /* Incomplete copy or unreadable drive. */ }
    if (!bytes || digest(bytes) !== expected) {
      console.error('Please copy the whole Proovit folder again. Missing or changed file ' + name);
      process.exitCode = 1;
      return;
    }
    files.set('/' + name, { bytes, type: types[extname(name)] });
  }

  const server = createServer((req, res) => {
    if (req.headers.host !== host + ':' + port) return res.writeHead(400).end();
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const path = req.url.split('?', 1)[0];
    if (files.has(path + '/index.html')) return res.writeHead(308, { Location: path + '/' }).end();
    const file = files.get(path.endsWith('/') ? path + 'index.html' : path);
    if (!file) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': file.type, 'Content-Length': file.bytes.length,
      'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self' blob: data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    });
    res.end(req.method === 'HEAD' ? undefined : file.bytes);
  });
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? 'Port ' + port + ' is in use. Close the earlier launcher or ask for help. The saved address stays the same.'
      : error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log('Open ' + origin + '/play/ in your browser. Press Ctrl+C here to stop.');
  });
}
