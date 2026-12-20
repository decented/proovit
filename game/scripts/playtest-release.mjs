import assert from 'node:assert/strict';
import { preview } from 'vite';
import { launchPlaytest } from './playtest-browser.mjs';

const server = await preview({ build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const baseURL = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await launchPlaytest(false, false);
try {
  const page = await browser.newPage({ baseURL, viewport: { width: 360, height: 820 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  for (const path of ['/', '/worlds/']) {
    await page.goto(path);
    assert.equal(await page.locator('article.place-soon .place-badge').count(), 6);
    assert.equal(await page.locator('.place-soon :is(a,button,[tabindex])').count(), 0);
    assert.equal(await page.locator('a[href*="?world="]').count(), 1);
    assert.match(await page.locator('a.place').getAttribute('href'), /world=little-acres$/);
  }
  for (const id of ['starbase','dragon-academy','railway-island','dinosaur-expedition','monster-hotel','robot-factory']) {
    await page.goto('/play/?world=' + id);
    await button('Choose a world').waitFor();
    assert.equal(await page.getByRole('button', {name: /^Visit /}).count(), 0);
  }
  await page.locator('input').first().fill('Robin');
  await button('Choose a world').click();
  const farm = page.locator('[data-destination="little-acres"]');
  await farm.waitFor();
  assert.equal(await page.locator('[data-destination]').count(), 1);
  const cards = page.locator('article[data-upcoming]');
  assert.equal(await cards.count(), 6);
  assert.equal(await cards.locator('button,a,[tabindex]').count(), 0);
  for (const card of await cards.all()) {
    assert.equal(await card.locator('small').innerText(), 'Coming soon');
    await card.click();
    assert.ok(await farm.isVisible());
  }
  // Simulate an existing keeper with a favourite from the illustrated release.
  await page.evaluate(async () => {
    const read = req => new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const db = await read(indexedDB.open('little-acres'));
    const [profileId] = await read(db.transaction('profiles').objectStore('profiles').getAllKeys());
    const current = { profileId, schemaVersion: 1, favourite: 'starbase',
      worlds: { starbase: { completed: 1, visits: { launch: 1 }, lastMission: 'launch' } } };
    await read(db.transaction('meta', 'readwrite').objectStore('meta').put({key: 'journey.' + profileId, current}));
    db.close();
  });
  await page.reload();
  await button('Choose a world').click();
  await button('My scrapbook').click();
  const old = page.locator('[data-picture=starbase]');
  await old.waitFor();
  assert.equal(await old.locator('button,a').count(), 0);
  await page.goto('/play/');
  await button('Choose a world').click();
  await farm.click();
  await button('Show me round').waitFor();
  assert.deepEqual(errors, []);
  console.log('Release menus, bookmarks, saved scrapbook and Little Acres passed.');
} finally {
  await browser.close();
  await server.close();
}
