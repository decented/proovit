// Exercise the production gate and service worker in a disposable directory.
import { build, preview } from 'vite';
import { mkdtemp, copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = await mkdtemp(join(tmpdir(), 'proovit-yard-'));
const outDir = join(root, 'dist');
let server;
try {
  await build({
    logLevel: 'error',
    build: { outDir },
  });
  await mkdir(join(root, 'scripts'));
  const script = join(root, 'scripts', 'build-sw-manifest.mjs');
  await copyFile('scripts/build-sw-manifest.mjs', script);
  await run(process.execPath, [script]);
  server = await preview({ build: { outDir }, preview: { host: '127.0.0.1', port: 0 } });
  const YARD_TEST_URL = 'http://127.0.0.1:' + server.httpServer.address().port + '/';
  for (const test of ['walk', 'moon', 'wood', 'yard-build', 'power', 'valley', 'immersive', 'journeys', 'countryside', 'trail', 'yard']) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(test)) continue;
    await new Promise((resolve, reject) => {
      const flags = test === 'immersive' ? process.argv.slice(2).filter(arg => arg.startsWith('--'))
        : test === 'moon' && process.argv.includes('--phone-only') ? ['--phone'] : [];
      const child = spawn(process.execPath, ['scripts/playtest-' + test + '.mjs', ...flags], {
        env: { ...process.env, YARD_TEST_URL },
        stdio: 'inherit',
      });
      child.once('error', reject);
      child.once('exit', (code, signal) => {
        if (code === 0) resolve();
        else reject(new Error(test + ' failed with ' + (signal ?? code)));
      });
    });
  }
} finally {
  await server?.close();
  await rm(root, { recursive: true, force: true });
}
