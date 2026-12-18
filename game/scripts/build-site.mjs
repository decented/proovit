// Package the website and the game under the same origin. Serve the result unchanged.
import { cp, mkdir, readdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = (path) => fileURLToPath(new URL(path, import.meta.url));
const target = dir('../dist-site/');
// Remove obsolete public pages and hashed files from earlier builds.
await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
for (const entry of await readdir(dir('../../site/'), { withFileTypes: true })) {
  if (entry.name !== 'play') {
    await cp(dir('../../site/' + entry.name), target + entry.name, { recursive: true });
  }
}
await cp(dir('../dist/'), target + 'play', { recursive: true });
console.log('Website and offline game ready in game/dist-site/');
