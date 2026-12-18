// From game/ after npm run build:site, run node scripts/stage-offline.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { digest, origin, types } from './offline-launcher.mjs';

const game = join(import.meta.dirname, '..');
const site = join(game, '..', 'site');
const build = join(game, 'dist-site');
const target = join(game, 'dist-usb');
const files = new Map();
const text = name => readFileSync(join(game, name), 'utf8');

function include(name) {
  assert.match(name, /^(?:[\w-]+\/)*[\w.-]+$/);
  assert.ok(types[extname(name)] && !files.has(name), 'Unexpected or duplicate public file ' + name);
  const path = join(build, name);
  assert.ok(lstatSync(path).isFile() && realpathSync(path) === path, 'Expected a regular build file ' + name);
  const data = readFileSync(path);
  assert.ok(data.length, 'Empty build file ' + name);
  files.set(name, data);
  return data;
}

// Include only public pages and assets. The production worker supplies the
// exact list for the game, omitting source maps.
for (const item of readdirSync(site, { recursive: true, withFileTypes: true })) {
  if (!item.isFile()) continue;
  const name = relative(site, join(item.parentPath, item.name)).replaceAll('\\', '/');
  if (name.startsWith('play/')) continue;
  if (name.startsWith('assets/') || /(^|\/)index\.html$/.test(name)) {
    assert.ok(include(name).equals(readFileSync(join(site, name))), 'Rebuild the site before staging ' + name);
  }
}
assert.ok(files.has('index.html') && files.has('guide/index.html'), 'Missing public site or guide');

// Reverse the two insertions in build-sw-manifest.mjs to verify every
// precached byte belongs to the build named by the production launch page.
const worker = include('play/sw.js').toString();
const header = /^self\.__PRECACHE_MANIFEST = (\[.*\]);\nself\.__CACHE_VERSION = "([0-9a-f]{12})";\n/.exec(worker);
assert.ok(header, 'Missing production service worker. Run npm run build:site first.');
const [, raw, version] = header;
const hash = createHash('sha256').update(worker.slice(header[0].length));
const marker = '  <meta name="little-acres-build" content="' + version + '">\n  </head>';
for (const entry of JSON.parse(raw).sort()) {
  assert.ok(entry.startsWith('./'), 'Expected a relative game file');
  const data = include('play/' + entry.slice(2));
  hash.update(entry);
  if (entry === './index.html') {
    assert.ok(data.includes(marker), 'The launch page and worker are from different builds');
    hash.update(data.toString().replace(marker, '</head>'));
  } else hash.update(data);
}
assert.ok(files.has('play/index.html') && files.has('play/manifest.webmanifest'), 'Incomplete game');
assert.equal(hash.digest('hex').slice(0, 12), version, 'Mixed or incomplete build. Run npm run build:site again.');

// The stick gets just the verified site, one launcher and the start guide.
const inventory = Object.fromEntries([...files].map(([name, bytes]) => [name, digest(bytes)]));
const launcher = text('scripts/offline-launcher.mjs') + '\nserve(' + JSON.stringify(inventory, null, 2) + ');\n';
const guide = text('docs/offline-start.txt').replaceAll('{origin}', origin)
  + '\nBuild ' + version + '\n\n' + text('LICENSE') + '\n' + text('../LICENSE-CONTENT')
  + '\nThree.js\n\n' + text('node_modules/three/LICENSE');
rmSync(target, { recursive: true, force: true });
for (const [name, bytes] of files) {
  const path = join(target, 'site', name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, bytes);
}
writeFileSync(join(target, 'START.txt'), guide);
writeFileSync(join(target, 'start.mjs'), launcher);
console.log('Copy game/dist-usb/ for offline play. Build ' + version + ', ' + files.size + ' files checked.');
