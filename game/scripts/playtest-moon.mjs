import { launchPlaytest } from './playtest-browser.mjs';
import assert from 'node:assert/strict';

const url = process.env.YARD_TEST_URL ?? process.env.PLAYTEST_URL ?? 'http://127.0.0.1:5429/';
const browser = await launchPlaytest(false, false);
const sizes = process.argv.includes('--phone')
  ? ['phone']
  : process.argv.includes('--desktop')
    ? ['desktop']
    : ['desktop', 'phone'];
try {
  for (const size of sizes) {
    const phone = size === 'phone';
    const page = await browser.newPage({
      viewport: phone ? { width: 360, height: 810 } : { width: 950, height: 680 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const button = (name) => page.getByRole('button', { name, exact: true });
    const message = () => page.locator('.place-message');
    async function hit(name) {
      const target = button(name);
      await target.waitFor();
      if (phone) await target.tap();
      else await target.press('Enter');
    }
    async function see(text) {
      await message().filter({ hasText: text }).waitFor();
    }
    async function shot(name) {
      await page.locator('.place-scene canvas').waitFor();
      await page.waitForTimeout(500);
      await page.screenshot({ path: `/tmp/moon-play-${size}-${name}.png` });
    }
    async function place() {
      const map = page.locator('.potter [data-land-target="moon-base"]');
      await map.waitFor();
      if (phone) await map.tap();
      else await map.press('Enter');
    }
    async function land() {
      await hit('Launch to Moon');
      await button('Land at Moon Base').waitFor();
      if (!phone) await page.waitForTimeout(3600);
      await hit('Land at Moon Base');
      await hit('Wide view');
    }
    async function object(label) {
      await hit('Actions');
      const action = page.getByRole('dialog').getByRole('button', { name: label, exact: true });
      if (phone) await action.tap();
      else await action.press('Enter');
      await page.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    async function plant(row, col, crop, remove = false) {
      if (phone) {
        await object(`Row ${row}, square ${col}: ${remove ? 'lift' : 'plant'} ${crop}`);
      } else {
        // Visible seed bed centres at 950×680, confirmed from the rendered scene. No state shortcuts.
        await page.mouse.click(357 + (col - 1) * 59, 212 + (row - 1) * 48);
      }
    }
    try {
      await page.goto(url);
      if (process.env.YARD_TEST_URL) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await page.context().setOffline(true);
        await page.reload();
      }
      await place();
      await button('Launch to Moon').waitFor();
      await shot('01-launchpad');
      await hit('Launch to Moon');
      await button('Land at Moon Base').waitFor();
      if (!phone) await page.waitForTimeout(1200);
      await shot('02-flight');
      if (!phone) await page.waitForTimeout(2400);
      await hit('Land at Moon Base');
      await button('Relay dish').waitFor();
      await shot('03-base');
      await hit('Wide view');
      console.log(size, 'root → launchpad → Moon Base');
      await hit('Relay dish');
      await see('Start at blue');
      await shot('04-orbit');
      await hit('+ Pulse');
      await hit('Fire pulses');
      await see('Add 1 pulse');
      await shot('05-orbit-retry');
      await hit('Show path');
      await see('Count the turquoise stations');
      await hit('+ Pulse');
      await hit('Fire pulses');
      await see('Docked at the relay');
      await object('Steer probe to station 4');
      await see('heading to station 4');
      await shot('06-free-orbit');
      await object('Steer probe to station 1');
      await hit('Back to Moon Base');
      await hit('Scout: reading ready');
      await see('received the signal');
      await shot('scout');
      await hit('Lunar greenhouse');
      await see('Plant a rectangle');
      await shot('07-garden');
      await plant(1, 1, 'lettuce');
      await see('Planted: 1');
      await plant(4, 5, 'lettuce');
      await see('Planted: 2');
      await hit('Water and check');
      await see('Fill 3 empty squares');
      await shot('08-garden-retry');
      await hit('Show planting plan');
      await see('turquoise border');
      await plant(4, 5, 'lettuce', true);
      await see('Planted: 1');
      for (const [i, [r, c]] of [
        [1, 2],
        [2, 1],
        [2, 2],
      ].entries()) {
        await plant(r, c, 'lettuce');
        await see(`Planted: ${i + 2}`);
      }
      await hit('Water and check');
      await see('made 4 crops');
      await shot('09-garden-grown');
      await hit('Harvest 4 crops');
      await see('harvested 4 crops');
      await hit('Crop: lettuce');
      await see('Radishes selected');
      // Use the keyboard equivalent to plant the keeper's own new crop, then verify it on a return visit.
      await object('Row 4, square 5: plant radishes');
      await shot('10-free-garden');
      await hit('Back to Moon Base');
      await hit('Power workshop');
      await see('needs exactly 3 units');
      await shot('11-grid');
      await object('Solar panel 1: off, 1 unit');
      await hit('Connect and check');
      await see('2 lamps still need');
      await shot('12-grid-retry');
      await object('Solar panel 2: off, 1 unit');
      await object('Battery 1: off, 1 unit');
      await hit('Connect and check');
      await see('All 3 lamps are on');
      await shot('13-powered');
      await hit('Switch workshop lights off');
      await see('Lights are switched off');
      await hit('Switch workshop lights on');
      await see('Lights are shining');
      await hit('Drive the charged rover');
      await hit('Drive to Polar ice field');
      await see('Driving to Polar ice field');
      if (!phone) await page.waitForTimeout(1750);
      await hit('Collect Polar ice field sample');
      await see('water ice sample');
      await shot('14-rover-ice');
      await hit('Back to Moon Base');
      await hit('Return to Earth');
      await button('Land on Earth').waitFor();
      if (!phone) await page.waitForTimeout(1200);
      await shot('15-return-flight');
      if (!phone) await page.waitForTimeout(2400);
      await hit('Land on Earth');
      await see('Touchdown at the launchpad');
      await shot('16-earth');
      await hit('Zoom out');
      await place();
      await land();
      await shot('base-return');
      await hit('Lunar greenhouse');
      await button('Harvest 1 crop').waitFor();
      await shot('17-revisit');
      await hit('Back to Moon Base');
      await hit('Return to Earth');
      await hit('Land on Earth');
      await hit('Zoom out');
      await page.locator('.potter [data-land-target="moon-base"]').waitFor();
      await page.reload();
      await place();
      await land();
      await hit('Lunar greenhouse');
      await button('Harvest 1 crop').waitFor();
      await shot('18-reload');
      assert.equal(errors.length, 0, errors.join('\n'));
      console.log(
        size,
        'passed relay mistake/help/recovery/free orbit, planting mistake/recovery/harvest/custom crop, power shortage/recovery/lights, energy-enabled ice expedition, Earth return, revisit and reload',
      );
    } catch (error) {
      await page.screenshot({ path: `/tmp/moon-play-${size}-failure.png` });
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
