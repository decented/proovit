import assert from 'node:assert/strict';
import { preview } from 'vite';
import { launchPlaytest } from './playtest-browser.mjs';

const server = await preview({ build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await launchPlaytest(false, false);
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 820 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const ids = [
    'little-acres',
    'robot-factory',
    'railway-island',
    'village',
    'builders-yard',
    'wildwood',
    'power-planet',
    'moon-base',
  ];
  const names = [
    'Little Acres',
    'Robot Factory',
    'The Railway',
    'The village',
    'Builder’s Yard',
    'Wildwood',
    'Power Planet',
    'Moon Base',
  ];
  for (const path of ['/', '/worlds/']) {
    await page.goto(path);
    assert.equal(await page.locator('a[href*="practice=everyday"]').count(), 0);
    const links = await page
      .locator('a.place[href*="?world="]')
      .evaluateAll((anchors) => anchors.map((a) => a.href));
    assert.deepEqual(links.sort(), ids.map((id) => baseURL + '/play/?world=' + id).sort());
    assert.equal(await page.locator('.place-soon').count(), 0);
    for (const src of await page.locator('a.place img').evaluateAll((imgs) => imgs.map((img) => img.src))) {
      const response = await page.request.get(src);
      assert.match(response.headers()['content-type'], /^image\//);
    }
  }
  await page.goto('/activities/');
  const sheets = await page.locator('a[download]').evaluateAll(links => links.map(link => link.href));
  assert.equal(new Set(sheets).size, 18);
  for (const url of sheets) {
    const sheet = await page.request.get(url);
    assert.equal(sheet.status(), 200, url);
    assert.equal((await sheet.body()).subarray(0, 5).toString(), '%PDF-', url);
  }
  await page.goto('/play/');
  await page.locator('[data-land-target="farm"]').waitFor();
  assert.equal(await page.locator('[data-land-target]:visible').count(), 8);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.goto('/play/?practice=everyday');
  await page.locator('[data-land-target="farm"]').waitFor();
  assert.equal(await page.locator('[data-land-target]:visible').count(), 8);
  assert.equal(new URL(page.url()).searchParams.has('practice'), false);
  for (const [i, id] of ids.entries()) {
    await page.goto('/play/?world=' + id);
    await button('Visit ' + names[i]).waitFor();
  }
  for (const id of ['starbase', 'dragon-academy', 'dinosaur-expedition', 'monster-hotel']) {
    await page.goto('/play/?world=' + id);
    await button('Choose a place').waitFor();
    assert.equal(await page.getByRole('button', { name: /^Visit / }).count(), 0);
  }
  await page.locator('input').first().fill('Robin');
  await button('Choose a place').click();
  const farm = page.locator('[data-destination="little-acres"]');
  await farm.waitFor();
  assert.deepEqual(
    (
      await page
        .locator('[data-destination],[data-hub]')
        .evaluateAll((els) => els.map((e) => e.dataset.destination ?? e.dataset.hub))
    ).sort(),
    [...ids].sort(),
  );
  assert.equal(await page.locator('[data-upcoming]').count(), 0);
  // Simulate an existing keeper with a favourite from the illustrated release.
  await page.evaluate(async () => {
    const read = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await read(indexedDB.open('little-acres'));
    const [profileId] = await read(db.transaction('profiles').objectStore('profiles').getAllKeys());
    const current = {
      profileId,
      schemaVersion: 1,
      favourite: 'starbase',
      worlds: { starbase: { completed: 1, visits: { launch: 1 }, lastMission: 'launch' } },
    };
    await read(
      db
        .transaction('meta', 'readwrite')
        .objectStore('meta')
        .put({ key: 'journey.' + profileId, current }),
    );
    db.close();
  });
  await page.reload();
  await button('Choose a place').click();
  await button('My scrapbook').click();
  const old = page.locator('[data-picture=starbase]');
  await old.waitFor();
  assert.equal(await old.locator('button,a').count(), 0);
  await page.goto('/play/');
  await button('Choose a place').click();
  await farm.click();
  await button('Show me round').waitFor();
  assert.deepEqual(errors, []);
  console.log('Release menus, bookmarks, saved scrapbook and Little Acres passed.');
} finally {
  await browser.close();
  await server.close();
}
