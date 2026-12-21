import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { chromeOptions } from './playtest-browser.mjs';
import { checkLayout, enlargeText } from './playtest-reading.mjs';
const base = process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const browser = await chromium.launch(chromeOptions(['--disable-webgl']));
const page = await browser.newPage({ viewport: { width: 320, height: 690 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const press = (el) => el.press('Enter');
const button = (name) => page.getByRole('button', { name, exact: true });
const hit = (name) => press(button(name));
const action = (id) => press(page.locator('[data-action="' + id + '"]:visible'));
const message = async (re) => assert.match(await page.locator('.place-message').innerText(), re);
const list = () => page.locator('.journey-atlas').waitFor();
try {
  await page.goto(base);
  await list();
  await hit('Keepers');
  await page.locator('input').first().fill('Pat');
  await hit('Straight into play');
  await list();
  await enlargeText(page, press);
  for (const [id, name] of [
    ['builders-yard', 'Builder’s Yard'],
    ['wildwood', 'Wildwood'],
    ['moon-base', 'Moon Base'],
    ['power-planet', 'Power Planet'],
  ]) {
    await press(page.locator('button[data-place="' + id + '"]'));
    await page.locator('.place-fallback [data-action]').first().waitFor();
    await checkLayout(page, name);
    if (id === 'power-planet') {
      await action('solar');
      await action('send');
      await message(/short by 1/);
      await action('solar');
      await action('send');
      await message(/Stored 1/);
      await action('cables');
      await action('circuit-test');
      await message(/broken/);
      await action('circuit-clue');
      await checkLayout(page, 'Clue');
      for (let i = 0; i < 3; i++) await action('circuit-tile-1');
      await action('circuit-tile-5');
      await action('circuit-test');
      await message(/park is lit/);
      await action('circuit-colour-0');
      await action('circuit-back');
      await message(/lights are on the wheel/);
      await action('mode');
      for (let i = 0; i < 3; i++) await action('solar');
      await action('send');
      await action('send');
      await action('weather');
      await action('reserve');
      await action('cell-4');
      await message(/4 saved · 2 to use/);
      await action('bank-back');
      await action('send');
      await message(/short by 1.*saved cell/);
      await action('reserve');
      await action('release');
      await action('bank-back');
      await action('send');
      await message(/Used 3 stored/);
      await checkLayout(page, 'Battery');
      await page.screenshot({ path: '/tmp/grid-keyboard.png' });
    }
    await hit('Zoom out');
    await list();
    console.log('Keyboard without WebGL', name);
  }
  await hit('My scrapbook');
  await page.locator('[data-picture="power-planet"]').waitFor();
  await page.locator('[data-picture="power-planet"] .journey-book-actions button').last().press('Enter');
  await page.locator('.place-message').waitFor();
  await message(/stored 3\/6/);
  await hit('Zoom out');
  await list();
  for (const [id, name] of [
    ['builders-yard', 'Builder’s Yard'],
    ['wildwood', 'Wildwood'],
    ['moon-base', 'Moon Base'],
    ['power-planet', 'Power Planet'],
  ]) {
    await page.goto(base + '?world=' + id);
    await hit('Visit ' + name);
    await page.locator('.place-game[data-place="' + id + '"]').waitFor();
    console.log('Direct link', id);
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(0, 580));
  await page.screenshot({ path: '/tmp/keys-error.png' });
  throw e;
} finally {
  await browser.close();
}
