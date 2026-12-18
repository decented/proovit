/**
 * Injects the built file list + a content-hash version into dist/sw.js after
 * `vite build` (decisions.md A-7). Run automatically by `npm run build`.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dist = new URL('../dist', import.meta.url).pathname;

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(dist)
  .map((f) => relative(dist, f))
  .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
  .map((f) => `./${f.split('\\').join('/')}`);

const swPath = join(dist, 'sw.js');
const sw = readFileSync(swPath, 'utf8');
const hash = createHash('sha256').update(sw);
for (const f of [...files].sort()) {
  hash.update(f);
  hash.update(readFileSync(join(dist, f.slice(2))));
}
const version = hash.digest('hex').slice(0, 12);

// Identify the bundle that actually loaded, even without a connection or
// while an updated service worker is waiting for the next launch.
const indexPath = join(dist, 'index.html');
const html = readFileSync(indexPath, 'utf8');
writeFileSync(indexPath, html.replace('</head>', `  <meta name="little-acres-build" content="${version}">\n  </head>`));

const injected = `self.__PRECACHE_MANIFEST = ${JSON.stringify(files)};\nself.__CACHE_VERSION = ${JSON.stringify(version)};\n${sw}`;
writeFileSync(swPath, injected);
console.log(`sw.js: precache manifest injected (${files.length} files, version ${version})`);
