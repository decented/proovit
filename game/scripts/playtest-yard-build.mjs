import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';
import assert from 'node:assert/strict';
const base = process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const browser = await launchPlaytest(false, false);
const page = await browser.newPage({
  viewport: { width: 360, height: 810 },
  hasTouch: true,
  reducedMotion: 'reduce',
});
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const btn = (name) => page.getByRole('button', { name, exact: true });
const shot = async (name) => {
  await page.waitForTimeout(500);
  await checkLayout(page, name);
  await page.screenshot({ path: '/tmp/build-' + name + '.png' });
};
const enter = async () => {
  await page.locator('[data-land-target="builders-yard"]').tap();
  await btn('Wide view').waitFor();
};
const read = async (pattern) => {
  await page.locator('.place-message').filter({ hasText: pattern }).waitFor({ timeout: 30000 });
  const line = await page.locator('.place-message').innerText();
  console.log(line);
  assert.match(line, pattern);
};
const act = async (id) => {
  const target = page.locator('[data-action="bay-' + id + '"]:visible');
  if (!(await target.count())) await btn('Actions').tap();
  await target.tap();
};
try {
  await page.goto(base);
  if (process.env.YARD_TEST_URL) {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await page.reload();
  }
  await enter();
  await shot('opening');
  await btn('Wide view').tap();
  await shot('wide');
  await btn('Walk close').tap();
  await act('bridge');
  await read(/3-unit/);
  await shot('bridge');
  await act('span-2');
  await act('cross-test');
  await read(/1/);
  await act('span-1');
  await act('cross-test');
  await read(/cart can cross/);
  await act('bridge-paint-teal');
  await act('cart');
  await read(/safely across/);
  await shot('cart');
  await act('back');
  await btn('Carry timber').tap();
  await read(/Take the timber/);
  await shot('carrying');
  await btn('Zoom out').tap();
  await enter();
  await btn('Give timber to Milo').tap();
  await read(/brought the timber/);
  await shot('delivered');
  await act('crane');
  await read(/2/);
  await act('weight-3');
  await act('crane-test');
  await read(/1/);
  await shot('heavy');
  await act('crane-undo');
  await act('weight-2');
  await act('crane-test');
  await read(/village/);
  await act('hoist-yard');
  await read(/builders/);
  await act('hoist-village');
  await read(/delivery/);
  await shot('unload');
  await act('back');
  await act('boat');
  await read(/1 row of 3/);
  await act('cell-0');
  await act('cell-1');
  await act('cell-5');
  await act('launch');
  await shot('crooked');
  await act('cell-5');
  await act('cell-2');
  await act('launch');
  await read(/village/);
  await act('sail-market');
  await read(/market/);
  await shot('sail');
  await act('back');
  for(const cargo of ['stone','canvas']){
    await act('round');
    await read(new RegExp('collects the '+cargo));
  }
  await btn('Wide view').tap();
  await shot('shelter');
  await btn('Zoom out').tap();
  await page.locator('[data-land-target="village"]').tap();
  await page.locator('.vs-land canvas').waitFor();
  await shot('square');
  await btn('Zoom out').tap();
  await page.locator('[data-land-target="farm"]').waitFor();
  await page.reload();
  await enter();
  await shot('revisit');
  await act('bridge');
  await read(/bridge is open/);
  await act('cart');
  await read(/safely across/);
  await shot('return');
  assert.deepEqual(errors, []);
  console.log('Builder’s Yard passed all jobs, correction, free play, village and return');
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(0, 450));
  await page.screenshot({ path: '/tmp/build-error.png' });
  throw e;
} finally {
  await browser.close();
}
