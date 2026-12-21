import { launchPlaytest } from './playtest-browser.mjs';
import { openDestinationTools } from './playtest-workflows.mjs';
import assert from 'node:assert/strict';
import { checkLayout } from './playtest-reading.mjs';

const browser = await launchPlaytest(false, false);
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 375, height: 810 } : { width: 1280, height: 800 },
      hasTouch: phone,
      reducedMotion: phone ? 'reduce' : 'no-preference',
    });
    const errors = [];
    page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => errors.push(String(e)));
    const click = async (name) => {
      const b = page.getByRole('button', { name, exact: true });
      if (phone) await b.tap();
      else await b.click();
    };
    const enter = async () => {
      await click('Choose a place');
      const press = target => phone ? target.tap() : target.click();
      await press(page.locator('[data-destination="robot-factory"]'));
      await openDestinationTools(page, 'robot-factory', press);
      await click('Helper trail');
      await page.locator('.rt-land canvas').waitFor();
    };
    await page.goto(process.env.YARD_TEST_URL ?? 'http://127.0.0.1:5413/');
    if (process.env.YARD_TEST_URL) {
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await page.context().setOffline(true);
    }
    if (process.env.YARD_TEST_URL) await click('Keepers');
    await page.locator('input').first().fill('Robin');
    await enter();
    await page.screenshot({ path: '/tmp/trail-start-' + phone + '.png' });
    await click('Orchard');
    await page.getByText(/Orchard · Needs/).waitFor();
    await checkLayout(page, 'Orchard');
    await click('Make Bolts in the yard');
    await click('Load a spare');
    await click('Helper trail');
    await page.locator('.rt-land canvas').waitFor();
    await click('Repair this robot');
    await page.getByText(/picking apples/).waitFor();
    await click('Pond');
    await page.getByText(/Pond · Needs/).waitFor();
    await page.screenshot({ path: '/tmp/trail-pond-' + phone + '.png' });
    await click('Use a spare');
    await click('Back to factory');
    await click('Places');
    await page.reload();
    await enter();
    await page.getByText(/looking after the ducks/).waitFor();
    await click('Campsite');
    await page.getByText(/Campsite · Needs/).waitFor();
    await click('Use a spare');
    await click('New repair trip');
    await click('Orchard');
    await page.getByText(/Orchard · Needs Gears/).waitFor();
    await click('Back to factory');
    await page.locator('.rf-yard-view canvas').waitFor();
    assert.deepEqual(errors, []);
    console.log(phone ? 'Touch' : 'Desktop', 'trip, repairs, reload and second trip passed');
    await page.close();
  }
} finally {
  await browser.close();
}
