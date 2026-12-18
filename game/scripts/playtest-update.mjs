// A local deployment during a visit. The preview server switches the build
// stamp in memory only. Both versions use the actual service worker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

async function until(check, message) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await wait(100);
  }
  throw new Error(message);
}

export function createUpdateTest(root) {
  const html = readFileSync(join(root, 'dist-site/play/index.html'), 'utf8');
  const sw = readFileSync(join(root, 'dist-site/play/sw.js'), 'utf8');
  const current = html.match(/name="little-acres-build" content="([a-f0-9]{12})"/)?.[1];
  assert.ok(current && sw.includes(current));
  const next = (current[0] === '0' ? '1' : '0') + current.slice(1);
  let deployed = false;
  const plugin = {
    name: 'test-offline-update',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, pass) => {
        const path = req.url.split('?')[0];
        if (!['/play/', '/play/index.html', '/play/sw.js'].includes(path)) return pass();
        const worker = path.endsWith('sw.js');
        const body = worker ? sw : html;
        // Even a "fresh" launch page in the HTTP cache must be updated.
        res.writeHead(200, {
          'Content-Type': worker ? 'text/javascript' : 'text/html',
          'Cache-Control': worker ? 'no-store' : 'public, max-age=3600',
        });
        res.end(deployed ? body.replace(current, next) : body);
      });
    },
  };

  async function checkMissingFile(page) {
    // Only touch this disposable browser's installation. Even one missing
    // sheet should prevent confirming a complete offline copy.
    const restore = await page.evaluateHandle(async build => {
      const name = (await caches.keys()).find(key => key.endsWith(':' + build));
      if (!name) throw new Error('Expected a cache for the running build');
      const cache = await caches.open(name);
      const url = './family/field-notes.html';
      const saved = await cache.match(url, {ignoreVary:true});
      if (!saved || !await cache.delete(url, {ignoreVary:true})) throw new Error('Expected cached field notes');
      return () => cache.put(url, saved);
    }, current);
    try {
      await page.getByRole('button', {name:'Check offline files'}).click();
      await page.getByRole('status').filter({hasText:'Some offline files are missing'}).waitFor();
    } finally {
      await page.evaluate(replace => replace(), restore);
      await restore.dispose();
    }
  }

  async function exercise(page, readWorld) {
    const context = page.context();
    const origin = new URL(page.url()).origin;
    const before = await readWorld(page);
    await context.setOffline(false);
    const outside = await context.newPage();
    await outside.goto(origin + '/home-education/');
    deployed = true;
    await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
    await until(() => page.evaluate(async () => (await navigator.serviceWorker.ready).waiting?.state === 'installed'),
      'The next version did not wait for the last farm tab to close');
    const oldPage = await page.evaluate(async () => (await fetch('./index.html')).text());
    assert.ok(oldPage.includes(current), 'The running farm keeps its original build');

    await page.close();
    await until(() => outside.evaluate(async old => {
      const reg = await navigator.serviceWorker.getRegistration('/play/');
      return reg?.active?.state === 'activated' && !reg.waiting && !(await caches.keys()).some(k => k.endsWith(old));
    }, current), 'The previous farm build did not retire');
    await context.setOffline(true);
    await outside.goto(origin + '/play/');
    await outside.getByRole('button', {name:'Play', exact:true}).waitFor();
    assert.equal(await outside.locator('meta[name=little-acres-build]').getAttribute('content'), next);
    const after = await readWorld(outside);
    assert.equal(after.profileId, before.profileId);
    assert.deepEqual(after.wallet, before.wallet);
    assert.deepEqual(after.dayState.chores, before.dayState.chores);
    await outside.getByRole('button', {name:'Play', exact:true}).click();
    await outside.getByRole('table', {name:'Today’s jobs'}).waitFor();
    console.log('Passed offline update with a cached launch page, saved keeper, jobs and wallet');
  }

  return { plugin, checkMissingFile, exercise };
}
