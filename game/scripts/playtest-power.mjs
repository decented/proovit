import { launchPlaytest } from './playtest-browser.mjs';
import assert from 'node:assert/strict';
const browser = await launchPlaytest(false, false);
const base = process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const context = await browser.newContext({ viewport: { width: 950, height: 680 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(90000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const visit = (id) => page.locator('[data-land-target="' + id + '"]:visible').click();
const click = (id) => page.locator('[data-action="' + id + '"]:visible').click();
const button = (name) => page.getByRole('button', { name, exact: true }).click();
const expect = async (re) => {
  const text = await page.locator('.place-message').innerText();
  assert.match(text, re);
  console.log(text);
};
const shot = async (id) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: '/tmp/grid-' + id + '.png' });
};
async function layout(width, height) {
  await page.setViewportSize({ width, height });
  await page.locator('[data-land-target="power-planet"]:visible').waitFor();
  await page.waitForTimeout(850);
  await shot('root-' + width);
  const boxes = await page
    .locator('[data-land-target]:visible,.valley-bar button:visible,.valley-hint:visible')
    .evaluateAll((els) =>
      els.map((el) => ({ ...el.getBoundingClientRect().toJSON(), label: el.textContent })),
    );
  assert.equal(boxes.length, 11);
  for (const [i, b] of boxes.entries()) {
    assert(b.left >= -1 && b.right <= width + 1 && b.top >= 0 && b.bottom <= height + 1, JSON.stringify(b));
    for (const o of boxes.slice(i + 1))
      assert(
        b.left >= o.right || o.left >= b.right || b.top >= o.bottom || o.top >= b.bottom,
        b.label + ' overlaps ' + o.label + ' ' + width,
      );
  }
}
try {
  await page.goto(base);
  if (process.env.YARD_TEST_URL) {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.reload();
  }
  for (const [w, h] of [
    [360, 810],
    [320, 568],
    [812, 375],
    [950, 680],
  ])
    await layout(w, h);
  await visit('power-planet');
  await expect(/Warm the greenhouse/);
  await shot('first');
  await button('Wide view');
  await click('solar');
  await click('send');
  await expect(/short by 1/);
  await click('hint');
  await expect(/Two panels/);
  await click('solar');
  await click('send');
  await expect(/Stored 1/);
  await shot('charged');
  await click('hive');
  await page.locator('[data-action="bed-0"]:visible').waitFor();
  await expect(/4 flowers/);
  for (const side of [0, 0, 0, 1]) await click('bed-' + side);
  await click('check-beds');
  await expect(/fuller bed/);
  await shot('unequal');
  await click('lift-0');
  await click('bed-1');
  await click('check-beds');
  await expect(/Bumble can visit/);
  await button('Actions');
  await page.locator('dialog [data-action="colour"]').press('Enter');
  await click('bed-0');
  await expect(/3 . 2 = 5.*coral/);
  await shot('pollinated');
  await button('Zoom out');
  await visit('power-planet');
  await button('Wide view');
  await click('hive');
  await page.locator('[data-action="bed-0"]:visible').waitFor();
  await expect(/3 . 2 = 5.*coral/);
  await shot('return');
  await click('bee-order');
  await expect(/flowers shared equally/);
  await click('back-grid');
  // Pick the people themselves, leave a partly supplied party and take on the walkers first.
  await click('visit-fair');
  await expect(/1 party at 3/);
  await click('solar');
  await click('send');
  await expect(/short by 1/);
  await click('visit-back');
  await click('visit-path');
  await expect(/2 groups at 2/);
  await click('fusion');
  await click('send');
  await expect(/solar path lantern/);
  await click('visit-back');
  await button('Zoom out');
  await page.locator('[data-land-target="farm"]').waitFor();
  await page.reload();
  await visit('power-planet');
  await button('Wide view');
  await click('visit-fair');
  await expect(/Making 2 .*need 3/);
  await click('wind');
  await click('send');
  await expect(/celebration flag/);
  await click('visit-back');
  await expect(/stored 1\/6/);
  await shot('visitors');
  await click('next');
  for (let i = 0; i < 3; i++) await click('wind');
  await click('send');
  await expect(/Used 1 stored/);
  await shot('wind');
  await click('next');
  await click('fusion');
  await click('send');
  await expect(/Charge unchanged/);
  await shot('fusion');
  await click('mode');
  for (let i = 0; i < 3; i++) await click('solar');
  await click('send');
  await expect(/stored 3\/6/);
  await click('send');
  await expect(/Battery full/);
  await shot('full');
  await click('send');
  await expect(/3 spare/);
  await button('Zoom out');
  await visit('village');
  await page.locator('.vs-land canvas').waitFor();
  await shot('village');
  await button('Zoom out');
  await page.locator('[data-land-target="farm"]').waitFor();
  await page.reload();
  await visit('power-planet');
  await button('Wide view');
  await expect(/stored 6\/6/);
  await page.setViewportSize({ width: 360, height: 810 });
  await click('weather');
  await click('reserve');
  await button('Actions');
  await page.locator('dialog [data-action="cell-4"]').press('Enter');
  await expect(/4 saved · 2 to use/);
  await shot('reserve');
  await click('bank-back');
  await click('send');
  await expect(/short by 1.*saved cell/);
  await click('reserve');
  await click('release');
  await click('bank-back');
  await click('send');
  await expect(/stored 3\/6/);
  await shot('phone');
  await click('send');
  await expect(/Battery empty/);
  await click('send');
  await expect(/short by 3/);
  await shot('empty');
  await button('Actions');
  await page.locator('dialog [data-action="load-1"]').press('Enter');
  await expect(/need 5/);
  await click('mode');
  await expect(/Power delivered/);
  await click('cables');
  await page.locator('[data-action="circuit-test"]').waitFor();
  await click('circuit-test');
  await expect(/broken/);
  await click('circuit-clue');
  await shot('wire');
  const piece = async (id) => {
    await button('Actions');
    await page.locator('dialog [data-action="circuit-' + id + '"]').press('Enter');
  };
  for (let turn = 0; turn < 3; turn++) await piece('tile-1');
  await piece('tile-5');
  await click('circuit-test');
  await expect(/park is lit/);
  await piece('colour-0');
  await click('circuit-chase');
  await shot('lights');
  await click('circuit-back');
  await expect(/lights are on the wheel/);
  await shot('wheel');
  assert.deepEqual(errors, []);
  console.log('Passed generation, village, storage, free play and reload.');
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(0, 450));
  await shot('error');
  throw e;
} finally {
  await browser.close();
}
