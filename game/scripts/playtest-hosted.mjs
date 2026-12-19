// Test a staged or extracted public site at a hosting subpath. Only the
// test server drops a file. No deployment or existing browser data needed.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';
import { preview } from 'vite';

const root = resolve(process.argv[2] ?? join(import.meta.dirname, '../dist-usb/site'));
const prefix = '/proovit/';
const worker = await readFile(join(root, 'play/sw.js'), 'utf8');
const expected = JSON.parse(worker.match(/^self\.__PRECACHE_MANIFEST = (\[.*\]);/)[1]);
let interrupted = true;
let dropped = 0;
const server = await preview({
  configFile: false, root: dirname(root), base: prefix, appType: 'mpa',
  build: { outDir: root }, preview: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'test-interrupted-install',
    configurePreviewServer(server) {
      server.middlewares.use((req, res, pass) => {
        if (interrupted && req.url.endsWith('/family/field-notes.html')) {
          dropped++;
          res.writeHead(503, { 'Cache-Control': 'no-store' }).end();
        } else pass();
      });
    },
  }],
});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port + prefix;
let browser;
try {
  browser = await chromium.launch(chromeOptions(['--enable-unsafe-swiftshader', '--use-angle=swiftshader']));
  const context = await browser.newContext({
    hasTouch: true, reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  context.on('weberror', event => errors.push(event.error().message));
  const press = name => page.getByRole('button', { name, exact: true }).tap();
  const check = async message => {
    await page.getByText('Check this device', { exact: true }).tap();
    await press('Check offline files');
    await page.getByRole('status').filter({ hasText: message }).waitFor();
  };

  await page.goto(origin + 'home-education/');
  await page.getByRole('link', { name: 'Start a farm' }).tap();
  await page.locator('input').nth(0).fill('Maple');
  await page.locator('input').nth(1).fill('Maple Farm');
  await press('Grown-ups: choose practice first');
  for (const digit of '13791379') await press(digit);
  await check('confirm an offline copy');
  assert.ok(dropped > 0);
  console.log('Interrupted installation reported on the hosted copy.');

  interrupted = false;
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const data = await page.evaluate(async () => {
    const worker = await navigator.serviceWorker.ready;
    const build = document.querySelector('meta[name=little-acres-build]').content;
    const key = (await caches.keys()).find(k => k.endsWith(':' + build));
    if (!key) throw new Error('No matching worker cache');
    const files = await (await caches.open(key)).keys();
    return { build, scope: worker.scope, files: files.map(r => r.url).sort() };
  });
  assert.equal(data.scope, origin + 'play/');
  assert.deepEqual(data.files, ['./', ...expected].map(path => new URL(path, data.scope).href).sort());
  console.log('Installed build', data.build, 'with', data.files.length, 'files under', data.scope);
  await press('Grown-ups');
  for (const digit of '1379') await press(digit);
  await check('All the offline files');
  await server.close();
  await context.setOffline(true);

  // Open the actual family links in a new tab with the server switched off.
  await press('Sections');
  await press('Activity sheets');
  for (const title of ['Market day at the kitchen table', 'Two more for lunch']) {
    const [sheet] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: title, exact: true }).tap(),
    ]);
    await sheet.getByRole('heading', { name: title, exact: true }).waitFor();
    assert.ok(sheet.url().startsWith(data.scope + 'family/'));
    await sheet.close();
  }
  console.log('Both garden activities opened from the grown-up area offline.');

  await page.reload();
  await page.getByRole('button', { name: /Maple.*Farm/i, pressed: true }).waitFor();
  for (const name of ['Play', "I'll look round myself", 'Go on', 'Today’s jobs']) await press(name);
  const jobs = page.getByRole('table', { name: 'Today’s jobs' }).getByRole('button');
  assert.equal(await jobs.count(), 7);
  await jobs.first().tap();
  await page.locator('form.mg-answer').waitFor();
  assert.ok((await page.locator('.mg-prompt').first().innerText()).length > 0);
  const sheets = await context.newPage();
  await sheets.goto(data.scope + 'family/field-notes.html');
  await sheets.getByRole('heading', { name: 'Can you save and return?' }).waitFor();
  await sheets.getByRole('link', { name: 'First visits' }).click();
  assert.equal(await sheets.locator('#activity .tables i').count(), 16);
  assert.equal(await sheets.locator('#activity .places span').count(), 10);
  assert.deepEqual(errors, []);
  console.log('Server stopped. Same keeper, seven jobs, first question and paper activity passed offline.');
} finally {
  await browser?.close();
  if (server.httpServer.listening) await server.close();
}
