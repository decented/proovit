// Exercise a mixed bed through an offline return, in a disposable browser.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { launchPlaytest } from './playtest-browser.mjs';
import { preview } from 'vite';

const useFirefox = process.argv.includes('--firefox');
const root = fileURLToPath(new URL('../', import.meta.url));
const server = await preview({ root, build: { outDir: 'dist-site' }, preview: { host: '127.0.0.1', port: 0 } });
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/play/';
let browser;
try {
  browser = await launchPlaytest(useFirefox, true);
  for (const touch of [false, true]) {
    const context = await browser.newContext({
      hasTouch: touch || !useFirefox, isMobile: touch && !useFirefox, reducedMotion: touch ? 'reduce' : 'no-preference',
      viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    try {
      await exercise(page, touch);
    } catch (e) {
      console.error(await page.locator('body').innerText().catch(() => ''));
      throw e;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}

async function read(page, store = 'worlds') {
  return page.evaluate(async name => {
    const request = op => new Promise((resolve, reject) => {
      op.onsuccess = () => resolve(op.result);
      op.onerror = () => reject(op.error);
    });
    const db = await request(indexedDB.open('little-acres'));
    try {
      const rows = await request(db.transaction(name).objectStore(name).getAll());
      return name === 'worlds' ? rows[0].current : rows;
    } finally { db.close(); }
  }, store);
}

async function exercise(page, touch) {
  const issues = [];
  page.on('pageerror', e => issues.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const press = el => touch ? el.tap() : el.click();
  const click = name => press(button(name));
  page.on('pageerror', e => console.error(e));
  const garden = page.getByRole('dialog', { name: 'Market garden' });
  const image = async name => {
    if (name !== 'farm') {
      const fits = await garden.locator('.la-overlay__panel').evaluate(el => el.scrollWidth <= el.clientWidth + 1);
      assert.ok(fits, name + ' has horizontal overflow');
    }
    if (process.env.GARDEN_SHOTS) await page.screenshot({ path: process.env.GARDEN_SHOTS + '/' + name + (touch ? '-phone' : '') + '.png' });
  };
  async function saved(stage, match = () => true) {
    for (let i = 0; i < 80; i++) {
      const current = await read(page);
      if (current?.garden?.stage === stage && match(current.garden)) return current;
      await page.waitForTimeout(75);
    }
    assert.fail(JSON.stringify((await read(page))?.garden));
  }
  async function open() {
    await click('Today’s jobs');
    await click('Market garden');
    await garden.waitFor();
  }
  async function resume() {
    await page.reload();
    await click('Play');
    await click('Not now');
    await open();
  }
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.locator('input').nth(0).fill('Robin');
  await page.locator('input').nth(1).fill('Apple Farm');
  await click('Off to the farm');
  await click("I'll look round myself");
  await open();
  const patches = garden.locator('button.garden-patch');
  for (let i = 0; i < 6; i++) await press(patches.nth(i));
  assert.ok(await button('Water the bed').isDisabled());
  await click('Try a layout');
  await click('Undo planting');
  assert.ok(await button('Water the bed').isDisabled());
  await click('Try a layout');
  const original = await saved('plant');
  await page.locator('.la-caption-chip').first().waitFor({ state: 'hidden' });
  await page.evaluate(() => window.getSelection()?.removeAllRanges());
  await image('plant');
  await page.context().setOffline(true);
  await resume();
  await click('Water the bed');
  await image('bloom');
  await click('Look for pods');
  await image('harvest');
  await click('Take to market');
  await image('market');
  const field = garden.locator('input');
  await field.fill('4');
  await click('Send baskets');
  await saved('pack', g => g.draft.firstWrong === 4);
  const baskets = garden.locator('button.garden-basket');
  await press(baskets.first());
  await saved('pack', g => g.draft.filled.length === 1);
  await resume();
  assert.equal(await field.inputValue(), '4');
  assert.equal(await baskets.first().getAttribute('aria-pressed'), 'true');
  if (touch) for (let i = 1; i < 4; i++) await press(baskets.nth(i));
  else await field.fill('16');
  await click('Send baskets');
  await saved('share');
  assert.equal(await garden.locator('.garden-surplus svg').count(), 6);
  await image('share');
  await click('Save one bean to plant');
  await saved('share', g => g.savedSeed);
  await resume();
  assert.match(await garden.innerText(), /5 beans/);
  assert.equal(await garden.locator('.garden-surplus svg').count(), 5);
  await image('seed');
  await click('Give to a neighbour');
  const after = await saved('done');
  assert.deepEqual(after.garden.deliveries.neighbour, { beans: 5, flowers: 0, lettuce: 0 });
  assert.deepEqual(after.wallet, original.wallet);
  assert.deepEqual(after.dayState.chores, original.dayState.chores);
  await resume();
  const records = await read(page, 'evidence');
  assert.equal(records.length, 1);
  assert.equal(records[0].response.firstResponse, 4);
  assert.deepEqual(records[0].task.atomIds, ['mult.fact.4x4']);
  assert.equal(records[0].support.usedManipulative, true);
  await image('done');
  await click('Plant another bed');
  const next = await saved('plant');
  assert.deepEqual(next.garden.deliveries, after.garden.deliveries);
  assert.equal(next.garden.bed[1], 'beans');
  assert.equal(next.garden.neighbourGrowing, true);
  // A second crop makes a three-basket order. Use the keyboard on desktop.
  const activate = el => touch ? el.tap() : el.press('Enter');
  for (const [seed, positions] of [['Flowers', [0, 2]], ['Lettuce', [3, 4]]]) {
    await activate(button(seed));
    for (const index of positions) await activate(patches.nth(index));
  }
  for (const name of ['Water the bed', 'Look for pods', 'Take to market']) await activate(button(name));
  assert.equal(await baskets.count(), 3);
  await field.fill('12');
  await activate(button('Send baskets'));
  await activate(button('Keep in the pantry'));
  const last = await saved('done', g => g.destination === 'pantry');
  assert.deepEqual(last.garden.deliveries.pantry, { beans: 0, flowers: 2, lettuce: 1 });
  assert.deepEqual(last.garden.deliveries.neighbour, after.garden.deliveries.neighbour);
  const evidence = await read(page, 'evidence');
  assert.equal(evidence.length, 2);
  assert.deepEqual(evidence[1].task.atomIds, ['mult.fact.3x4']);
  assert.equal(evidence[1].support.usedManipulative, false);
  await image('return');
  await click('Done');
  await click('Not now');
  await page.waitForTimeout(600);
  await image('farm');
  await click('Farm menu');
  await click('Market garden');
  await garden.waitFor();
  assert.deepEqual(issues, []);
  console.log('Market garden passed', touch ? 'touch' : 'desktop');
}
