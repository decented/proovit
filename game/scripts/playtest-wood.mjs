import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchPlaytest } from './playtest-browser.mjs';
import { checkLayout } from './playtest-reading.mjs';

const base =
  process.env.YARD_TEST_URL ??
  process.env.WOOD_TEST_URL ??
  process.env.PLAYTEST_URL ??
  'http://127.0.0.1:5429/';
const evidence = process.env.WOOD_EVIDENCE ?? '/tmp/proovit-wood-evidence';
await mkdir(evidence, { recursive: true });
const browser = await launchPlaytest(false, false);
try {
  for (const phone of process.argv.includes('--phone-only')
    ? [true]
    : process.argv.includes('--desktop-only')
      ? [false]
      : [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 390, height: 844 } : { width: 950, height: 680 },
      hasTouch: phone,
      reducedMotion: 'reduce',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(90000);
    const caption = page.locator('.place-message');
    const button = (name) => page.getByRole('button', { name, exact: true });
    const press = (el) => (phone ? el.tap() : el.click());
    const hit = (name) => press(button(name));
    const pin = (id) => page.locator('.place-pins [data-action="' + id + '"]');
    const home = () => page.locator('.potter [data-land-target="wildwood"]').waitFor();
    const enter = async () => {
      await home();
      const destination = page.locator('.potter [data-land-target="wildwood"]');
      if (phone) await destination.tap();
      else await destination.press('Enter');
      await page.locator('[data-place="wildwood"] canvas').waitFor();
    };
    const action = async (name) => {
      await hit('Actions');
      const choice = page.locator('.place-options').getByRole('button', { name, exact: true });
      if (phone) await choice.tap();
      else await choice.press('Enter');
    };
    const see = async (pattern) => {
      await caption.filter({ hasText: pattern }).waitFor();
    };
    const shot = async (label) =>
      page.screenshot({ path: join(evidence, (phone ? 'phone-' : 'desktop-') + label + '.png') });
    try {
      await page.goto(base);
      if (process.env.YARD_TEST_URL || process.env.WOOD_OFFLINE) {
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await page.context().setOffline(true);
      }
      await home();
      await hit('Keepers');
      await page
        .locator('input')
        .first()
        .fill(phone ? 'Hazel' : 'Ash');
      await hit('Straight into play');
      await enter();
      await checkLayout(page, 'Woodland opening');
      await shot('opening');
      await hit('Wide view');
      await action('Watch the wandering fox');
      await see(/fox sniffs/);
      await hit('Rest until afternoon');
      await button('Rest until evening').waitFor();
      await shot('afternoon');

      // Follow the visible direction clue; deliberately choose the wrong turn,
      // use the optional hint, and leave a partial route to resume later.
      await press(pin('wood-trail'));
      await see(/north.*2 more stones/);
      await hit('East');
      await see(/Those tracks head north/);
      await hit('A little help');
      await see(/green ring/);
      await shot('trail-help');
      // The highlighted stone is a directly tappable object, independent of
      // the direction controls. These positions correspond to the captured
      // 390×844 and 950×680 views above.
      if (phone) await page.touchscreen.tap(130, 340);
      else await page.mouse.click(395, 302);
      await see(/1 more stone/);
      if (process.argv.includes('--scene-only')) {
        await shot('direct-stone');
        console.log(
          'Wildwood ' + (phone ? 'phone' : 'desktop') + ': tapped a visible stepping stone directly.',
        );
        continue;
      }
      await hit('Zoom out');
      await home();
      await page.reload();
      await enter();
      await shot('revisit');
      await hit('Wide view');
      await press(pin('wood-trail'));
      await see(/north.*1 more stone/);
      await hit('North');
      await see(/east.*2 more stones/);
      await hit('East');
      await hit('East');
      await see(/fox has appeared/);
      await action('Watch the fox');
      await see(/fox.*sniff/);
      await shot('fox-found');
      await hit('Back to woods');

      // Count available nesting holes and waiting birds. Both missing places and
      // spare places produce specific feedback.
      await press(pin('wood-nest'));
      await see(/3 birds, 1 per box/);
      await hit('Check the boxes');
      await see(/2 birds are still on the ground/);
      await action('Hang box 2');
      await action('Hang box 3');
      await action('Hang box 4');
      await hit('Check the boxes');
      await see(/1 space is empty/);
      await shot('nest-extra-box');
      await action('Take down box 4');
      await hit('Check the boxes');
      await see(/All 3 birds fit in 3 boxes/);
      await action('Call birds to the right perch');
      await see(/right perch/);
      await shot('birds-perch');
      await hit('Back to woods');

      // Use the actual small and large cans. Overfill, inspect the gauge and
      // return one can; then alter the usable pool.
      await press(pin('wood-pool'));
      await see(/golden line at 4/);
      for (let i = 0; i < 3; i++) await press(pin('wood-can-large'));
      await see(/2 above the line/);
      await hit('Check the water');
      await see(/2 above the golden marker/);
      await shot('pool-overfill');
      await action('Return last can into the rain barrel');
      await see(/gauge has 4 units/);
      await hit('Check the water');
      await see(/Frogs have come/);
      await action('Float a lily pad here (2)');
      await see(/frog hops over/);
      await press(pin('wood-launch-leaf'));
      await see(/leaf boat sails/);
      await shot('frog-pool');
      await checkLayout(page, 'Frog pool');

      // Actual return through the countryside and a reload. Every free-play
      // affordance returns, and the next maths jobs use changed quantities.
      await hit('Zoom out');
      await home();
      await page.reload();
      await enter();
      await shot('habitats');
      await press(pin('wood-plant-nest-0'));
      await see(/bird flies down/);
      await shot('berries');
      await hit('Wide view');
      await hit('Rest until evening');
      await press(pin('wood-plant-pool-0'));
      await see(/butterfly/);
      await shot('pond-flowers');
      await hit('Zoom out');
      await home();
      await page.reload();
      await enter();
      await action('Watch the visitor at berry bush 1');
      await see(/bird flies down/);
      await action('Watch the visitor at pond flowers 1');
      await see(/butterfly/);
      await shot('visitors-return');
      await hit('Wide view');
      await press(pin('wood-trail'));
      await action('Watch the fox');
      await hit('New tracks');
      await see(/west.*3 more stones/);
      await shot('new-tracks');
      await hit('Back to woods');
      await press(pin('wood-nest'));
      await action('Call birds to the right perch');
      await hit('Welcome another flock');
      await see(/4 birds, 1 per box/);
      await hit('Back to woods');
      await press(pin('wood-pool'));
      await action('Move lily pad 2 away');
      await see(/different lily pad/);
      await hit('Fill again after a dry spell');
      await see(/golden line at 5/);
      await shot('new-rainfall');
      await checkLayout(page, 'Revisited woodland pool');
      assert.deepEqual(errors, []);
      console.log(
        'Wildwood ' +
          (phone ? 'phone' : 'desktop') +
          ': real root, three complete jobs, mistakes, hint, saved partial route, free play, repeat jobs passed.',
      );
    } catch (error) {
      await shot('failure');
      console.error(await page.locator('body').innerText(), errors);
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
